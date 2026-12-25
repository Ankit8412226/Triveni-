import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { category, guest, place, product, shopper, upload, user, type Client } from './helpers';

const { storage } = await import('../src/services/storage');
const { UploadModel } = await import('../src/modules/uploads/upload.model');
const { cleanupUploads } = await import('../src/modules/uploads/upload.service');
let admin: Client;
beforeAll(async () => { admin = (await user('ADMIN')).api; });
const image = async (kind: string) => (await (await upload(admin, kind)).confirm().expect(200)).body.data.key as string;

describe('uploads', () => {
  it('stores a resized WebP under the record that uses it', async () => {
    const key = await image('products');
    const meta = await sharp(await storage.read(key)).metadata();
    expect(meta).toMatchObject({ format: 'webp', width: 800 });
    const c = await category();
    const p = (await admin('post', '/admin/products', { name: 'Chawal', categoryId: c.id, imageKey: key, priceInPaise: 6000, unit: 'kg', unitValue: 1 }).expect(201)).body.data;
    expect(key).toContain(`products/${p.id}/`);
  });
  it('rejects a fake image, wrong types, oversized files and unknown keys', async () => {
    const fake = await upload(admin, 'products', Buffer.from('<script>alert(1)</script>'));
    expect((await fake.confirm().expect(422)).body.code).toBe('INVALID_IMAGE');
    await admin('post', '/admin/uploads/presigned-url', { kind: 'products', contentType: 'image/svg+xml', sizeInBytes: 10 }).expect(400);
    await admin('post', '/admin/uploads/presigned-url', { kind: 'products', contentType: 'image/png', sizeInBytes: 6_000_000 }).expect(400);
    const c = await category();
    await admin('post', '/admin/products', { name: 'X', categoryId: c.id, imageKey: '../../etc/passwd', priceInPaise: 1, unit: 'kg', unitValue: 1 }).expect(422);
  });
  it('deletes a replaced image only when no past order shows it', async () => {
    const c = await category();
    const [first, second] = [await image('products'), await image('products')];
    const p = (await admin('post', '/admin/products', { name: 'Poha', categoryId: c.id, imageKey: first, priceInPaise: 5000, unit: 'kg', unitValue: 1 }).expect(201)).body.data;
    await admin('patch', `/admin/products/${p.id}`, { imageKey: second }).expect(200);
    expect(await storage.size(first)).toBeNull();
    const s = await shopper();
    await s.api('put', '/cart', { items: [{ productId: p.id, quantity: 1 }] }).expect(200);
    await place(s, 5000).expect(201);
    await admin('patch', `/admin/products/${p.id}`, { imageKey: await image('products') }).expect(200);
    expect(await storage.size(second)).toBeGreaterThan(0);
  });
  it('clears abandoned uploads but not images in use', async () => {
    const orphan = await image('banners');
    const used = await image('categories');
    await admin('post', '/admin/categories', { name: 'Used', imageKey: used }).expect(201);
    await cleanupUploads();
    expect(await UploadModel.exists({ key: orphan })).toBeTruthy();
    await cleanupUploads(new Date(Date.now() + 2 * 86_400_000));
    expect(await storage.size(orphan)).toBeNull();
    expect(await storage.size(used)).toBeGreaterThan(0);
  });
});

describe('products', () => {
  it('ignores fields it does not know, such as stock or brand', async () => {
    const c = await category();
    const p = (await admin('post', '/admin/products', { name: 'Namak', categoryId: c.id, imageKey: await image('products'), priceInPaise: 2000, unit: 'kg', unitValue: 1, stock: 5, brand: 'X', sku: 'Y', _id: 'z' }).expect(201)).body.data;
    for (const f of ['stock', 'brand', 'sku']) expect(p).not.toHaveProperty(f);
  });
  it('changes only the fields sent', async () => {
    const p = await product({ isFeatured: true, searchKeywords: ['atta'], displayOrder: 7 });
    const r = (await admin('patch', `/admin/products/${p.id}`, { priceInPaise: 4500 }).expect(200)).body.data;
    expect(r).toMatchObject({ priceInPaise: 4500, isFeatured: true, isActive: true, searchKeywords: ['atta'], displayOrder: 7 });
  });
  it('searches in English and Hindi, case-insensitively, treating symbols literally', async () => {
    await product({ name: 'Haldi Powder', searchKeywords: ['turmeric', 'हल्दी'] });
    for (const q of ['HALDI', 'Turm', 'हल्दी']) expect((await guest('get', `/products/search?q=${encodeURIComponent(q)}`).expect(200)).body.data).toHaveLength(1);
    expect((await guest('get', '/products/search?q=.*').expect(200)).body.data).toHaveLength(0);
  });
  it('hides inactive products, inactive categories and archived items', async () => {
    const c = await category();
    const [a, b] = [await product({ categoryId: c.id }), await product({ categoryId: c.id })];
    const list = async () => (await guest('get', `/categories/${c.id}/products`).expect(200)).body.pagination.total;
    expect(await list()).toBe(2);
    await admin('patch', '/admin/products/bulk-status', { ids: [a.id], isActive: false }).expect(200);
    expect(await list()).toBe(1);
    await admin('delete', `/admin/products/${b.id}`).expect(200);
    await guest('get', `/products/${b.id}`).expect(404);
    await admin('patch', '/admin/products/bulk-status', { ids: [a.id], isActive: true }).expect(200);
    await admin('patch', `/admin/categories/${c.id}/status`, { isActive: false }).expect(200);
    await guest('get', `/products/${a.id}`).expect(404);
  });
  it('sorts by price and pages', async () => {
    const c = await category();
    for (const priceInPaise of [300, 100, 200]) await product({ categoryId: c.id, priceInPaise });
    const r = (await guest('get', `/products?categoryId=${c.id}&sort=price_asc&limit=2`).expect(200)).body;
    expect(r.data.map((p: { priceInPaise: number }) => p.priceInPaise)).toEqual([100, 200]);
    expect(r.pagination).toEqual({ page: 1, limit: 2, total: 3, totalPages: 2 });
  });
});

describe('categories and banners', () => {
  it('will not archive a category in use, but can move its products first', async () => {
    const [a, b] = [await category(), await category()];
    const p = await product({ categoryId: a.id });
    expect((await admin('delete', `/admin/categories/${a.id}`).expect(409)).body.code).toBe('CATEGORY_NOT_EMPTY');
    await admin('delete', `/admin/categories/${a.id}?moveTo=${b.id}`).expect(200);
    expect((await guest('get', `/products/${p.id}`).expect(200)).body.data.categoryId).toBe(b.id);
  });
  it('shows banners only while active and in date', async () => {
    const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
    const make = async (title: string, extra: object) => admin('post', '/admin/banners', { title, imageKey: await image('banners'), ...extra });
    await make('now', { startDate: day(-1), endDate: day(1) }).then((r) => expect(r.status).toBe(201));
    await make('later', { startDate: day(1) }); await make('over', { endDate: day(-1) }); await make('off', { isActive: false });
    expect((await guest('get', '/banners').expect(200)).body.data.map((b: { title: string }) => b.title)).toEqual(['now']);
    expect((await make('bad', { startDate: day(2), endDate: day(1) })).status).toBe(422);
    expect((await make('bad', { linkType: 'PRODUCT', linkId: 'a'.repeat(24) })).status).toBe(422);
  });
});
