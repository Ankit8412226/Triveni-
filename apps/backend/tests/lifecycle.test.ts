import { beforeAll, describe, expect, it } from 'vitest';
import { ORDER_STATUSES, type OrderStatus, type Role } from '@apna-mart/shared-types';
import { canTransition } from '@apna-mart/shared-utils';
import { PASSWORD, advance, guest, nextPhone, place, settings, shopper, user } from './helpers';

const { OrderModel, OrderStatusHistoryModel } = await import('../src/modules/orders/order.model');
const { UserModel } = await import('../src/modules/users/user.model');
type U = Awaited<ReturnType<typeof user>>;
let admin: U, rider: U;
beforeAll(async () => { await settings({ deliveryChargeInPaise: 0 }); admin = await user('ADMIN'); rider = await user('DELIVERY_PERSON'); });
const order = async (until?: OrderStatus) => {
  const s = await shopper();
  const id = (await place(s, 12000).expect(201)).body.data.id as string;
  if (until && until !== 'PLACED') await advance(id, admin.api, rider.api, until);
  return { ...s, orderId: id };
};
const pay = { codCollected: true, collectedAmountInPaise: 12000 };

describe('state machine rules', () => {
  it('allows exactly the documented moves', () => {
    const allowed: string[] = [];
    for (const f of ORDER_STATUSES) for (const t of ORDER_STATUSES) for (const r of ['CUSTOMER', 'ADMIN', 'DELIVERY_PERSON'] as Role[]) if (canTransition(f, t, r)) allowed.push(`${r} ${f}>${t}`);
    expect(allowed.sort()).toEqual([
      'ADMIN ACCEPTED>CANCELLED', 'ADMIN ACCEPTED>PREPARING', 'ADMIN ASSIGNED>CANCELLED', 'ADMIN DELIVERY_FAILED>ASSIGNED', 'ADMIN DELIVERY_FAILED>CANCELLED', 'ADMIN PLACED>ACCEPTED', 'ADMIN PLACED>CANCELLED', 'ADMIN PLACED>REJECTED',
      'ADMIN PREPARING>CANCELLED', 'ADMIN PREPARING>READY_FOR_DELIVERY', 'ADMIN READY_FOR_DELIVERY>ASSIGNED', 'ADMIN READY_FOR_DELIVERY>CANCELLED', 'CUSTOMER PLACED>CANCELLED',
      'DELIVERY_PERSON ASSIGNED>OUT_FOR_DELIVERY', 'DELIVERY_PERSON OUT_FOR_DELIVERY>DELIVERED', 'DELIVERY_PERSON OUT_FOR_DELIVERY>DELIVERY_FAILED',
    ].sort());
  });
});

describe('full journey', () => {
  it('goes from placed to delivered with cash, recording every step', async () => {
    const o = await order('OUT_FOR_DELIVERY');
    await rider.api('patch', `/delivery/orders/${o.orderId}/delivered`, { collectedAmountInPaise: 12000 }).expect(400);
    expect((await rider.api('patch', `/delivery/orders/${o.orderId}/delivered`, { ...pay, collectedAmountInPaise: 11000 }).expect(422)).body.code).toBe('WRONG_AMOUNT');
    expect((await OrderModel.findById(o.orderId))!.paymentStatus).toBe('PENDING');
    const d = (await rider.api('patch', `/delivery/orders/${o.orderId}/delivered`, pay).expect(200)).body.data;
    expect(d).toMatchObject({ status: 'DELIVERED', paymentStatus: 'COLLECTED', collectedAmountInPaise: 12000 });
    expect(d.deliveredAt).toBe(d.collectedAt);
    expect(String((await OrderModel.findById(o.orderId))!.collectedBy)).toBe(rider.id);
    const t = (await o.api('get', `/orders/${o.orderId}/timeline`).expect(200)).body.data;
    expect(t.map((x: { newStatus: string }) => x.newStatus)).toEqual(['PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_DELIVERY', 'ASSIGNED', 'OUT_FOR_DELIVERY', 'DELIVERED']);
    expect(t[1]).toMatchObject({ previousStatus: 'PLACED', updatedByRole: 'ADMIN' });
    expect(t[1].updatedBy).toBeUndefined();
    await rider.api('patch', `/delivery/orders/${o.orderId}/delivered`, pay).expect(409);
    await admin.api('patch', `/admin/orders/${o.orderId}/status`, { status: 'PREPARING' }).expect(409);
    await admin.api('post', `/admin/orders/${o.orderId}/cancel`, { reason: 'too late' }).expect(409);
  });
  it('lets only one of two simultaneous decisions win', async () => {
    const o = await order();
    const rs = await Promise.all([admin.api('patch', `/admin/orders/${o.orderId}/accept`), o.api('post', `/orders/${o.orderId}/cancel`, {})]);
    expect(rs.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await OrderStatusHistoryModel.countDocuments({ orderId: o.orderId })).toBe(2);
  });
});

describe('failed delivery', () => {
  it('needs a reason and an explicit admin retry', async () => {
    const o = await order('OUT_FOR_DELIVERY');
    await rider.api('patch', `/delivery/orders/${o.orderId}/failed`, {}).expect(400);
    await rider.api('patch', `/delivery/orders/${o.orderId}/failed`, { reason: 'Nobody at home' }).expect(200);
    expect((await rider.api('get', '/delivery/orders/history?status=DELIVERY_FAILED')).body.pagination.total).toBe(1);
    await rider.api('patch', `/delivery/orders/${o.orderId}/pickup`).expect(409);
    await admin.api('post', `/admin/orders/${o.orderId}/assign`).expect(409);
    const r = (await admin.api('post', `/admin/orders/${o.orderId}/reassign`).expect(200)).body.data;
    expect(r.status).toBe('ASSIGNED');
    expect(r.failureReason).toBeUndefined();
    await rider.api('patch', `/delivery/orders/${o.orderId}/pickup`).expect(200);
    await rider.api('patch', `/delivery/orders/${o.orderId}/delivered`, pay).expect(200);
  });
  it('will not assign to an inactive delivery person', async () => {
    const o = await order('READY_FOR_DELIVERY');
    await UserModel.updateOne({ _id: rider.id }, { isActive: false });
    expect((await admin.api('post', `/admin/orders/${o.orderId}/assign`).expect(422)).body.code).toBe('DELIVERY_PERSON_INACTIVE');
    await UserModel.updateOne({ _id: rider.id }, { isActive: true });
    await admin.api('post', `/admin/orders/${o.orderId}/assign`).expect(200);
  });
});

describe('cancelling', () => {
  it('is direct before acceptance and by request afterwards', async () => {
    const a = await order();
    expect((await a.api('post', `/orders/${a.orderId}/cancel`, {}).expect(200)).body.data.status).toBe('CANCELLED');
    const b = await order('ACCEPTED');
    await b.api('post', `/orders/${b.orderId}/cancel`, {}).expect(409);
    await b.api('post', `/orders/${b.orderId}/cancel-request`, { reason: 'Ordered twice' }).expect(201);
    expect((await b.api('post', `/orders/${b.orderId}/cancel-request`, { reason: 'Ordered twice' }).expect(409)).body.code).toBe('ALREADY_REQUESTED');
    expect((await admin.api('get', '/admin/orders?cancellationRequested=true')).body.pagination.total).toBe(1);
    const declined = (await admin.api('post', `/admin/orders/${b.orderId}/cancellation-request/resolve`, { approve: false, note: 'Already packed' }).expect(200)).body.data;
    expect(declined).toMatchObject({ status: 'ACCEPTED', cancellationRequest: { status: 'DECLINED' } });
    await b.api('post', `/orders/${b.orderId}/cancel-request`, { reason: 'Please cancel' }).expect(201);
    expect((await admin.api('post', `/admin/orders/${b.orderId}/cancellation-request/resolve`, { approve: true }).expect(200)).body.data).toMatchObject({ status: 'CANCELLED', cancellationReason: 'Please cancel' });
  });
  it('needs a reason to reject, and rejection is final', async () => {
    const o = await order();
    await admin.api('patch', `/admin/orders/${o.orderId}/reject`, {}).expect(400);
    await admin.api('patch', `/admin/orders/${o.orderId}/reject`, { reason: 'Too far away' }).expect(200);
    await admin.api('patch', `/admin/orders/${o.orderId}/accept`).expect(409);
  });
});

describe('delivery person', () => {
  it('cannot act as admin, and there can be only one', async () => {
    const o = await order();
    await rider.api('patch', `/admin/orders/${o.orderId}/accept`).expect(403);
    await rider.api('get', `/delivery/orders/${o.orderId}`).expect(404);
    const again = { name: 'Second', phone: nextPhone(), password: PASSWORD };
    expect((await admin.api('post', '/admin/delivery-person', again).expect(409)).body.code).toBe('DELIVERY_PERSON_EXISTS');
    await expect(UserModel.create({ ...again, role: 'DELIVERY_PERSON' })).rejects.toThrow(/duplicate key/);
  });
  it('password reset by the admin ends old sessions', async () => {
    await admin.api('patch', '/admin/delivery-person', { password: 'newpass123' }).expect(200);
    await guest('post', '/auth/refresh', { refreshToken: rider.session.refreshToken }).expect(401);
    await guest('post', '/auth/delivery/login', { phone: rider.phone, password: 'newpass123' }).expect(200);
  });
});
