import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { istDateKey } from '@apna-mart/shared-utils';
import { advance, app, place, settings, shopper, user } from './helpers';

const { AddressModel } = await import('../src/modules/addresses/address.model');
const { AuditLogModel } = await import('../src/modules/audit/audit.model');
type U = Awaited<ReturnType<typeof user>>;
let admin: U, rider: U, buyer: Awaited<ReturnType<typeof shopper>>, orderId: string;
beforeAll(async () => {
  await settings({ deliveryChargeInPaise: 0 });
  admin = await user('ADMIN'); rider = await user('DELIVERY_PERSON'); buyer = await shopper();
  await AddressModel.updateOne({ _id: buyer.addressId }, { fullName: '=HYPERLINK("http://evil")', street: 'गांधी मार्ग, "A" Block' });
  orderId = (await place(buyer, 12000).expect(201)).body.data.id;
  await advance(orderId, admin.api, rider.api, 'OUT_FOR_DELIVERY');
  await rider.api('patch', `/delivery/orders/${orderId}/delivered`, { codCollected: true, collectedAmountInPaise: 12000 }).expect(200);
  await place(await shopper(), 12000).expect(201);
});

describe('dashboard', () => {
  it('counts only real, delivered money', async () => {
    const s = (await admin.api('get', '/admin/dashboard/summary').expect(200)).body.data;
    expect(s).toMatchObject({ todayOrders: 2, todaySalesInPaise: 12000, monthSalesInPaise: 12000, todayCodInPaise: 12000, totalCustomers: 2, rangeOrders: 2, statusCounts: { PLACED: 1, DELIVERED: 1, REJECTED: 0 } });
    expect((await admin.api('get', '/admin/dashboard/popular-products')).body.data).toEqual([expect.objectContaining({ name: 'Aata', quantity: 3, revenueInPaise: 12000 })]);
  });
  it('fills quiet days with zero and groups by week and month', async () => {
    const days = (await admin.api('get', '/admin/dashboard/order-trends').expect(200)).body.data;
    expect(days).toHaveLength(30);
    expect(days.at(-1)).toEqual({ date: istDateKey(), orders: 2, salesInPaise: 12000 });
    for (const interval of ['week', 'month']) {
      const r = (await admin.api('get', `/admin/dashboard/sales?interval=${interval}`).expect(200)).body.data as { orders: number }[];
      expect(r.reduce((n, p) => n + p.orders, 0)).toBe(2);
    }
    await admin.api('get', '/admin/dashboard/summary?from=2026-02-01&to=2026-01-01').expect(422);
  });
  it('agrees with the delivery app about cash', async () => {
    expect((await rider.api('get', '/delivery/dashboard')).body.data).toMatchObject({ assignedToday: 1, completedToday: 1, codTodayInPaise: 12000, pendingPickups: 0 });
    expect((await admin.api('get', '/admin/delivery-person/collections')).body.data).toMatchObject({ totalInPaise: 12000, totalOrders: 1 });
  });
});

describe('order documents', () => {
  it('exports CSV that a spreadsheet will not execute', async () => {
    const r = await admin.api('get', '/admin/orders/export?status=DELIVERED').expect(200);
    expect(r.headers['content-type']).toContain('text/csv');
    expect(r.text).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(r.text).toContain('गांधी मार्ग');
    expect(r.text.trim().split('\r\n')).toHaveLength(2);
  });
  it('builds a PDF receipt, including Hindi text', async () => {
    const r = await admin.api('get', `/admin/orders/${orderId}/receipt`).buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (d: Buffer) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); }).expect(200);
    expect((r.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    expect((r.body as Buffer).length).toBeGreaterThan(5000);
  });
});

describe('customers', () => {
  it('shows order value from delivered orders only', async () => {
    const r = (await admin.api('get', `/admin/customers/${buyer.id}`).expect(200)).body.data;
    expect(r).toMatchObject({ deliveredOrders: 1, deliveredValueInPaise: 12000, activeOrders: 0 });
    expect(r.addresses).toHaveLength(1);
    expect(r.latestOrder).toMatchObject({ orderNumber: expect.any(String), status: expect.any(String) });
    const ordering = (await admin.api('get', '/admin/customers?hasActiveOrder=true&limit=100')).body.data as { id: string; activeOrders: number }[];
    expect(ordering.some((c) => c.id === buyer.id)).toBe(false);
    expect(ordering.every((c) => c.activeOrders > 0)).toBe(true);
    expect((await admin.api('get', `/admin/customers?q=${buyer.phone}`)).body.pagination.total).toBe(1);
  });
  it('erases personal data only on request, keeping order records', async () => {
    await admin.api('delete', `/admin/customers/${buyer.id}`).expect(409);
    await buyer.api('post', '/users/me/deletion-request').expect(200);
    await buyer.api('delete', '/users/me/deletion-request').expect(200);
    await admin.api('delete', `/admin/customers/${buyer.id}`).expect(409);
    await buyer.api('post', `/admin/customers/${buyer.id}/deletion-request`).expect(403);
    await admin.api('post', `/admin/customers/${buyer.id}/deletion-request`).expect(200);
    await admin.api('delete', `/admin/customers/${buyer.id}`).expect(200);
    await buyer.api('get', '/auth/me').expect(401);
    expect(await AddressModel.countDocuments({ userId: buyer.id })).toBe(0);
    await admin.api('get', `/admin/orders/${orderId}`).expect(200);
  });
});

describe('settings and platform', () => {
  it('updates public settings and writes an audit entry without values', async () => {
    await admin.api('patch', '/admin/settings', { deliveryChargeInPaise: 3000, contactNumber: '' }).expect(200);
    expect((await request(app).get('/api/v1/settings/public')).body.data.deliveryChargeInPaise).toBe(3000);
    await admin.api('patch', '/admin/settings', { openingTime: '25:00' }).expect(400);
    expect((await AuditLogModel.findOne({ entity: 'settings' }).lean())!.meta.fields).toContain('deliveryChargeInPaise');
  });
  it('returns the standard error shape, request ids and health', async () => {
    const id = randomUUID();
    const r = await request(app).get('/api/v1/nope').set('X-Request-Id', id).expect(404);
    expect(r.body).toMatchObject({ success: false, code: 'ROUTE_NOT_FOUND', errors: [], requestId: id });
    expect((await request(app).post('/api/v1/auth/login').set('Content-Type', 'application/json').send('{bad')).body.code).toBe('INVALID_JSON');
    await request(app).get('/health').expect(200);
  });
});
