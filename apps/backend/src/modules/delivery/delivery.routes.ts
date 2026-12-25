import type { QueryFilter } from 'mongoose';
import type { OrderStatus } from '@apna-mart/shared-types';
import { createRiderBody, dateRangeQuery, deliveredBody, deliveryHistoryQuery, deliveryOrdersQuery, idParams, reasonBody, updateRiderBody } from '@apna-mart/validation';
import { ApiModule } from '../../utils/api-module';
import { conflict, isDuplicateKey, notFound } from '../../utils/errors';
import { dayRange, defined } from '../../utils/helpers';
import { audit } from '../audit/audit.model';
import { hashPassword, revokeAllSessions } from '../auth/auth.service';
import type { Order } from '../orders/order.model';
import { pageOrders } from '../orders/order.routes';
import { UserModel, toUserDto } from '../users/user.model';
import * as delivery from './delivery.service';

const SCOPES: Record<string, OrderStatus[]> = { open: ['ASSIGNED', 'OUT_FOR_DELIVERY'], pickup: ['ASSIGNED'], active: ['OUT_FOR_DELIVERY'] };

function historyFilter(rider: string, q: { status?: 'DELIVERED' | 'DELIVERY_FAILED'; from?: string; to?: string }): QueryFilter<Order> {
  const range = dayRange(q.from, q.to);
  const by = (status: OrderStatus, field: string) => ({ status, ...(range && { [field]: range }) });
  const all = [by('DELIVERED', 'deliveredAt'), by('DELIVERY_FAILED', 'failedAt')];
  return { deliveryPersonId: rider, $or: q.status ? all.filter((f) => f.status === q.status) : all } as QueryFilter<Order>;
}

export const deliveryModule = new ApiModule('/delivery', 'Delivery app')
  .route('get', '/dashboard', { summary: "Today's numbers", access: 'DELIVERY_PERSON' }, ({ user }) => delivery.dashboard(user.id))
  .route('get', '/orders', { summary: 'Orders to pick up or deliver', access: 'DELIVERY_PERSON', query: deliveryOrdersQuery }, ({ user, query }) => pageOrders({ deliveryPersonId: user.id, status: { $in: SCOPES[query.scope] } } as QueryFilter<Order>, query, { assignedAt: 1 }))
  .route('get', '/orders/history', { summary: 'Completed and failed deliveries', access: 'DELIVERY_PERSON', query: deliveryHistoryQuery }, ({ user, query }) => pageOrders(historyFilter(user.id, query), query, { updatedAt: -1 }))
  .route('get', '/orders/:id', { summary: 'Delivery details', access: 'DELIVERY_PERSON', params: idParams }, ({ user, params }) => delivery.riderOrder(params.id, user.id))
  .route('patch', '/orders/:id/pickup', { summary: 'Confirm pickup (order goes out for delivery)', access: 'DELIVERY_PERSON', params: idParams }, ({ user, params }) => delivery.pickup(params.id, user))
  .route('patch', '/orders/:id/delivered', { summary: 'Confirm cash collected and delivered', access: 'DELIVERY_PERSON', params: idParams, body: deliveredBody }, ({ user, params, body }) => delivery.deliver(params.id, user, body.collectedAmountInPaise))
  .route('patch', '/orders/:id/failed', { summary: 'Report a failed delivery', access: 'DELIVERY_PERSON', params: idParams, body: reasonBody }, ({ user, params, body }) => delivery.fail(params.id, user, body.reason))
  .route('get', '/collections', { summary: 'Cash collected per day', access: 'DELIVERY_PERSON', query: dateRangeQuery }, ({ user, query }) => delivery.collections(user.id, query.from, query.to));

const findRider = () => UserModel.findOne({ role: 'DELIVERY_PERSON' }).lean();
const requireRider = async () => { const r = await findRider(); if (!r) throw notFound('Delivery person'); return r; };

export const adminDeliveryModule = new ApiModule('/admin/delivery-person', 'Admin: delivery person')
  .route('get', '', { summary: 'The delivery person and current numbers', access: 'ADMIN' }, async () => {
    const r = await findRider();
    return r && { ...toUserDto(r), stats: await delivery.dashboard(String(r._id)) };
  })
  .route('post', '', { summary: 'Create the delivery account', access: 'ADMIN', body: createRiderBody, status: 201 }, async ({ user, body: { password, ...rest } }) => {
    if (await findRider()) throw conflict('DELIVERY_PERSON_EXISTS', 'The store already has a delivery person. Edit that account instead.');
    try {
      const r = await UserModel.create({ ...rest, passwordHash: await hashPassword(password), role: 'DELIVERY_PERSON' });
      await audit(user.id, 'CREATE', 'delivery-person', r._id);
      return toUserDto(r.toObject());
    } catch (e) {
      if (isDuplicateKey(e, 'phone')) throw conflict('PHONE_TAKEN', 'This mobile number is already used by another account');
      throw e;
    }
  })
  .route('patch', '', { summary: 'Edit, reset password, activate or deactivate', access: 'ADMIN', body: updateRiderBody }, async ({ user, body: { password, ...rest } }) => {
    const r = await requireRider();
    try {
      const updated = await UserModel.findByIdAndUpdate(r._id, { ...defined(rest), ...(password && { passwordHash: await hashPassword(password) }) }, { returnDocument: 'after' }).lean();
      if (password || rest.isActive === false) await revokeAllSessions(r._id);
      await audit(user.id, 'UPDATE', 'delivery-person', r._id, { fields: [...Object.keys(defined(rest)), ...(password ? ['password'] : [])] });
      return toUserDto(updated!);
    } catch (e) {
      if (isDuplicateKey(e, 'phone')) throw conflict('PHONE_TAKEN', 'This mobile number is already used by another account');
      throw e;
    }
  })
  .route('get', '/orders', { summary: 'Open deliveries', access: 'ADMIN', query: deliveryOrdersQuery }, async ({ query }) => pageOrders({ deliveryPersonId: (await requireRider())._id, status: { $in: SCOPES[query.scope] } } as QueryFilter<Order>, query, { assignedAt: 1 }))
  .route('get', '/history', { summary: 'Completed and failed deliveries', access: 'ADMIN', query: deliveryHistoryQuery }, async ({ query }) => pageOrders(historyFilter(String((await requireRider())._id), query), query, { updatedAt: -1 }))
  .route('get', '/collections', { summary: 'Cash collected per day', access: 'ADMIN', query: dateRangeQuery }, async ({ query }) => delivery.collections(String((await requireRider())._id), query.from, query.to));
