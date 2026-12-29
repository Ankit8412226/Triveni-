import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { couponDiscount, couponProblem } from '@apna-mart/shared-utils';
import { guest, settings, shopper, user, type Client } from './helpers';

const { CouponModel } = await import('../src/modules/coupons/coupon.model');
let admin: Client;
beforeAll(async () => { admin = (await user('ADMIN')).api; });
beforeEach(async () => { await CouponModel.deleteMany(); await settings({ deliveryChargeInPaise: 2000, freeDeliveryThresholdInPaise: 0, minimumOrderInPaise: 0, acceptingOrders: true, enforceStoreHours: false }); });

const make = async (extra: object = {}) => (await admin('post', '/admin/coupons', { code: 'save20', title: 'Save', type: 'FLAT', value: 2000, minimumOrderInPaise: 10000, ...extra }).expect(201)).body.data;
type Shopper = Awaited<ReturnType<typeof shopper>>;
const preview = async (s: Shopper, couponCode = 'SAVE20') => (await s.api('post', '/checkout/preview', { addressId: s.addressId, couponCode }).expect(200)).body.data;
const buy = (s: Shopper, expectedTotalInPaise: number, couponCode = 'SAVE20') => s.api('post', '/orders', { addressId: s.addressId, expectedTotalInPaise, couponCode }, { 'Idempotency-Key': randomUUID() });
const refill = (s: Shopper) => s.api('post', '/cart/items', { productId: s.product.id, quantity: 3 }).expect(200);
const used = async (id: string) => (await CouponModel.findById(id).lean())!.usedCount;

describe('coupon sums', () => {
  const c = { type: 'PERCENT' as const, value: 10, maxDiscountInPaise: 5000, minimumOrderInPaise: 10000 };
  it('rounds down to a rupee, caps and respects the minimum', () => {
    expect(couponDiscount(c, 12990, 2000)).toBe(1200);
    expect(couponDiscount(c, 90000, 2000)).toBe(5000);
    expect(couponDiscount(c, 9999, 2000)).toBe(0);
    expect(couponProblem(c, 8000, 2000)).toBe('Add ₹20 more to use this coupon');
    expect(couponDiscount({ ...c, type: 'FREE_DELIVERY', value: 0 }, 12000, 2000)).toBe(2000);
    expect(couponProblem({ ...c, type: 'FREE_DELIVERY', value: 0 }, 12000, 0)).toMatch(/already free/);
  });
});

describe('coupons', () => {
  it('takes the discount off on the server and stores it on the order', async () => {
    const c = await make(), s = await shopper();
    expect(c.code).toBe('SAVE20');
    expect(await preview(s)).toMatchObject({ subtotalInPaise: 12000, discountInPaise: 2000, totalAmountInPaise: 12000, coupon: { code: 'SAVE20' } });
    await buy(s, 14000).expect(409);
    const o = (await buy(s, 12000).expect(201)).body.data;
    expect(o).toMatchObject({ discountInPaise: 2000, couponCode: 'SAVE20', totalAmountInPaise: 12000 });
    const [row] = (await admin('get', '/admin/coupons').expect(200)).body.data;
    expect(row).toMatchObject({ usedCount: 1, discountGivenInPaise: 2000 });
    expect((await admin('get', `/admin/orders/${o.id}/receipt`).expect(200)).headers['content-type']).toMatch(/pdf/);
  });
  it('allows one use each, and gives it back when the order is cancelled', async () => {
    const c = await make(), s = await shopper();
    const o = (await buy(s, 12000).expect(201)).body.data;
    await refill(s);
    expect(await preview(s)).toMatchObject({ discountInPaise: 0, totalAmountInPaise: 14000, couponError: 'You have already used this coupon' });
    expect((await buy(s, 12000).expect(422)).body.code).toBe('COUPON_INVALID');
    expect((await s.api('get', '/coupons/mine').expect(200)).body.data).toHaveLength(0);
    await s.api('post', `/orders/${o.id}/cancel`).expect(200);
    expect(await used(c.id)).toBe(0);
    await buy(s, 12000).expect(201);
  });
  it('gives the last one to a single customer when two order together', async () => {
    const c = await make({ totalLimit: 1 }), a = await shopper(), b = await shopper();
    const codes = (await Promise.all([buy(a, 12000), buy(b, 12000)])).map((r) => r.status).sort();
    expect(codes).toEqual([201, 422]);
    expect(await used(c.id)).toBe(1);
  });
  it('knows a first order, dates, switches and small carts', async () => {
    const c = await make({ firstOrderOnly: true, perCustomerLimit: 0 }), s = await shopper();
    await buy(s, 12000).expect(201); await refill(s);
    expect((await preview(s)).couponError).toMatch(/first order/);
    const n = await shopper(), change = (extra: object) => admin('put', `/admin/coupons/${c.id}`, { code: 'SAVE20', title: 'Save', type: 'FLAT', value: 2000, minimumOrderInPaise: 10000, ...extra }).expect(200);
    await change({ minimumOrderInPaise: 20000 }); expect((await preview(n)).couponError).toBe('Add ₹80 more to use this coupon');
    for (const x of [{ endDate: '2020-01-01T00:00:00Z' }, { startDate: '2099-01-01T00:00:00Z' }, { isActive: false }]) { await change(x); expect((await preview(n)).couponError).toMatch(/not valid/); }
    await change({}); expect((await preview(n)).discountInPaise).toBe(2000);
    await admin('delete', `/admin/coupons/${c.id}`).expect(200); await guest('post', '/coupons/check', { code: 'SAVE20' }).expect(422);
  });
  it('lists public coupons only, unless linked, and never shows usage', async () => {
    const hidden = await make({ code: 'SECRET1', isPublic: false }); await make();
    const list = async (q = '') => (await guest('get', `/coupons${q}`).expect(200)).body.data;
    expect((await list()).map((c: { code: string }) => c.code)).toEqual(['SAVE20']);
    expect(await list(`?id=${hidden.id}`)).toHaveLength(2);
    expect((await list())[0].usedCount).toBeUndefined();
    expect((await guest('post', '/coupons/check', { code: ' secret1 ' }).expect(200)).body.data.code).toBe('SECRET1');
  });
  it('refuses bad rules, duplicate codes and other roles', async () => {
    await make();
    const bad = (extra: object, status = 400) => admin('post', '/admin/coupons', { code: 'OTHER', title: 'x', type: 'FLAT', value: 2000, minimumOrderInPaise: 10000, ...extra }).expect(status);
    await bad({ minimumOrderInPaise: 2000 }); await bad({ type: 'PERCENT', value: 95 }); await bad({ code: 'a b' }); await bad({ code: 'save20' }, 409);
    await (await shopper()).api('get', '/admin/coupons').expect(403); await guest('get', '/admin/coupons').expect(401);
  });
});
