import type { QueryFilter } from 'mongoose';
import type { z } from 'zod';
import type { AuthUser } from '../../middleware/auth';
import { ACTIVE_STATUSES, CLOSED_STATUSES, ORDER_STATUS_LABELS, formatDateTime, istDateKey } from '@apna-mart/shared-utils';
import { adminOrdersQuery, adminStatusBody, customerOrdersQuery, deliveryNoteBody, idParams, pageQuery, placeOrderBody, reasonBody, resolveCancellationBody } from '@apna-mart/validation';
import { ApiModule } from '../../utils/api-module';
import { badRequest, notFound } from '../../utils/errors';
import { Page, contains, dayRange, skipOf } from '../../utils/helpers';
import { audit } from '../audit/audit.model';
import { getSettings, toPublicSettings } from '../settings/settings.model';
import { CancellationRequestModel, OrderModel, OrderStatusHistoryModel, toOrderDto, toTimelineDto, type Order } from './order.model';
import * as orders from './order.service';
import { buildReceipt } from './receipt';

export async function pageOrders(filter: QueryFilter<Order>, q: { page: number; limit: number }, sort: Record<string, 1 | -1> = { createdAt: -1 }) {
  const [rows, total] = await Promise.all([OrderModel.find(filter).sort(sort).skip(skipOf(q)).limit(q.limit).lean(), OrderModel.countDocuments(filter)]);
  const requests = new Map((await CancellationRequestModel.find({ orderId: { $in: rows.map((r) => r._id) }, status: 'PENDING' }).lean()).map((r) => [String(r.orderId), r]));
  return new Page(await Promise.all(rows.map((o) => toOrderDto(o, requests.get(String(o._id))))), total, q);
}
const timeline = async (orderId: string) => (await OrderStatusHistoryModel.find({ orderId }).sort({ createdAt: 1, _id: 1 }).lean()).map(toTimelineDto);

const FILTERS: Record<string, QueryFilter<Order>> = {
  all: {}, active: { status: { $in: ACTIVE_STATUSES } }, delivered: { status: 'DELIVERED' }, cancelled: { status: { $in: ['CANCELLED', 'REJECTED'] } },
};

export const orderModule = new ApiModule('/orders', 'Orders')
  .route('post', '', { summary: 'Place an order from the saved cart', access: 'CUSTOMER', body: placeOrderBody, status: 201, message: 'Order placed', headers: [{ name: 'Idempotency-Key', description: 'Unique per checkout attempt; repeating it returns the same order' }] }, async ({ user, body, req }) => {
    const key = req.get('idempotency-key')?.trim() ?? '';
    if (!/^[\w-]{16,100}$/.test(key)) throw badRequest('IDEMPOTENCY_KEY_REQUIRED', 'Send an Idempotency-Key header of 16 to 100 letters, digits or dashes');
    return orders.placeOrder(user.id, key, body);
  })
  .route('get', '', { summary: 'My orders', access: 'CUSTOMER', query: customerOrdersQuery }, ({ user, query }) => pageOrders({ customerId: user.id, ...FILTERS[query.filter] }, query))
  .route('get', '/active', { summary: 'My active orders', access: 'CUSTOMER', query: pageQuery }, ({ user, query }) => pageOrders({ customerId: user.id, ...FILTERS.active }, query))
  .route('get', '/history', { summary: 'My finished orders', access: 'CUSTOMER', query: pageQuery }, ({ user, query }) => pageOrders({ customerId: user.id, status: { $in: CLOSED_STATUSES } }, query))
  .route('get', '/:id', { summary: 'Order details', access: 'CUSTOMER', params: idParams }, ({ user, params }) => orders.orderDetails({ _id: params.id, customerId: user.id }))
  .route('get', '/:id/timeline', { summary: 'Order status history', access: 'CUSTOMER', params: idParams }, async ({ user, params }) => {
    if (!(await OrderModel.exists({ _id: params.id, customerId: user.id }))) throw notFound('Order');
    // Customers see what happened, not which staff account did it.
    return (await timeline(params.id)).map(({ updatedBy: _hidden, ...t }) => t);
  })
  .route('post', '/:id/cancel', { summary: 'Cancel before the store accepts', access: 'CUSTOMER', params: idParams, body: reasonBody.partial() }, async ({ user, params, body }) => {
    const reason = body.reason ?? 'Cancelled by customer';
    await orders.transition(params.id, 'CANCELLED', user, { reason, set: { cancellationReason: reason }, scope: { customerId: user.id } as QueryFilter<Order> });
    return orders.orderDetails({ _id: params.id });
  })
  .route('post', '/:id/cancel-request', { summary: 'Ask the store to cancel an accepted order', access: 'CUSTOMER', params: idParams, body: reasonBody, status: 201 }, ({ user, params, body }) => orders.requestCancellation(params.id, user, body.reason))
  .route('post', '/:id/reorder', { summary: 'Put the items back in the cart at current prices', access: 'CUSTOMER', params: idParams }, ({ user, params }) => orders.reorder(params.id, user.id));

async function adminFilter(q: z.output<typeof adminOrdersQuery>): Promise<QueryFilter<Order>> {
  const created = dayRange(q.from, q.to);
  return {
    ...(q.status && { status: q.status }), ...(q.customerId && { customerId: q.customerId }), ...(created && { createdAt: created }),
    ...(q.q && { $or: [{ orderNumber: contains(q.q) }, { 'deliveryAddress.fullName': contains(q.q) }, { 'deliveryAddress.phone': contains(q.q) }] }),
    ...(q.cancellationRequested && { _id: { $in: await CancellationRequestModel.distinct('orderId', { status: 'PENDING' }) } }),
  };
}
/** Quotes a value, and defuses text that a spreadsheet would run as a formula. */
const csvCell = (v: unknown) => {
  const s = String(v ?? '');
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;
};
const done = async (user: AuthUser, id: string, action: string) => { await audit(user.id, action, 'order', id); return orders.orderDetails({ _id: id }); };

export const adminOrderModule = new ApiModule('/admin/orders', 'Admin: orders')
  .route('get', '', { summary: 'List and filter orders', access: 'ADMIN', query: adminOrdersQuery }, async ({ query }) => pageOrders(await adminFilter(query), query))
  .route('get', '/counts', { summary: 'Orders per status, for tabs and new-order alerts', access: 'ADMIN' }, async () => {
    const [rows, latest, cancellationRequests] = await Promise.all([
      OrderModel.aggregate<{ _id: string; n: number }>([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
      OrderModel.findOne({ status: 'PLACED' }).sort({ createdAt: -1 }).select('_id').lean(), CancellationRequestModel.countDocuments({ status: 'PENDING' }),
    ]);
    return { counts: Object.fromEntries(rows.map((r) => [r._id, r.n])), latestNewOrderId: latest ? String(latest._id) : null, cancellationRequests };
  })
  .route('get', '/export', { summary: 'Export filtered orders as CSV', access: 'ADMIN', query: adminOrdersQuery, produces: 'text/csv' }, async ({ user, query, res }) => {
    const cursor = OrderModel.find(await adminFilter(query)).sort({ createdAt: -1 }).limit(20_000).lean().cursor();
    await audit(user.id, 'EXPORT', 'order');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="orders-${istDateKey()}.csv"`);
    // The byte order mark makes Excel read Hindi text correctly.
    res.write(`\uFEFF${['Order ID', 'Date', 'Customer', 'Phone', 'Address', 'Items', 'Subtotal', 'Delivery', 'Discount', 'Coupon', 'Total', 'Payment', 'Status', 'Reason'].map(csvCell).join(',')}\r\n`);
    for await (const o of cursor) {
      const a = o.deliveryAddress;
      const row = [o.orderNumber, formatDateTime(o.createdAt), a.fullName, a.phone, [a.houseNumber, a.street, a.locality, a.landmark, a.village, a.city, a.pincode].filter(Boolean).join(', '), o.items.map((i) => `${i.productName} x${i.quantity}`).join('; '), o.subtotalInPaise / 100, o.deliveryChargeInPaise / 100, (o.discountInPaise ?? 0) / 100, o.couponCode, o.totalAmountInPaise / 100, o.paymentStatus, ORDER_STATUS_LABELS[o.status], o.cancellationReason ?? o.rejectionReason ?? o.failureReason];
      if (!res.write(`${row.map(csvCell).join(',')}\r\n`)) await new Promise<void>((r) => { res.once('drain', r); res.once('close', r); });
      if (res.destroyed) break;
    }
    res.end();
  })
  .route('get', '/:id', { summary: 'Order details with history', access: 'ADMIN', params: idParams }, async ({ params }) => ({ ...(await orders.orderDetails({ _id: params.id })), timeline: await timeline(params.id) }))
  .route('patch', '/:id/accept', { summary: 'Accept an order', access: 'ADMIN', params: idParams }, async ({ user, params }) => { await orders.transition(params.id, 'ACCEPTED', user); return done(user, params.id, 'ACCEPT'); })
  .route('patch', '/:id/reject', { summary: 'Reject an order', access: 'ADMIN', params: idParams, body: reasonBody }, async ({ user, params, body }) => { await orders.transition(params.id, 'REJECTED', user, { reason: body.reason, set: { rejectionReason: body.reason } }); return done(user, params.id, 'REJECT'); })
  .route('patch', '/:id/status', { summary: 'Mark as preparing or ready', access: 'ADMIN', params: idParams, body: adminStatusBody }, async ({ user, params, body }) => { await orders.transition(params.id, body.status, user); return done(user, params.id, body.status); })
  .route('patch', '/:id/delivery-note', { summary: 'Add or change instructions for the delivery person', access: 'ADMIN', params: idParams, body: deliveryNoteBody }, async ({ user, params, body }) => { await orders.updateDeliveryNote(params.id, body.deliveryNote); return done(user, params.id, 'DELIVERY_NOTE'); })
  .route('post', '/:id/assign', { summary: 'Send to the delivery person', access: 'ADMIN', params: idParams }, async ({ user, params }) => { await orders.assignToRider(params.id, user, 'READY_FOR_DELIVERY'); return done(user, params.id, 'ASSIGN'); })
  .route('post', '/:id/reassign', { summary: 'Retry a failed delivery', access: 'ADMIN', params: idParams }, async ({ user, params }) => { await orders.assignToRider(params.id, user, 'DELIVERY_FAILED'); return done(user, params.id, 'REASSIGN'); })
  .route('post', '/:id/cancel', { summary: 'Cancel an order', access: 'ADMIN', params: idParams, body: reasonBody }, async ({ user, params, body }) => { await orders.transition(params.id, 'CANCELLED', user, { reason: body.reason, set: { cancellationReason: body.reason } }); return done(user, params.id, 'CANCEL'); })
  .route('post', '/:id/cancellation-request/resolve', { summary: 'Approve or decline a cancellation request', access: 'ADMIN', params: idParams, body: resolveCancellationBody }, async ({ user, params, body }) => { await orders.resolveCancellation(params.id, user, body.approve, body.note); return done(user, params.id, body.approve ? 'CANCELLATION_APPROVED' : 'CANCELLATION_DECLINED'); })
  .route('get', '/:id/receipt', { summary: 'Download the receipt', access: 'ADMIN', params: idParams, produces: 'application/pdf' }, async ({ params, res }) => {
    const order = await orders.orderDetails({ _id: params.id });
    const pdf = await buildReceipt(order, await toPublicSettings(await getSettings()));
    res.setHeader('Content-Disposition', `attachment; filename="${order.orderNumber}.pdf"`);
    res.type('application/pdf').send(pdf);
  });
