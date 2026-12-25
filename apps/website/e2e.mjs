/** Drives the website in Chrome against the real API and a temporary database. Usage: node e2e.mjs [screenshot-folder] */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MongoClient } from 'mongodb';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { chromium } from 'playwright-core';

const here = import.meta.dirname, backend = path.join(here, '../backend'), assets = path.join(here, '../../assets');
const API = 'http://localhost:8102', WEB = 'http://localhost:4102', shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
// Built outside dist/ so a running preview is never touched.
const media = mkdtempSync(path.join(os.tmpdir(), 'apna-web-')), site = mkdtempSync(path.join(os.tmpdir(), 'apna-site-')), procs = [];
const run = (cwd, args, env) => new Promise((ok, no) => spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'inherit'] }).on('exit', (c) => (c ? no(new Error(`${args[0]} failed`)) : ok())));
const start = (cwd, args, env) => { const p = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'inherit'] }); procs.push(p); return p; };
const ready = async (u) => { for (let i = 0; i < 80; i++) { if (await fetch(u).then((r) => r.ok, () => false)) return; await new Promise((r) => setTimeout(r, 250)); } throw new Error(`${u} did not start`); };
const step = async (n, f) => { const t = Date.now(); await f(); console.info(`  ok  ${n} (${Date.now() - t} ms)`); };

const rs = await MongoMemoryReplSet.create({ binary: { version: '7.0.24' }, replSet: { count: 1, storageEngine: 'wiredTiger' } });
const client = new MongoClient(rs.getUri());
let code = 0, page;
setTimeout(() => { console.error('Stopped: took longer than 90 seconds'); procs.forEach((p) => p.kill()); void rs.stop().finally(() => process.exit(1)); }, 90_000).unref();
try {
  const env = { NODE_ENV: 'development', LOG_LEVEL: 'fatal', PORT: '8102', MONGODB_URI: rs.getUri(), MONGODB_DB_NAME: 'web', JWT_ACCESS_SECRET: 'x'.repeat(40), JWT_REFRESH_SECRET: 'y'.repeat(40), STORAGE_DRIVER: 'local', LOCAL_STORAGE_DIR: media, PUBLIC_API_URL: API, WEBSITE_URL: WEB, CORS_ALLOWED_ORIGINS: '', INITIAL_ADMIN_EMAIL: 'a@test.local', INITIAL_ADMIN_PASSWORD: 'Temporary123', INITIAL_ADMIN_PHONE: '9000000001' };
  await Promise.all([run(backend, ['dist/setup.js'], env), run(here, ['build.mjs'], { SITE_API_URL: API, SITE_DIST: site })]);
  for (const d of ['products', 'categories', 'banners']) cpSync(path.join(assets, d), path.join(media, d), { recursive: true });
  await client.connect();
  const db = client.db('web'), now = { createdAt: new Date(), updatedAt: new Date() };
  const cats = await db.collection('categories').insertMany([['Vegetables', 'vegetables'], ['Atta, Rice and Dal', 'atta-rice-dal'], ['Fruits', 'fruits']].map(([name, slug], i) => ({ name, slug, imageKey: `categories/${slug}.webp`, displayOrder: i, isActive: true, ...now })));
  const product = (c, name, img, price, words = [], more = {}) => ({ name, slug: name.toLowerCase().replace(/\W+/g, '-'), categoryId: cats.insertedIds[c], imageKey: `products/${img}.webp`, searchKeywords: words, priceInPaise: price, unit: 'kg', unitValue: 1, isActive: true, isFeatured: false, isPopular: true, displayOrder: 1, ...now, ...more });
  const veg = ['beetroot', 'brinjal', 'broccoli', 'cabbage', 'capsicum', 'carrot', 'cauliflower', 'coriander', 'cucumber', 'garlic', 'ginger', 'green-chilli', 'lady-finger', 'onion', 'potato', 'radish', 'spinach'];
  await db.collection('products').insertMany([product(0, 'Tomato', 'vegetables/tomato', 3000, ['टमाटर', 'tamatar'], { displayOrder: 0, description: '<img src=x onerror=alert(1)> Fresh every morning' }), ...veg.map((v, i) => product(0, v[0].toUpperCase() + v.slice(1).replace('-', ' '), `vegetables/${v}`, 2000 + i * 500, [], { isPopular: i < 3 })), product(1, 'Aata', 'atta-rice-dal/aata', 4250, ['आटा', 'atta']), ...['apple', 'banana', 'black-grapes', 'grapes', 'guava', 'lemon', 'mango'].map((v, i) => product(2, v[0].toUpperCase() + v.slice(1).replace('-', ' '), `fruits/${v}`, 5000 + i * 1000, [], { isPopular: false })), product(2, 'Hidden fruit', 'fruits/papaya', 100, [], { isActive: false })]);
  await db.collection('banners').insertMany([{ title: 'Fresh fruits and vegetables', subtitle: 'New stock every morning', buttonText: 'Shop now', imageKey: 'banners/4-fruits-and-vegetables.webp', linkType: 'CATEGORY', linkId: cats.insertedIds[2], displayOrder: 0, isActive: true, ...now }, { title: 'Ghar Ka Har Saman', imageKey: 'banners/2-ghar-ka-har-saman.webp', linkType: 'NONE', displayOrder: 1, isActive: true, ...now }]);
  await db.collection('storesettings').updateOne({ _id: 'store' }, { $set: { deliveryChargeInPaise: 2000, minimumOrderInPaise: 10000, freeDeliveryThresholdInPaise: 50000, openingTime: '00:00', closingTime: '00:00', acceptingOrders: true } }, { upsert: true });
  const api = start(backend, ['dist/server.js'], env); start(here, ['serve.mjs'], { PORT: '4102', SITE_DIST: site });
  await Promise.all([ready(`${API}/health`), ready(WEB)]);

  const browser = await chromium.launch({ channel: 'chrome' });
  const context = await browser.newContext({ viewport: { width: 1366, height: 850 }, permissions: ['clipboard-read', 'clipboard-write'] });
  page = await context.newPage(); page.setDefaultTimeout(8000);
  const p = page, problems = []; let watch = true;
  p.on('pageerror', (e) => problems.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && watch) problems.push(m.text()); }); p.on('dialog', (d) => void d.accept());
  const shot = async (n) => { if (!shots) return; await p.evaluate(async () => { for (const i of document.images) { i.loading = 'eager'; await i.decode().catch(() => {}); } }); await p.waitForTimeout(300); await p.screenshot({ path: path.join(shots, `${n}.png`), fullPage: true }); };
  const products = () => p.locator('#grid .product:not(.wait)');
  const count = (n) => p.waitForFunction((x) => document.querySelectorAll('#grid .product:not(.wait)').length === x, n);

  await step('home shows live banners, categories and popular items', async () => {
    await p.goto(WEB); await p.locator('.track li').nth(1).waitFor(); assert.equal(await p.locator('#categories li').count(), 3); assert.equal(await p.locator('#popular .product').count(), 5); await p.locator('#today').getByText('₹20, free from ₹500').waitFor(); await p.waitForTimeout(2000); await shot('home');
    await p.getByRole('link', { name: /Fresh fruits and vegetables/ }).click(); await p.waitForURL('**/shop/?category=fruits'); await count(7);
  });
  await step('home list, ready lists, order example and search work', async () => {
    await p.goto(WEB); await p.locator('.shelf').getByRole('button', { name: 'Aata', exact: true }).click(); await p.locator('#parchi').getByText('आटा (Aata)').waitFor(); assert.equal(await p.locator('#parchi li').count(), 1);
    await p.getByRole('button', { name: 'Add these 4' }).first().click(); await p.getByText('4 items written on your list').waitFor(); await p.getByRole('button', { name: 'On your list' }).waitFor(); await p.getByText('Open my list').waitFor(); await shot('home-used');
    await p.getByRole('button', { name: /It leaves the store/ }).click(); await p.locator('.state').getByText('Out for delivery').waitFor(); assert.ok(await p.locator('.state').getByText('Order placed').isHidden());
    await p.evaluate(() => localStorage.clear()); await p.goto(WEB); await p.getByLabel('What do you need today?').fill('टमाटर'); await p.getByLabel('What do you need today?').press('Enter'); await count(1); await p.getByText('Tomato').waitFor();
  });
  await step('shop filters, searches in Hindi, sorts and loads more', async () => {
    await p.goto(`${WEB}/shop/?category=fruits`); await count(7); await p.getByRole('button', { name: 'All', exact: true }).click(); await count(24); await p.getByRole('button', { name: 'Show more' }).click(); await count(26); assert.equal(await p.getByText('Hidden fruit').count(), 0);
    await p.goBack(); await count(7); await p.goForward(); await count(24); await shot('shop');
    await p.getByLabel('Search products').fill('आटा'); await count(1); await p.getByText('₹42.50').waitFor(); await p.reload(); await count(1); assert.equal(await p.getByLabel('Search products').inputValue(), 'आटा');
    await p.getByLabel('Search products').fill('zzz'); await p.getByText('Nothing found').waitFor(); await p.getByLabel('Search products').fill(''); await count(24);
    await p.getByLabel('Sort').selectOption('price_desc'); await p.waitForFunction(() => document.querySelector('#grid .name')?.textContent === 'Mango');
  });
  await step('product details open safely and add to the list', async () => {
    await p.goto(`${WEB}/shop/?q=tamatar`); await count(1); await p.getByRole('button', { name: 'Tomato', exact: true }).click(); const d = p.getByRole('dialog'); await d.getByText('<img src=x', { exact: false }).waitFor(); await shot('product');
    await d.getByRole('button', { name: 'Add Tomato to my list' }).click(); await d.getByRole('button', { name: 'One more Tomato' }).click(); await d.getByRole('button', { name: 'Close' }).click(); assert.equal(await products().locator('output').innerText(), '2');
  });
  await step('my list keeps, totals and shares items', async () => {
    await p.getByRole('link', { name: /^My list/ }).first().click(); await p.waitForURL('**/my-list/'); await p.getByLabel('Item').fill('साबुन'); await p.getByLabel('Item').press('Enter'); await p.getByText('About ₹60 for the items with a price').waitFor(); await p.reload(); await p.getByText('साबुन').waitFor(); await shot('list');
    await p.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined }); }); await p.getByRole('button', { name: 'Share list' }).click(); await p.getByText('List copied').waitFor(); assert.match(await p.evaluate(() => navigator.clipboard.readText()), /1\. Tomato \(1 kg\) x 2\n2\. साबुन x 1/);
    await p.getByRole('button', { name: 'Clear' }).click(); await p.getByText('Your list is empty').waitFor();
  });
  await step('delivery cost follows the store settings', async () => {
    await p.goto(`${WEB}/how-to-order/`); const r = p.getByLabel('Value of items'), out = p.locator('#bill-out'); await r.fill('300'); await out.getByText('₹320').waitFor(); await r.fill('50'); await p.getByText('The smallest order is ₹100').waitFor(); await r.fill('500'); await out.getByText('Free').waitFor(); await r.fill('300'); await shot('how');
  });
  await step('every page fits every screen', async () => {
    for (const [w, h] of [[1366, 850], [800, 1000], [375, 780], [320, 640]]) {
      await p.setViewportSize({ width: w, height: h });
      for (const u of ['', 'shop/', 'my-list/', 'how-to-order/', 'about/', 'help/', 'contact/', 'privacy/', 'terms/', 'cancellation/', 'delete-account/']) {
        await p.goto(`${WEB}/${u}`); if (!u || u === 'shop/') await p.locator('.product:not(.wait)').first().waitFor();
        const extra = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(extra <= 0, `/${u} is ${extra}px too wide at ${w}`);
        if (w === 1366 && ['about/', 'help/'].includes(u)) await shot(u.replace('/', '')); if (w === 375 && ['', 'shop/', 'my-list/'].includes(u)) await shot(`phone-${u.replace('/', '') || 'home'}`);
      }
    }
    await p.setViewportSize({ width: 375, height: 780 }); await p.locator('.menu summary').click(); await p.locator('.menu').getByRole('link', { name: 'Help' }).click(); await p.waitForURL('**/help/');
  });
  assert.deepEqual(problems, [], 'browser errors'); watch = false;
  await step('still works when the store system is off', async () => {
    api.kill(); await new Promise((r) => api.on('exit', r)); await p.goto(`${WEB}/shop/`); await p.getByText('These are the things we sell').waitFor(); assert.ok(await p.locator('#shop-app').isHidden());
    await p.goto(WEB); assert.equal(await p.locator('#categories li').count(), 12); assert.ok(await p.locator('.news').isHidden()); assert.ok(await p.locator('#today').isHidden()); await shot('home-off'); assert.ok(await p.locator('#hours').isHidden());
  });
  await browser.close(); console.info('Website end-to-end: passed');
} catch (e) { code = 1; console.error(e); if (page && shots) await page.screenshot({ path: path.join(shots, 'failure.png') }).catch(() => {}); }
finally { procs.forEach((p) => p.kill()); await client.close(); await rs.stop(); rmSync(media, { recursive: true, force: true }); rmSync(site, { recursive: true, force: true }); }
process.exit(code);
