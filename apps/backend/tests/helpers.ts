import sharp from 'sharp';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import type { Role } from '@apna-mart/shared-types';

const { createApp } = await import('../src/app');
const { UserModel } = await import('../src/modules/users/user.model');
const { createSession, hashPassword } = await import('../src/modules/auth/auth.service');
const { CategoryModel } = await import('../src/modules/categories/category.model');
const { ProductModel } = await import('../src/modules/products/product.model');
const { AddressModel } = await import('../src/modules/addresses/address.model');
const { StoreSettingsModel, getSettings } = await import('../src/modules/settings/settings.model');

export const app = createApp();
export const PASSWORD = 'grocery123';
const hash = await hashPassword(PASSWORD);
let n = 0;
export const nextPhone = () => `9${String(100000000 + ++n)}`;

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
export const as = (token?: string) => (method: Method, url: string, body?: object, headers: Record<string, string> = {}) => {
  let r = request(app)[method](`/api/v1${url}`).set(headers);
  if (token) r = r.set('Authorization', `Bearer ${token}`);
  return body ? r.send(body) : r;
};
export const guest = as();
export type Client = ReturnType<typeof as>;

export async function user(role: Role, extra: object = {}) {
  const u = await UserModel.create({ name: `Test ${role}`, phone: nextPhone(), role, passwordHash: hash, ...(role === 'ADMIN' && { email: `${randomUUID()}@test.local` }), ...extra });
  const s = await createSession(u.toObject());
  return { id: String(u._id), phone: u.phone, email: u.email, session: s, api: as(s.accessToken) };
}
export const category = (extra: object = {}) => CategoryModel.create({ name: 'Staples', slug: randomUUID(), imageKey: 'k', ...extra });
export const product = async (extra: Record<string, unknown> = {}) => ProductModel.create({ name: 'Aata', slug: randomUUID(), categoryId: (extra.categoryId as string) ?? (await category())._id, imageKey: `img-${randomUUID()}`, priceInPaise: 4000, unit: 'kg', unitValue: 1, ...extra });
export const addressInput = { fullName: 'Ravi', phone: '9876543210', houseNumber: '12', street: 'Main Road', locality: 'Gandhi Nagar', city: 'Indore', state: 'Madhya Pradesh', pincode: '452001' };
export const address = (userId: string) => AddressModel.create({ ...addressInput, userId, isDefault: true });
export async function settings(values: object) { await getSettings(); await StoreSettingsModel.updateOne({ _id: 'store' }, values); }

/** A customer with an address and 3 x Rs. 40 in the cart. */
export async function shopper() {
  const c = await user('CUSTOMER');
  const a = await address(c.id);
  const p = await product();
  await c.api('post', '/cart/items', { productId: p.id, quantity: 3 }).expect(200);
  return { ...c, addressId: a.id as string, product: p };
}
export const place = (c: { api: Client; addressId: string }, expectedTotalInPaise: number, key: string = randomUUID()) => c.api('post', '/orders', { addressId: c.addressId, expectedTotalInPaise }, { 'Idempotency-Key': key });

/** Drives an order along the normal path until the wanted status. */
export async function advance(orderId: string, admin: Client, rider: Client, until: string) {
  const steps: [string, () => request.Test][] = [
    ['ACCEPTED', () => admin('patch', `/admin/orders/${orderId}/accept`)], ['PREPARING', () => admin('patch', `/admin/orders/${orderId}/status`, { status: 'PREPARING' })],
    ['READY_FOR_DELIVERY', () => admin('patch', `/admin/orders/${orderId}/status`, { status: 'READY_FOR_DELIVERY' })], ['ASSIGNED', () => admin('post', `/admin/orders/${orderId}/assign`)],
    ['OUT_FOR_DELIVERY', () => rider('patch', `/delivery/orders/${orderId}/pickup`)],
  ];
  for (const [status, step] of steps) { const r = await step().expect(200); if (r.body.data.status !== status) throw new Error(`expected ${status}`); if (status === until) return; }
}
export async function upload(admin: Client, kind: string, bytes?: Buffer, contentType = 'image/png') {
  const image = bytes ?? await sharp({ create: { width: 1200, height: 900, channels: 3, background: '#15803D' } }).png().toBuffer();
  const { body: { data } } = await admin('post', '/admin/uploads/presigned-url', { kind, contentType, sizeInBytes: image.length }).expect(201);
  const url = new URL(data.uploadUrl);
  await request(app).put(url.pathname + url.search).set(data.headers).send(image).expect(200);
  return { uploadId: data.uploadId as string, confirm: () => admin('post', '/admin/uploads/confirm', { uploadId: data.uploadId }) };
}
