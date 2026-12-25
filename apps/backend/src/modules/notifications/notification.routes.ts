import { Types } from 'mongoose';
import type { CampaignDto } from '@apna-mart/shared-types';
import { deviceBody, idParams, pageQuery, sendNotificationBody } from '@apna-mart/validation';
import { inTransaction } from '../../config/db';
import { ApiModule } from '../../utils/api-module';
import { badRequest, notFound } from '../../utils/errors';
import { Page, iso, skipOf } from '../../utils/helpers';
import { audit } from '../audit/audit.model';
import { requireLinkTarget } from '../banners/banner.routes';
import { attach, requireUpload } from '../uploads/upload.service';
import { UserModel } from '../users/user.model';
import { CampaignModel, DeviceTokenModel, NotificationJobModel, NotificationModel } from './notification.model';
import { toNotificationDto } from './notification.service';

export const notificationModule = new ApiModule('', 'Notifications')
  .route('get', '/notifications', { summary: 'My notifications', access: 'any', query: pageQuery }, async ({ user, query }) => {
    const [rows, total] = await Promise.all([NotificationModel.find({ userId: user.id }).sort({ createdAt: -1 }).skip(skipOf(query)).limit(query.limit).lean(), NotificationModel.countDocuments({ userId: user.id })]);
    return new Page(await Promise.all(rows.map(toNotificationDto)), total, query);
  })
  .route('get', '/notifications/unread-count', { summary: 'Unread count', access: 'any' }, async ({ user }) => ({ count: await NotificationModel.countDocuments({ userId: user.id, readAt: null }) }))
  .route('patch', '/notifications/read-all', { summary: 'Mark all as read', access: 'any' }, async ({ user }) => { await NotificationModel.updateMany({ userId: user.id, readAt: null }, { readAt: new Date() }); })
  .route('patch', '/notifications/:id/read', { summary: 'Mark one as read', access: 'any', params: idParams }, async ({ user, params }) => {
    const n = await NotificationModel.findOneAndUpdate({ _id: params.id, userId: user.id }, [{ $set: { readAt: { $ifNull: ['$readAt', '$$NOW'] } } }], { returnDocument: 'after', updatePipeline: true }).lean();
    if (!n) throw notFound('Notification');
    return toNotificationDto(n);
  })
  .route('post', '/devices/register', { summary: 'Register this phone for push', access: 'any', body: deviceBody, status: 201 }, async ({ user, body }) => {
    // A token belongs to whoever logged in last on that phone.
    const d = await DeviceTokenModel.findOneAndUpdate({ token: body.token }, { ...body, userId: user.id, lastSeenAt: new Date() }, { upsert: true, returnDocument: 'after' }).lean();
    return { id: String(d!._id) };
  })
  .route('delete', '/devices/:id', { summary: 'Remove a phone', access: 'any', params: idParams }, async ({ user, params }) => { await DeviceTokenModel.deleteOne({ _id: params.id, userId: user.id }); });

export const adminNotificationModule = new ApiModule('/admin/notifications', 'Admin: notifications')
  .route('post', '/send', { summary: 'Send to one customer or everyone who opted in', access: 'ADMIN', body: sendNotificationBody, status: 201 }, async ({ user, body }) => {
    await requireLinkTarget(body.linkType, body.linkId);
    if (body.imageKey) await requireUpload(body.imageKey, 'notifications');
    if (body.audience === 'CUSTOMER') {
      const c = await UserModel.findOne({ _id: body.customerId, role: 'CUSTOMER', isActive: true }).lean();
      if (!c) throw badRequest('UNKNOWN_CUSTOMER', 'Choose an active customer');
    }
    const id = new Types.ObjectId();
    const content = { title: body.title, body: body.body, imageKey: body.imageKey, data: { linkType: body.linkType, ...(body.linkId && { linkId: body.linkId }) } };
    await inTransaction(async (session) => {
      await CampaignModel.create([{ _id: id, ...content, audience: body.audience, customerId: body.customerId, createdBy: user.id }], { session });
      await NotificationJobModel.create([{ ...content, eventId: `campaign:${id}`, kind: 'BROADCAST', campaignId: id }], { session });
    });
    if (body.imageKey) await attach(body.imageKey);
    await audit(user.id, 'SEND', 'notification', id, { audience: body.audience });
    return { id: String(id) };
  })
  .route('get', '/history', { summary: 'Sent messages and their progress', access: 'ADMIN', query: pageQuery }, async ({ query }) => {
    const [rows, total] = await Promise.all([CampaignModel.find().sort({ createdAt: -1 }).skip(skipOf(query)).limit(query.limit).lean(), CampaignModel.estimatedDocumentCount()]);
    const ids = rows.map((r) => r._id);
    const [jobs, recipients] = await Promise.all([
      NotificationJobModel.aggregate<{ _id: { c: unknown; k: string; s: string }; n: number }>([{ $match: { campaignId: { $in: ids } } }, { $group: { _id: { c: '$campaignId', k: '$kind', s: '$status' }, n: { $sum: 1 } } }]),
      NotificationModel.aggregate<{ _id: unknown; n: number }>([{ $match: { campaignId: { $in: ids } } }, { $group: { _id: '$campaignId', n: { $sum: 1 } } }]),
    ]);
    return new Page(rows.map((r): CampaignDto => {
      const mine = jobs.filter((j) => String(j._id.c) === String(r._id));
      const push = (...s: string[]) => mine.filter((j) => j._id.k === 'PUSH' && s.includes(j._id.s)).reduce((n, j) => n + j.n, 0);
      return {
        id: String(r._id), title: r.title, body: r.body, audience: r.audience, status: (mine.find((j) => j._id.k === 'BROADCAST')?._id.s ?? 'SENT') as CampaignDto['status'],
        recipients: recipients.find((x) => String(x._id) === String(r._id))?.n ?? 0, pushSent: push('SENT'), pushFailed: push('FAILED'), pushPending: push('PENDING', 'PROCESSING'), createdAt: iso(r.createdAt)!,
      };
    }), total, query);
  });
