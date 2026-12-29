import type { BannerLinkType } from '@apna-mart/shared-types';
import { bannerBody, bannerPatch, idParams, statusBody } from '@apna-mart/validation';
import { ApiModule } from '../../utils/api-module';
import { badRequest, notFound } from '../../utils/errors';
import { audit } from '../audit/audit.model';
import { CategoryModel } from '../categories/category.model';
import { CouponModel } from '../coupons/coupon.model';
import { ProductModel } from '../products/product.model';
import { attach, release, requireUpload, reservedId } from '../uploads/upload.service';
import { BannerModel, toBannerDto } from './banner.model';

/** Shared with admin notifications, which link to the same things. */
export async function requireLinkTarget(linkType: BannerLinkType, linkId?: unknown): Promise<void> {
  if (linkType === 'NONE') return;
  const found = linkId && (linkType === 'PRODUCT' ? await ProductModel.exists({ _id: linkId, archivedAt: null }) : linkType === 'COUPON' ? await CouponModel.exists({ _id: linkId, archivedAt: null }) : await CategoryModel.exists({ _id: linkId, archivedAt: null }));
  if (!found) throw badRequest('UNKNOWN_LINK', `Choose an existing ${linkType.toLowerCase()} to link to`);
}

export const bannerModule = new ApiModule('/banners', 'Banners')
  .route('get', '', { summary: 'Banners to show right now', access: 'public' }, async () => {
    const now = new Date();
    const rows = await BannerModel.find({ isActive: true, archivedAt: null, $and: [{ $or: [{ startDate: null }, { startDate: { $lte: now } }] }, { $or: [{ endDate: null }, { endDate: { $gt: now } }] }] }).sort({ displayOrder: 1 }).lean();
    return Promise.all(rows.map(toBannerDto));
  });

export const adminBannerModule = new ApiModule('/admin/banners', 'Admin: banners')
  .route('get', '', { summary: 'List banners', access: 'ADMIN' }, async () => Promise.all((await BannerModel.find({ archivedAt: null }).sort({ displayOrder: 1 }).lean()).map(toBannerDto)))
  .route('post', '', { summary: 'Create a banner', access: 'ADMIN', body: bannerBody, status: 201 }, async ({ user, body }) => {
    await requireLinkTarget(body.linkType, body.linkId);
    if (body.startDate && body.endDate && body.startDate >= body.endDate) throw badRequest('INVALID_DATES', 'End date must be after the start date');
    const upload = await requireUpload(body.imageKey, 'banners');
    const b = await BannerModel.create({ ...body, linkId: body.linkType === 'NONE' ? undefined : body.linkId, _id: reservedId(upload) });
    await attach(body.imageKey);
    await audit(user.id, 'CREATE', 'banner', b._id);
    return toBannerDto(b.toObject());
  })
  .route('patch', '/:id', { summary: 'Edit a banner', access: 'ADMIN', params: idParams, body: bannerPatch }, async ({ user, params, body }) => {
    const banner = await BannerModel.findOne({ _id: params.id, archivedAt: null });
    if (!banner) throw notFound('Banner');
    const oldKey = banner.imageKey;
    if (body.imageKey) await requireUpload(body.imageKey, 'banners');
    banner.set(body);
    if (banner.linkType === 'NONE') banner.linkId = undefined;
    await requireLinkTarget(banner.linkType, banner.linkId);
    if (banner.startDate && banner.endDate && banner.startDate >= banner.endDate) throw badRequest('INVALID_DATES', 'End date must be after the start date');
    await banner.save();
    if (body.imageKey && body.imageKey !== oldKey) { await attach(body.imageKey); await release(oldKey); }
    await audit(user.id, 'UPDATE', 'banner', params.id);
    return toBannerDto(banner.toObject());
  })
  .route('patch', '/:id/status', { summary: 'Activate or deactivate a banner', access: 'ADMIN', params: idParams, body: statusBody }, async ({ user, params, body }) => {
    const b = await BannerModel.findOneAndUpdate({ _id: params.id, archivedAt: null }, body, { returnDocument: 'after' }).lean();
    if (!b) throw notFound('Banner');
    await audit(user.id, body.isActive ? 'ACTIVATE' : 'DEACTIVATE', 'banner', params.id);
    return toBannerDto(b);
  })
  .route('delete', '/:id', { summary: 'Archive a banner', access: 'ADMIN', params: idParams }, async ({ user, params }) => {
    const b = await BannerModel.findOneAndUpdate({ _id: params.id, archivedAt: null }, { archivedAt: new Date(), isActive: false }).lean();
    if (!b) throw notFound('Banner');
    await audit(user.id, 'ARCHIVE', 'banner', params.id);
  });
