import { Types, type ClientSession, type QueryFilter } from 'mongoose';
import type { OrderStatus, ReorderResultDto, Role } from '@apna-mart/shared-types';
import { CANCEL_REQUEST_STATUSES, ORDER_STATUS_LABELS, canTransition, istDateKey } from '@apna-mart/shared-utils';
import { inTransaction } from '../../config/db';
import type { AuthUser } from '../../middleware/auth';
import { badRequest, conflict, isDuplicateKey, notFound } from '../../utils/errors';
import { pickAddress } from '../addresses/address.model';
import { CartModel, getCart, readCart, replaceCart } from '../cart/cart.service';
import { buildCheckout } from '../checkout/checkout.service';
import { releaseCoupon, takeCoupon } from '../coupons/coupon.service';
import { queueNotifications, type Message } from '../notifications/notification.service';
import { sellableProducts } from '../products/product.service';
import { ProductModel } from '../products/product.model';
import { UserModel } from '../users/user.model';
import { CancellationRequestModel, CounterModel, OrderModel, OrderStatusHistoryModel, toOrderDto, type Order } from './order.model';

type StoredOrder = Order & { _id: Types.ObjectId };
type Draft = Omit<Message, 'eventId'>;

async function nextOrderNumber(): Promise<string> {
  const day = istDateKey().slice(2).replaceAll('-', '');
  const c = await CounterModel.findOneAndUpdate({ _id: `order:${day}` }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: 'after' }).lean();
  return `AM-${day}-${String(c!.seq).padStart(4, '0')}`;
}

const adminIds = (session: ClientSession) => UserModel.distinct('_id', { role: 'ADMIN', isActive: true }).session(session);
const toAdmins = async (session: ClientSession, m: Omit<Draft, 'userId' | 'push'>): Promise<Draft[]> => (await adminIds(session)).map((userId) => ({ ...m, userId, push: false }));

const CUSTOMER_TEXT: Partial<Record<OrderStatus, [string, string]>> = {
  ACCEPTED: ['Order accepted', 'has been accepted by the store.'], PREPARING: ['Order being prepared', 'is being packed.'],
  OUT_FOR_DELIVERY: ['Out for delivery', 'is on its way. Please keep cash ready.'], DELIVERED: ['Order delivered', 'has been delivered. Thank you!'],
  CANCELLED: ['Order cancelled', 'has been cancelled.'], REJECTED: ['Order not accepted', 'could not be accepted by the store.'], DELIVERY_FAILED: ['Delivery unsuccessful', 'could not be delivered. The store will contact you.'],
};

async function messagesFor(o: StoredOrder, to: OrderStatus, actorRole: Role, session: ClientSession): Promise<Draft[]> {
  const base = { type: `ORDER_${to}`, data: { orderId: String(o._id) } };
  const out: Draft[] = [];
  const text = CUSTOMER_TEXT[to];
  if (text) out.push({ ...base, userId: o.customerId, title: text[0], body: `Order ${o.orderNumber} ${text[1]}`, push: true });
  if (to === 'ASSIGNED') out.push({ ...base, userId: o.deliveryPersonId, title: 'New delivery assigned', body: `Order ${o.orderNumber} is ready for pickup.`, push: true });
  if (to === 'CANCELLED' && o.deliveryPersonId) out.push({ ...base, userId: o.deliveryPersonId, title: 'Delivery cancelled', body: `Do not deliver order ${o.orderNumber}.`, push: true });
  if ((to === 'CANCELLED' && actorRole === 'CUSTOMER') || to === 'DELIVERED' || to === 'DELIVERY_FAILED') out.push(...(await toAdmins(session, { ...base, title: `Order ${ORDER_STATUS_LABELS[to].toLowerCase()}`, body: `Order ${o.orderNumber}` })));
  return out;
}
const queue = (eventId: string, drafts: Draft[], session: ClientSession) => queueNotifications(drafts.map((d) => ({ ...d, eventId })), session);

export async function placeOrder(userId: string, key: string, input: { addressId: string; customerInstructions?: string; couponCode?: string; expectedTotalInPaise: number }) {
  const findExisting = () => OrderModel.findOne({ customerId: userId, idempotencyKey: key }).lean();
  const existing = await findExisting();
  if (existing) return toOrderDto(existing);

  const { preview, address, revision } = await buildCheckout(userId, input.addressId, input.couponCode);
  const blocked = preview.issues[0];
  if (blocked) {
    // A concurrent retry with the same key may have just emptied the cart by succeeding.
    const done = await findExisting();
    if (done) return toOrderDto(done);
    throw badRequest(blocked.code, blocked.message, preview);
  }
  if (preview.couponError) throw badRequest('COUPON_INVALID', preview.couponError, preview);
  if (preview.totalAmountInPaise !== input.expectedTotalInPaise) throw conflict('PRICE_CHANGED', 'Prices have changed. Please review the new total.', preview);

  const products = await sellableProducts(preview.items.map((i) => i.productId));
  const orderNumber = await nextOrderNumber();
  try {
    const order = await inTransaction(async (session) => {
      const emptied = await CartModel.updateOne({ userId, revision }, { items: [], $inc: { revision: 1 } }, { session });
      if (!emptied.modifiedCount) throw conflict('CART_CHANGED', 'Your cart changed while ordering. Please review it.');
      if (preview.coupon) await takeCoupon(preview.coupon.id, session);
      const [created] = await OrderModel.create([{
        orderNumber, customerId: userId, idempotencyKey: key, deliveryAddress: pickAddress(address!),
        items: preview.items.map((i) => ({ productId: i.productId, productName: i.name, productImageKey: products.get(i.productId)?.imageKey ?? 'missing', unit: i.unit, unitValue: i.unitValue, quantity: i.quantity, unitPriceInPaise: i.priceInPaise, totalPriceInPaise: i.lineTotalInPaise })),
        subtotalInPaise: preview.subtotalInPaise, deliveryChargeInPaise: preview.deliveryChargeInPaise, discountInPaise: preview.discountInPaise, couponId: preview.coupon?.id, couponCode: preview.coupon?.code, totalAmountInPaise: preview.totalAmountInPaise,
        customerInstructions: input.customerInstructions, estimatedDeliveryMinutes: preview.estimatedDeliveryMinutes,
      }], { session });
      const [h] = await OrderStatusHistoryModel.create([{ orderId: created!._id, newStatus: 'PLACED', updatedBy: userId, updatedByRole: 'CUSTOMER' }], { session });
      const base = { type: 'ORDER_PLACED', data: { orderId: String(created!._id) } };
      await queue(String(h!._id), [
        { ...base, userId, title: 'Order placed', body: `We have received order ${orderNumber}.`, push: true },
        ...(await toAdmins(session, { ...base, title: 'New order', body: `Order ${orderNumber} is waiting for you.` })),
      ], session);
      return created!.toObject();
    });
    return await toOrderDto(order);
  } catch (e) {
    const done = isDuplicateKey(e) || (e as { code?: unknown }).code === 'CART_CHANGED' ? await findExisting() : null;
    if (done) return toOrderDto(done);
    throw e;
  }
}

interface TransitionOptions { reason?: string; set?: Partial<Record<keyof Order, unknown>>; unset?: (keyof Order)[]; scope?: QueryFilter<Order>; session?: ClientSession }

/** Every status change goes through here: rule check, guarded update, history and notifications, all or nothing. */
export async function transition(orderId: string | Types.ObjectId, to: OrderStatus, actor: AuthUser, opts: TransitionOptions = {}): Promise<StoredOrder> {
  const run = async (session: ClientSession) => {
    const scope = { _id: orderId, ...opts.scope } as QueryFilter<Order>;
    const current = await OrderModel.findOne(scope).session(session).lean();
    if (!current) throw notFound('Order');
    if (!canTransition(current.status, to, actor.role)) throw conflict('INVALID_TRANSITION', `An order that is "${ORDER_STATUS_LABELS[current.status]}" cannot be changed to "${ORDER_STATUS_LABELS[to]}"`, { status: current.status });
    const updated = await OrderModel.findOneAndUpdate({ ...scope, status: current.status }, { $set: { ...opts.set, status: to }, ...(opts.unset?.length && { $unset: Object.fromEntries(opts.unset.map((k) => [k, 1])) }) }, { session, returnDocument: 'after' }).lean();
    if (!updated) throw conflict('ORDER_CHANGED', 'This order was just updated. Refresh and try again.');
    const [h] = await OrderStatusHistoryModel.create([{ orderId, previousStatus: current.status, newStatus: to, updatedBy: actor.id, updatedByRole: actor.role, reason: opts.reason }], { session });
    if ((to === 'CANCELLED' || to === 'REJECTED') && updated.couponId) await releaseCoupon(updated.couponId, session);
    if (to === 'CANCELLED') await CancellationRequestModel.updateOne({ orderId, status: 'PENDING' }, { status: 'APPROVED', resolvedAt: new Date(), resolvedBy: actor.id }, { session });
    if (to === 'OUT_FOR_DELIVERY') await CancellationRequestModel.updateOne({ orderId, status: 'PENDING' }, { status: 'DECLINED', note: 'The order is already out for delivery', resolvedAt: new Date(), resolvedBy: actor.id }, { session });
    await queue(String(h!._id), await messagesFor(updated as StoredOrder, to, actor.role, session), session);
    return updated as StoredOrder;
  };
  return opts.session ? run(opts.session) : inTransaction(run);
}

export async function orderDetails(filter: QueryFilter<Order>) {
  const o = await OrderModel.findOne(filter).lean();
  if (!o) throw notFound('Order');
  return toOrderDto(o, await CancellationRequestModel.findOne({ orderId: o._id }).sort({ createdAt: -1 }).lean());
}

export async function requestCancellation(orderId: string, user: AuthUser, reason: string) {
  try {
    await inTransaction(async (session) => {
      const o = await OrderModel.findOne({ _id: orderId, customerId: user.id }).session(session).lean();
      if (!o) throw notFound('Order');
      if (o.status === 'PLACED') throw conflict('CANCEL_DIRECTLY', 'You can cancel this order directly');
      if (!CANCEL_REQUEST_STATUSES.includes(o.status)) throw conflict('CANNOT_CANCEL', `This order is ${ORDER_STATUS_LABELS[o.status].toLowerCase()} and can no longer be cancelled`);
      const [r] = await CancellationRequestModel.create([{ orderId, customerId: user.id, reason }], { session });
      await queue(`cancel-request:${r!._id}`, await toAdmins(session, { type: 'CANCELLATION_REQUESTED', title: 'Cancellation requested', body: `A customer wants to cancel order ${o.orderNumber}.`, data: { orderId } }), session);
    });
  } catch (e) {
    if (isDuplicateKey(e, 'orderId')) throw conflict('ALREADY_REQUESTED', 'You have already asked to cancel this order');
    throw e;
  }
  return orderDetails({ _id: orderId, customerId: user.id });
}

export async function resolveCancellation(orderId: string, admin: AuthUser, approve: boolean, note?: string) {
  await inTransaction(async (session) => {
    const r = await CancellationRequestModel.findOneAndUpdate({ orderId, status: 'PENDING' }, { status: approve ? 'APPROVED' : 'DECLINED', note, resolvedBy: admin.id, resolvedAt: new Date() }, { session, returnDocument: 'after' }).lean();
    if (!r) throw notFound('Pending cancellation request');
    if (approve) return void (await transition(orderId, 'CANCELLED', admin, { reason: r.reason, set: { cancellationReason: r.reason }, session }));
    const o = await OrderModel.findById(orderId).session(session).lean();
    await queue(`cancel-declined:${r._id}`, [{ type: 'CANCELLATION_DECLINED', userId: r.customerId, title: 'Cancellation not possible', body: `Order ${o!.orderNumber} will still be delivered.`, data: { orderId }, push: true }], session);
  });
  return orderDetails({ _id: orderId });
}

/** First assignment and explicit retry after a failed delivery. */
export async function assignToRider(orderId: string, admin: AuthUser, from: 'READY_FOR_DELIVERY' | 'DELIVERY_FAILED') {
  const rider = await UserModel.findOne({ role: 'DELIVERY_PERSON' }).lean();
  if (!rider) throw badRequest('NO_DELIVERY_PERSON', 'Create the delivery person account first');
  if (!rider.isActive) throw badRequest('DELIVERY_PERSON_INACTIVE', 'The delivery person account is not active');
  const order = await OrderModel.findById(orderId).select('status').lean();
  if (!order) throw notFound('Order');
  if (order.status !== from) throw conflict('INVALID_TRANSITION', `This order is "${ORDER_STATUS_LABELS[order.status]}"`, { status: order.status });
  await transition(orderId, 'ASSIGNED', admin, { set: { deliveryPersonId: rider._id, assignedAt: new Date() }, unset: ['failureReason', 'failedAt', 'pickedUpAt'], reason: from === 'DELIVERY_FAILED' ? 'Delivery retry' : undefined });
  return orderDetails({ _id: orderId });
}

export async function updateDeliveryNote(orderId: string, deliveryNote: string) {
  await inTransaction(async (session) => {
    const o = await OrderModel.findOneAndUpdate({ _id: orderId, status: { $nin: ['DELIVERED', 'CANCELLED', 'REJECTED'] } }, { deliveryNote }, { session, returnDocument: 'after' }).lean();
    if (!o) throw conflict('ORDER_CLOSED', 'This order can no longer be changed');
    if (['ASSIGNED', 'OUT_FOR_DELIVERY'].includes(o.status)) await queue(`note:${new Types.ObjectId()}`, [{ type: 'DELIVERY_NOTE', userId: o.deliveryPersonId, title: 'Delivery instructions updated', body: `Check order ${o.orderNumber}.`, data: { orderId }, push: true }], session);
  });
  return orderDetails({ _id: orderId });
}

/** Refills the cart at today's prices, skipping anything no longer sold. */
export async function reorder(orderId: string, userId: string): Promise<ReorderResultDto> {
  const o = await OrderModel.findOne({ _id: orderId, customerId: userId }).lean();
  if (!o) throw notFound('Order');
  const products = await sellableProducts(o.items.map((i) => i.productId));
  const ok = o.items.filter((i) => products.has(String(i.productId)));
  if (ok.length) await replaceCart(userId, ok.map((i) => ({ productId: String(i.productId), quantity: i.quantity })), (await readCart(userId)).items.length > 0);
  const missing = o.items.filter((i) => !products.has(String(i.productId)));
  const known = new Map((await ProductModel.find({ _id: { $in: missing.map((i) => i.productId) } }).select('name').lean()).map((p) => [String(p._id), p.name]));
  return {
    cart: await getCart(userId), unavailable: missing.map((i) => known.get(String(i.productId)) ?? i.productName),
    priceChanged: ok.filter((i) => products.get(String(i.productId))!.priceInPaise !== i.unitPriceInPaise).map((i) => i.productName),
  };
}
