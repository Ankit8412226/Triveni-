/**
 * Drives the web build of the delivery app in real Chrome against the real API and a temporary database.
 * Push, the phone dialler and the system keychain need a real phone and are not covered here.
 * Usage: npm run test:e2e -w @apna-mart/delivery-app [-- folder-for-screenshots]
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { chromium, type Page } from 'playwright-core';

const ROOT = path.resolve(import.meta.dirname, '../../..'), DIST = path.resolve(import.meta.dirname, '../.expo/e2e-web');
const API = 'http://localhost:8103', APP = 'http://localhost:4103';
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const media = mkdtempSync(path.join(os.tmpdir(), 'apna-rider-'));
const FIRST = 'Temporary123', TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.wav': 'audio/wav' };
const site = http.createServer((q, r) => {
  const f = path.join(DIST, decodeURIComponent(new URL(q.url!, APP).pathname)), real = f.startsWith(DIST) && existsSync(f) && statSync(f).isFile() ? f : path.join(DIST, 'index.html');
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(real)] ?? 'application/octet-stream' }).end(readFileSync(real));
}).listen(4103);

let cookies = '';
async function call<T>(method: string, url: string, body?: object, token?: string, headers: Record<string, string> = {}): Promise<T> {
  const auth: Record<string, string> = token === 'admin' ? { Cookie: cookies, 'X-Apna-Client': 'admin-web' } : token ? { Authorization: `Bearer ${token}` } : { 'X-Apna-Client': 'admin-web' };
  const r = await fetch(`${API}/api/v1${url}`, { method, headers: { 'Content-Type': 'application/json', ...auth, ...headers }, body: body && JSON.stringify(body) });
  const set = r.headers.getSetCookie(); if (set.length) cookies = set.map((c) => c.split(';')[0]).join('; ');
  const json = await r.json() as { data: T; message: string };
  assert.ok(r.ok, `${method} ${url}: ${json.message}`);
  return json.data;
}
async function upload(kind: string, file: string) {
  const bytes = readFileSync(path.join(ROOT, 'assets', file));
  const u = await call<{ uploadId: string; uploadUrl: string; headers: Record<string, string> }>('POST', '/admin/uploads/presigned-url', { kind, contentType: 'image/webp', sizeInBytes: bytes.length }, 'admin');
  assert.ok((await fetch(u.uploadUrl, { method: 'PUT', headers: u.headers, body: bytes })).ok);
  return (await call<{ key: string }>('POST', '/admin/uploads/confirm', { uploadId: u.uploadId }, 'admin')).key;
}
const step = async (name: string, fn: () => Promise<void>) => { const t = Date.now(); await fn(); console.info(`  ok  ${name} (${Date.now() - t} ms)`); };

const rs = await MongoMemoryReplSet.create({ binary: { version: '7.0.24' }, replSet: { count: 1, storageEngine: 'wiredTiger' } });
const env = { ...process.env, NODE_ENV: 'development', LOG_LEVEL: 'fatal', PORT: '8103', MONGODB_URI: rs.getUri(), MONGODB_DB_NAME: 'e2e', JWT_ACCESS_SECRET: 'x'.repeat(40), JWT_REFRESH_SECRET: 'y'.repeat(40), STORAGE_DRIVER: 'local', LOCAL_STORAGE_DIR: media, PUBLIC_API_URL: API, CORS_ALLOWED_ORIGINS: APP, RUN_WORKER_IN_PROCESS: 'true', INITIAL_ADMIN_EMAIL: 'owner@test.local', INITIAL_ADMIN_PASSWORD: FIRST, INITIAL_ADMIN_PHONE: '9000000001' };
const node = (file: string) => spawn(process.execPath, [file], { cwd: path.join(ROOT, 'apps/backend'), env, stdio: ['ignore', 'ignore', 'inherit'] });
let failed = false, page: Page | undefined, server: ReturnType<typeof node> | undefined;
setTimeout(() => { console.error('Stopped: took longer than 3 minutes'); server?.kill(); void rs.stop().finally(() => process.exit(1)); }, 180_000).unref();
try {
  assert.equal(await new Promise((r) => node('dist/setup.js').on('exit', r)), 0);
  server = node('dist/server.js');
  for (let i = 0; !(await fetch(`${API}/health`).then((r) => r.ok, () => false)); i++) { assert.ok(i < 120, 'The API did not start'); await new Promise((r) => setTimeout(r, 250)); }

  await call('POST', '/auth/admin/login', { email: 'owner@test.local', password: FIRST });
  await call('POST', '/auth/change-password', { currentPassword: FIRST, newPassword: 'OwnerPass456' }, 'admin');
  await call('PATCH', '/admin/settings', { deliveryChargeInPaise: 2000, contactNumber: '9876543210' }, 'admin');
  await call('POST', '/admin/delivery-person', { name: 'Mohan Lal', phone: '9000000002', password: 'riderpass1' }, 'admin');
  const category = await call<{ id: string }>('POST', '/admin/categories', { name: 'Vegetables', imageKey: await upload('categories', 'categories/vegetables.webp') }, 'admin');
  const products = [];
  for (const [name, price] of [['Potato', 3000], ['Aata', 5500]] as const) products.push(await call<{ id: string }>('POST', '/admin/products', { name, categoryId: category.id, imageKey: await upload('products', 'categories/vegetables.webp'), priceInPaise: price, unit: 'kg', unitValue: 1 }, 'admin'));
  const customer = (await call<{ accessToken: string }>('POST', '/auth/register', { name: 'Ravi Kumar', phone: '9000000003', password: 'customer1' })).accessToken;
  const address = await call<{ id: string }>('POST', '/addresses', { fullName: 'Ravi Kumar', phone: '9000000003', houseNumber: '12', street: 'गांधी मार्ग', locality: 'Gandhi Nagar', landmark: 'Shiv Mandir', city: 'Indore', state: 'Madhya Pradesh', pincode: '452001' }, customer);
  let n = 0;
  type Placed = { id: string; orderNumber: string; totalAmountInPaise: number; status: string; failureReason?: string };
  const newDelivery = async () => {
    for (const x of products) await call('POST', '/cart/items', { productId: x.id, quantity: 2 }, customer);
    const { totalAmountInPaise } = await call<Placed>('POST', '/checkout/preview', { addressId: address.id }, customer);
    const o = await call<Placed>('POST', '/orders', { addressId: address.id, expectedTotalInPaise: totalAmountInPaise, customerInstructions: 'Please call before coming' }, customer, { 'Idempotency-Key': `rider-e2e-key-${String(++n).padStart(6, '0')}` });
    await call('PATCH', `/admin/orders/${o.id}/accept`, {}, 'admin');
    for (const status of ['PREPARING', 'READY_FOR_DELIVERY']) await call('PATCH', `/admin/orders/${o.id}/status`, { status }, 'admin');
    await call('POST', `/admin/orders/${o.id}/assign`, {}, 'admin');
    return o;
  };
  const seenByAdmin = (id: string) => call<Placed>('GET', `/admin/orders/${id}`, undefined, 'admin');

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-IN', deviceScaleFactor: 2 });
  const p = page = await context.newPage(); p.setDefaultTimeout(10_000);
  // The real sound element, so this also proves the file loads and decodes.
  await p.addInitScript(() => { const w = window as unknown as { ringer?: HTMLMediaElement }, play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { w.ringer = this; return play.call(this); }; });
  const ringing = () => p.evaluate(() => { const r = (window as unknown as { ringer?: HTMLMediaElement }).ringer; return !!r && !r.paused && r.currentTime > 0; });
  const problems: string[] = [];
  p.on('pageerror', (e) => problems.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d|ERR_INTERNET_DISCONNECTED/.test(m.text())) problems.push(m.text()); });
  const shot = async (name: string) => { if (shots) { await p.waitForTimeout(450); await p.screenshot({ path: path.join(shots, `${name}.png`) }); } };
  const button = (name: string | RegExp) => p.getByRole('button', { name, exact: true }).filter({ visible: true });
  const text = (t: string | RegExp) => p.getByText(t).filter({ visible: true }).first();
  const tab = (name: RegExp) => p.getByRole('tab', { name }).filter({ visible: true }).last();

  await step('refuses wrong details and customer accounts', async () => {
    await p.goto(APP); await button('Log in').click(); await text('Enter your number and password').waitFor();
    await p.getByLabel('Mobile number').fill('9000000003'); await p.getByLabel('Password', { exact: true }).fill('customer1'); await button('Log in').click(); await text(/not correct/).waitFor();
    await button('Show password').click(); assert.notEqual(await p.getByLabel('Password', { exact: true }).getAttribute('type'), 'password'); await shot('01-login');
  });
  await step('logs in and stays logged in', async () => {
    await p.getByLabel('Mobile number').fill('9000000002'); await p.getByLabel('Password', { exact: true }).fill('riderpass1'); await button('Log in').click();
    await text('No deliveries right now').waitFor(); await p.reload(); await text('Mohan Lal').waitFor(); await shot('02-home-empty');
  });
  let a!: Placed, b!: Placed;
  await step('shows a new delivery without a refresh', async () => {
    await text('Mohan Lal').click(); // browsers stay silent until the page has been touched once
    a = await newDelivery(); await p.getByText('A new order is waiting for pickup.').waitFor({ timeout: 20_000 }); await shot('03-new-order'); for (let i = 0; !(await ringing()); i++) { assert.ok(i < 50, 'The ringtone should be playing'); await p.waitForTimeout(100); } await button('OK').click(); assert.equal(await ringing(), false);
    await button('To pick up: 1').waitFor(); await button(/^Alerts, \d/).waitFor({ timeout: 20_000 }); await shot('04-home');
  });
  await step('picks up after confirming, with all order details shown', async () => {
    await call('PATCH', `/admin/orders/${a.id}/delivery-note`, { deliveryNote: 'Ring the bell twice' }, 'admin');
    await button(`Open order ${a.orderNumber}`).click();
    for (const t of ['Potato', 'Near: Shiv Mandir', 'Please call before coming', 'Ring the bell twice', '₹190', 'Call 9000000003']) await text(t).waitFor();
    await shot('05-order'); await button('I picked it up').click(); await shot('06-pickup'); assert.equal((await seenByAdmin(a.id)).status, 'ASSIGNED');
    await button('Yes, I am leaving').click(); await button('Delivered').waitFor(); assert.equal((await seenByAdmin(a.id)).status, 'OUT_FOR_DELIVERY');
  });
  await step('delivers only after the cash is confirmed', async () => {
    await button('Delivered').click(); assert.ok(await button('Mark delivered').isDisabled()); await p.getByRole('checkbox').click(); await shot('07-cash'); await button('Mark delivered').click();
    await text('Cash collected').waitFor(); assert.equal((await seenByAdmin(a.id)).status, 'DELIVERED'); await shot('08-delivered');
  });
  await step('reports a failed delivery with a reason, in Hindi, stored in English', async () => {
    b = await newDelivery(); await call('PATCH', `/delivery/orders/${b.id}/pickup`, {}, (await call<{ accessToken: string }>('POST', '/auth/delivery/login', { phone: '9000000002', password: 'riderpass1' })).accessToken);
    await p.goto(`${APP}/profile`); await text('Mohan Lal').waitFor(); await tab(/हिंदी/).click(); await text('पासवर्ड बदलें').waitFor(); await shot('09-profile-hindi');
    await p.goto(`${APP}/orders`); await button(`ऑर्डर खोलें ${b.orderNumber}`).waitFor(); await shot('10-orders-hindi'); await button(`ऑर्डर खोलें ${b.orderNumber}`).click();
    await button('नहीं पहुँचा सके').click(); assert.ok(await button('दुकान को बताएँ').isDisabled()); await p.getByRole('radio', { name: 'घर पर कोई नहीं था' }).click(); await shot('11-failed'); await button('दुकान को बताएँ').click();
    await text('Nobody at home').waitFor(); const o = await seenByAdmin(b.id); assert.deepEqual([o.status, o.failureReason], ['DELIVERY_FAILED', 'Nobody at home']);
  });
  await step('keeps history and the cash total', async () => {
    await p.goto(`${APP}/profile`); await tab(/English/).click();
    await p.goto(`${APP}/history`); await button(`Open order ${a.orderNumber}`).waitFor(); await text('from 1 order').waitFor(); await shot('12-history');
    await tab(/^Failed$/).click(); await button(`Open order ${b.orderNumber}`).waitFor(); await button('Previous day').click(); await text('Nothing on these dates').waitFor(); await tab(/7 days/).click(); await text('Cash by day').waitFor(); await shot('13-history-week');
  });
  await step('lists alerts and marks them read', async () => {
    await p.goto(`${APP}/alerts`); await text('Delivery instructions updated').waitFor(); await shot('14-alerts'); await p.goto(APP); await button('Alerts').waitFor();
  });
  await step('still shows open orders without internet', async () => {
    const c = await newDelivery(); await p.goto(`${APP}/orders`); await button(`Open order ${c.orderNumber}`).waitFor(); await p.waitForTimeout(1500);
    await p.route(`${API}/**`, (r) => r.abort('internetdisconnected')); await p.reload(); await button(`Open order ${c.orderNumber}`).waitFor(); await button(`Open order ${c.orderNumber}`).click();
    await button('I picked it up').click(); await button('Yes, I am leaving').click(); await text(/Check your internet connection/).waitFor(); await shot('15-offline'); await p.unroute(`${API}/**`); await button('Yes, I am leaving').click(); await button('Delivered').waitFor();
  });
  await step('changes the password and logs out, leaving no customer data behind', async () => {
    await p.goto(`${APP}/profile`); await button('Change password').click(); await p.getByLabel('Current password').fill('riderpass1'); await p.getByLabel('New password').fill('riderpass2'); await button('Save').click(); await text('Password changed').waitFor();
    await button('Log out').click(); await button('Log out').last().click(); await text('Delivery login').waitFor(); await p.waitForTimeout(1500);
    assert.doesNotMatch(await p.evaluate(() => JSON.stringify({ ...localStorage })), /Ravi|Gandhi|accessToken/);
  });
  assert.deepEqual(problems, [], 'browser errors');
  await browser.close();
  console.info('Delivery app end-to-end: passed');
} catch (e) {
  failed = true;
  console.error(e);
  if (page && shots) await page.screenshot({ path: path.join(shots, 'failure.png') }).catch(() => {});
} finally {
  server?.kill(); site.close();
  await rs.stop();
  rmSync(media, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
