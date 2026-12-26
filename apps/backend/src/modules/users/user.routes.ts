import { randomUUID } from 'node:crypto';
import { Types, type QueryFilter } from 'mongoose';
import type { CustomerSummaryDto, OrderStatus } from '@apna-mart/shared-types';
import { ACTIVE_STATUSES } from '@apna-mart/shared-utils';
import { customersQuery, idParams, pageQuery, statusBody, updateProfileBody } from '@apna-mart/validation';
import { inTransaction } from '../../config/db';
import { ApiModule } from '../../utils/api-module';
import { conflict, notFound } from '../../utils/errors';
import { Page, contains, defined, skipOf } from '../../utils/helpers';
import { AddressModel, toAddressDto } from '../addresses/address.model';
import { audit } from '../audit/audit.model';
import { resetToTemporaryPassword, revokeAllSessions } from '../auth/auth.service';
import { CartModel } from '../cart/cart.service';
import { DeviceTokenModel, NotificationModel } from '../notifications/notification.model';
import { OrderModel } from '../orders/order.model';
import { pageOrders } from '../orders/order.routes';
import { UserModel, toUserDto, type User } from './user.model';

export const userModule = new ApiModule('/users/me', 'Profile')
  .route('patch', '', { summary: 'Edit my profile and offer preferences', access: 'any', body: updateProfileBody }, async ({ user, body }) => toUserDto((await UserModel.findByIdAndUpdate(user.id, defined(body), { returnDocument: 'after' }).lean())!))
  .route('post', '/deletion-request', { summary: 'Ask for my account to be deleted', access: 'CUSTOMER' }, async ({ user }) => toUserDto((await UserModel.findByIdAndUpdate(user.id, { deletionRequestedAt: new Date() }, { returnDocument: 'after' }).lean())!))
  .route('delete', '/deletion-request', { summary: 'Withdraw the deletion request', access: 'CUSTOMER' }, async ({ user }) => toUserDto((await UserModel.findByIdAndUpdate(user.id, { $unset: { deletionRequestedAt: 1 } }, { returnDocument: 'after' }).lean())!));

type Latest = { _id: unknown; orderNumber: string; status: OrderStatus; createdAt: Date };
type Stats = { _id: unknown; delivered: number; value: number; active: number; latest: Latest };
async function summarise(users: (User & { _id: unknown })[]): Promise<CustomerSummaryDto[]> {
  const stats = await OrderModel.aggregate<Stats>([
    { $match: { customerId: { $in: users.map((u) => u._id as Types.ObjectId) } } },
    { $sort: { createdAt: -1 } },
    { $group: { _id: '$customerId', latest: { $first: { _id: '$_id', orderNumber: '$orderNumber', status: '$status', createdAt: '$createdAt' } }, delivered: { $sum: { $cond: [{ $eq: ['$status', 'DELIVERED'] }, 1, 0] } }, value: { $sum: { $cond: [{ $eq: ['$status', 'DELIVERED'] }, '$totalAmountInPaise', 0] } }, active: { $sum: { $cond: [{ $in: ['$status', ACTIVE_STATUSES] }, 1, 0] } } } },
  ]);
  const byId = new Map(stats.map((s) => [String(s._id), s]));
  return users.map((u) => { const s = byId.get(String(u._id)); return { ...toUserDto(u), deliveredOrders: s?.delivered ?? 0, deliveredValueInPaise: s?.value ?? 0, activeOrders: s?.active ?? 0, latestOrder: s && { id: String(s.latest._id), orderNumber: s.latest.orderNumber, status: s.latest.status, createdAt: s.latest.createdAt.toISOString() } }; });
}
const findCustomer = async (id: string) => { const u = await UserModel.findOne({ _id: id, role: 'CUSTOMER', deletedAt: null }).lean(); if (!u) throw notFound('Customer'); return u; };

export const adminCustomerModule = new ApiModule('/admin/customers', 'Admin: customers')
  .route('get', '', { summary: 'Search customers', access: 'ADMIN', query: customersQuery }, async ({ query }) => {
    const filter: QueryFilter<User> = { role: 'CUSTOMER', deletedAt: null, ...(query.isActive !== undefined && { isActive: query.isActive }), ...(query.hasActiveOrder && { _id: { $in: await OrderModel.distinct('customerId', { status: { $in: ACTIVE_STATUSES } }) } }), ...(query.q && { $or: [{ name: contains(query.q) }, { phone: contains(query.q) }] }) };
    const [rows, total] = await Promise.all([UserModel.find(filter).sort({ deletionRequestedAt: -1, createdAt: -1 }).skip(skipOf(query)).limit(query.limit).lean(), UserModel.countDocuments(filter)]);
    return new Page(await summarise(rows), total, query);
  })
  .route('get', '/:id', { summary: 'Customer profile and addresses', access: 'ADMIN', params: idParams }, async ({ params }) => {
    const u = await findCustomer(params.id);
    return { ...(await summarise([u]))[0]!, addresses: (await AddressModel.find({ userId: u._id }).lean()).map(toAddressDto) };
  })
  .route('get', '/:id/orders', { summary: "A customer's orders", access: 'ADMIN', params: idParams, query: pageQuery }, async ({ params, query }) => { await findCustomer(params.id); return pageOrders({ customerId: params.id }, query); })
  .route('patch', '/:id/status', { summary: 'Activate or deactivate a customer', access: 'ADMIN', params: idParams, body: statusBody }, async ({ user, params, body }) => {
    await findCustomer(params.id);
    const u = await UserModel.findByIdAndUpdate(params.id, body, { returnDocument: 'after' }).lean();
    if (!body.isActive) await revokeAllSessions(params.id);
    await audit(user.id, body.isActive ? 'ACTIVATE' : 'DEACTIVATE', 'customer', params.id);
    return toUserDto(u!);
  })
  .route('post', '/:id/reset-password', { summary: 'Issue a temporary password (shown once)', access: 'ADMIN', params: idParams }, async ({ user, params }) => {
    await findCustomer(params.id);
    const temporaryPassword = await resetToTemporaryPassword(params.id);
    await audit(user.id, 'RESET_PASSWORD', 'customer', params.id);
    return { temporaryPassword };
  })
  // For people who ask by phone or email because they no longer have the app.
  .route('post', '/:id/deletion-request', { summary: 'Record a deletion request made by phone or email', access: 'ADMIN', params: idParams }, async ({ user, params }) => {
    const u = await findCustomer(params.id);
    if (u.deletionRequestedAt) return;
    await UserModel.updateOne({ _id: u._id }, { deletionRequestedAt: new Date() });
    await audit(user.id, 'RECORD_DELETION_REQUEST', 'customer', params.id);
  })
  .route('delete', '/:id', { summary: 'Erase personal data after a deletion request', access: 'ADMIN', params: idParams }, async ({ user, params }) => {
    const u = await findCustomer(params.id);
    if (!u.deletionRequestedAt) throw conflict('NO_DELETION_REQUEST', 'This customer has not asked for their account to be deleted');
    if (await OrderModel.exists({ customerId: u._id, status: { $in: ACTIVE_STATUSES } })) throw conflict('ACTIVE_ORDERS', 'Finish or cancel this customer\'s active orders first');
    await revokeAllSessions(params.id);
    await inTransaction(async (session) => {
      await UserModel.updateOne({ _id: u._id }, { $set: { name: 'Deleted customer', phone: `deleted-${randomUUID()}`, isActive: false, promoOptIn: false, deletedAt: new Date() }, $unset: { email: 1, passwordHash: 1 } }, { session });
      await AddressModel.deleteMany({ userId: u._id }, { session });
      await CartModel.deleteMany({ userId: u._id }, { session });
      await DeviceTokenModel.deleteMany({ userId: u._id }, { session });
      await NotificationModel.deleteMany({ userId: u._id }, { session });
    });
    await audit(user.id, 'ERASE', 'customer', params.id);
  });
