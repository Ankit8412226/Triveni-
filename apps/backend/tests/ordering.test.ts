import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addressInput, category, place, product, settings, shopper, user, type Client } from './helpers';

const { OrderModel } = await import('../src/modules/orders/order.model');
const { ProductModel } = await import('../src/modules/products/product.model');
const { StoreSettingsModel, closedReason } = await import('../src/modules/settings/settings.model');
let admin: Client;
beforeAll(async () => { admin = (await user('ADMIN')).api; });
beforeEach(() => settings({ deliveryChargeInPaise: 2000, freeDeliveryThresholdInPaise: 50000, minimumOrderInPaise: 0, acceptingOrders: true, enforceStoreHours: false }));

describe('addresses', () => {
  it('keeps exactly one default and protects ownership', async () => {
    const [a, b] = [await user('CUSTOMER'), await user('CUSTOMER')];
    const first = (await a.api('post', '/addresses', addressInput).expect(201)).body.data;
    expect(first.isDefault).toBe(true);
    const second = (await a.api('post', '/addresses', { ...addressInput, landmark: 'Temple', isDefault: true }).expect(201)).body.data;
    const list = (await a.api('get', '/addresses').expect(200)).body.data;
    expect(list.filter((x: { isDefault: boolean }) => x.isDefault).map((x: { id: string }) => x.id)).toEqual([second.id]);
    expect((await a.api('patch', `/addresses/${second.id}`, addressInput).expect(200)).body.data.landmark).toBeUndefined();
    await b.api('patch', `/addresses/${first.id}`, addressInput).expect(404);
    await b.api('delete', `/addresses/${first.id}`).expect(404);
    await a.api('delete', `/addresses/${second.id}`).expect(200);
    expect((await a.api('get', '/addresses')).body.data[0].isDefault).toBe(true);
    await a.api('post', '/addresses', { ...addressInput, pincode: '012345' }).expect(400);
  });
});

describe('cart', () => {
  it('adds to the existing line instead of duplicating it', async () => {
    const s = await shopper();
    const r = (await s.api('post', '/cart/items', { productId: s.product.id, quantity: 2 }).expect(200)).body.data;
    expect(r.items).toHaveLength(1);
    expect(r).toMatchObject({ itemCount: 5, subtotalInPaise: 20000 });
    for (const quantity of [0, -1, 1.5, 100]) await s.api('patch', `/cart/items/${s.product.id}`, { quantity }).expect(400);
  });
  it('survives simultaneous adds', async () => {
    const s = await shopper();
    await Promise.all([1, 2, 3].map(() => s.api('post', '/cart/items', { productId: s.product.id }).expect(200)));
    expect((await s.api('get', '/cart')).body.data.itemCount).toBe(6);
  });
  it('merges a guest cart repeatably', async () => {
    const s = await shopper();
    const extra = await product();
    const merge = () => s.api('put', '/cart', { merge: true, items: [{ productId: s.product.id, quantity: 2 }, { productId: extra.id, quantity: 1 }] }).expect(200);
    await merge();
    expect((await merge()).body.data.itemCount).toBe(4);
  });
});

describe('checkout', () => {
  it('works out delivery on the server', async () => {
    const s = await shopper();
    const preview = async () => (await s.api('post', '/checkout/preview', { addressId: s.addressId }).expect(200)).body.data;
    expect(await preview()).toMatchObject({ subtotalInPaise: 12000, deliveryChargeInPaise: 2000, totalAmountInPaise: 14000, canPlaceOrder: true });
    await settings({ freeDeliveryThresholdInPaise: 12000 });
    expect(await preview()).toMatchObject({ deliveryChargeInPaise: 0, totalAmountInPaise: 12000 });
  });
  it('blocks closed store, small orders, empty carts, missing address and withdrawn products', async () => {
    const s = await shopper();
    const code = async () => (await place(s, 14000).expect(422)).body.code;
    await settings({ acceptingOrders: false }); expect(await code()).toBe('STORE_CLOSED');
    await settings({ acceptingOrders: true, minimumOrderInPaise: 99900 }); expect(await code()).toBe('MINIMUM_NOT_MET');
    await settings({ minimumOrderInPaise: 0 });
    await ProductModel.updateOne({ _id: s.product.id }, { isActive: false }); expect(await code()).toBe('PRODUCT_UNAVAILABLE');
    await s.api('delete', '/cart').expect(200); expect(await code()).toBe('EMPTY_CART');
    const other = await shopper();
    expect((await place({ api: other.api, addressId: s.addressId }, 14000).expect(422)).body.code).toBe('ADDRESS_REQUIRED');
  });
  it('respects opening hours when enforced, including past midnight', async () => {
    const at = (t: string) => new Date(`2026-01-10T${t}:00+05:30`);
    const s = (openingTime: string, closingTime: string) => ({ ...new StoreSettingsModel().toObject(), enforceStoreHours: true, openingTime, closingTime });
    expect(closedReason(s('08:00', '21:00'), at('07:59'))).toBeTruthy();
    expect(closedReason(s('08:00', '21:00'), at('08:00'))).toBeNull();
    expect(closedReason(s('18:00', '02:00'), at('01:30'))).toBeNull();
  });
});

describe('placing an order', () => {
  it('snapshots prices and address, ignoring amounts the client invents', async () => {
    const s = await shopper();
    const r = (await s.api('post', '/orders', { addressId: s.addressId, expectedTotalInPaise: 14000, totalAmountInPaise: 1, status: 'DELIVERED', customerId: 'x' }, { 'Idempotency-Key': randomUUID() }).expect(201)).body.data;
    expect(r).toMatchObject({ status: 'PLACED', paymentStatus: 'PENDING', totalAmountInPaise: 14000, customerId: s.id });
    expect(r.orderNumber).toMatch(/^AM-\d{6}-\d{4,}$/);
    await ProductModel.updateOne({ _id: s.product.id }, { name: 'Changed', priceInPaise: 9900 });
    await admin('delete', `/admin/products/${s.product.id}`).expect(200);
    await s.api('delete', `/addresses/${s.addressId}`).expect(200);
    const again = (await s.api('get', `/orders/${r.id}`).expect(200)).body.data;
    expect(again.items[0]).toMatchObject({ productName: 'Aata', unitPriceInPaise: 4000, totalPriceInPaise: 12000 });
    expect(again.deliveryAddress.locality).toBe('Gandhi Nagar');
    expect((await s.api('get', '/cart')).body.data.items).toHaveLength(0);
  });
  it('makes the customer review a changed price', async () => {
    const s = await shopper();
    await ProductModel.updateOne({ _id: s.product.id }, { priceInPaise: 5000 });
    const r = await place(s, 14000).expect(409);
    expect(r.body).toMatchObject({ code: 'PRICE_CHANGED', details: { totalAmountInPaise: 17000 } });
    await place(s, 17000).expect(201);
  });
  it('creates one order for many taps on the same checkout', async () => {
    const s = await shopper();
    const key = randomUUID();
    const rs = await Promise.all(Array.from({ length: 6 }, () => place(s, 14000, key)));
    expect(rs.map((r) => r.status)).toEqual(Array(6).fill(201));
    expect(new Set(rs.map((r) => r.body.data.id)).size).toBe(1);
    expect(await OrderModel.countDocuments({ customerId: s.id })).toBe(1);
  });
  it('creates one order even if two devices check out the same cart', async () => {
    const s = await shopper();
    const rs = await Promise.all([place(s, 14000), place(s, 14000)]);
    expect(rs.filter((r) => r.status === 201)).toHaveLength(1);
    expect(await OrderModel.countDocuments({ customerId: s.id })).toBe(1);
  });
  it('needs an idempotency key', async () => {
    const s = await shopper();
    await s.api('post', '/orders', { addressId: s.addressId, expectedTotalInPaise: 14000 }).expect(422);
  });
});

describe('customer order history', () => {
  it("lists by filter and never shows another customer's order", async () => {
    const [s, other] = [await shopper(), await shopper()];
    const id = (await place(s, 14000).expect(201)).body.data.id;
    for (const path of ['', '/timeline']) await other.api('get', `/orders/${id}${path}`).expect(404);
    await other.api('post', `/orders/${id}/cancel`, {}).expect(404);
    await other.api('post', `/orders/${id}/reorder`).expect(404);
    expect((await s.api('get', '/orders/active')).body.pagination.total).toBe(1);
    await s.api('post', `/orders/${id}/cancel`, {}).expect(200);
    expect((await s.api('get', '/orders/active')).body.pagination.total).toBe(0);
    expect((await s.api('get', '/orders?filter=cancelled')).body.pagination.total).toBe(1);
  });
  it('reorders at current prices and reports what is gone', async () => {
    const s = await shopper();
    const gone = await product({ name: 'Old Item', priceInPaise: 1000, categoryId: (await category()).id });
    await s.api('post', '/cart/items', { productId: gone.id }).expect(200);
    const id = (await place(s, 15000).expect(201)).body.data.id;
    await ProductModel.updateOne({ _id: s.product.id }, { priceInPaise: 4400 });
    await admin('delete', `/admin/products/${gone.id}`).expect(200);
    const r = (await s.api('post', `/orders/${id}/reorder`).expect(200)).body.data;
    expect(r).toMatchObject({ unavailable: ['Old Item'], priceChanged: ['Aata'] });
    expect(r.cart.subtotalInPaise).toBe(13200);
  });
});
