/**
 * Drives the built admin panel in real Chrome against the real API and a temporary database.
 * Usage: npm run test:e2e [-- folder-for-screenshots]
 */
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { chromium, type Page } from 'playwright-core';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const API = 'http://localhost:8101', WEB = 'http://localhost:3101';
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const media = mkdtempSync(path.join(os.tmpdir(), 'apna-e2e-'));
const procs: ChildProcess[] = [];
const FIRST = 'Temporary123', SECOND = 'OwnerPass456';

const start = (cwd: string, args: string[], env: Record<string, string>) => { const p = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'inherit'] }); procs.push(p); };
async function ready(url: string) { for (let i = 0; i < 120; i++) { if (await fetch(url).then((r) => r.ok, () => false)) return; await new Promise((r) => setTimeout(r, 250)); } throw new Error(`${url} did not start`); }
async function call<T>(method: string, url: string, body?: object, token?: string, headers: Record<string, string> = {}): Promise<T> {
  const r = await fetch(`${API}/api/v1${url}`, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }), ...headers }, body: body && JSON.stringify(body) });
  const json = await r.json() as { data: T; message: string };
  assert.ok(r.ok, `${method} ${url}: ${json.message}`);
  return json.data;
}
const step = async (name: string, fn: () => Promise<void>) => { const t = Date.now(); await fn(); console.info(`  ok  ${name} (${Date.now() - t} ms)`); };

const rs = await MongoMemoryReplSet.create({ binary: { version: '7.0.24' }, replSet: { count: 1, storageEngine: 'wiredTiger' } });
const env = { NODE_ENV: 'development', LOG_LEVEL: 'fatal', PORT: '8101', MONGODB_URI: rs.getUri(), MONGODB_DB_NAME: 'e2e', JWT_ACCESS_SECRET: 'x'.repeat(40), JWT_REFRESH_SECRET: 'y'.repeat(40), STORAGE_DRIVER: 'local', LOCAL_STORAGE_DIR: media, PUBLIC_API_URL: API, ADMIN_WEB_URL: WEB, CORS_ALLOWED_ORIGINS: '', RUN_WORKER_IN_PROCESS: 'true', INITIAL_ADMIN_EMAIL: 'owner@test.local', INITIAL_ADMIN_PASSWORD: FIRST, INITIAL_ADMIN_PHONE: '9000000001' };
let failed = false;
setTimeout(() => { console.error('Stopped: took longer than 3 minutes'); procs.forEach((x) => x.kill()); void rs.stop().finally(() => process.exit(1)); }, 180_000).unref();
let page: Page | undefined;
try {
  const backend = path.join(ROOT, 'apps/backend'), web = path.join(ROOT, 'apps/admin-web');
  // Not spawnSync: blocking here would stop us draining MongoDB's output, and it would hang.
  assert.equal(await new Promise((r) => spawn(process.execPath, ['dist/setup.js'], { cwd: backend, env: { ...process.env, ...env }, stdio: ['ignore', 'ignore', 'inherit'] }).on('exit', r)), 0);
  start(backend, ['dist/server.js'], env);
  start(web, [path.join(ROOT, 'node_modules/next/dist/bin/next'), 'start', '-p', '3101'], { NEXT_PUBLIC_API_URL: API, NODE_ENV: 'production' });
  await Promise.all([ready(`${API}/health`), ready(`${WEB}/login`)]);

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, locale: 'en-IN', acceptDownloads: true });
  page = await context.newPage();
  const p = page;
  p.setDefaultTimeout(10_000);
  const problems: string[] = [];
  p.on('pageerror', (e) => problems.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) problems.push(m.text()); });
  const shot = async (n: string) => { if (shots) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(shots, `${n}.png`), fullPage: true }); } };
  const button = (name: string | RegExp, exact = true) => p.getByRole('button', { name, exact });
  const dialog = p.getByRole('dialog');
  const toast = (t: string | RegExp) => p.getByText(t).first().waitFor();
  const image = (f: string) => path.join(ROOT, 'assets', f);
  const uploadIn = async (f: string) => { await dialog.locator('input[type=file]').setInputFiles(image(f)); await dialog.getByAltText('Current picture').waitFor(); };

  await step('sends visitors to login and refuses a wrong password', async () => {
    await p.goto(`${WEB}/orders`); await p.waitForURL('**/login');
    await p.getByLabel('Email').fill('owner@test.local'); await p.getByLabel('Password', { exact: true }).fill('wrong'); await button('Show password').click(); assert.equal(await p.getByLabel('Password', { exact: true }).getAttribute('type'), 'text'); await shot('01-password-shown'); await button('Hide password').click(); assert.equal(await p.getByLabel('Password', { exact: true }).getAttribute('type'), 'password'); await button('Log in').click();
    await toast('Those login details are not correct'); await shot('01-login');
  });
  await step('forces a new password at first login', async () => {
    await p.getByLabel('Password', { exact: true }).fill(FIRST); await button('Log in').click(); await p.waitForURL('**/change-password');
    await p.getByLabel('Current password').fill(FIRST); await p.getByLabel('New password', { exact: true }).fill(SECOND); await p.getByLabel('Repeat new password').fill(SECOND);
    await button('Save password').click(); await p.getByRole('heading', { name: 'Dashboard' }).waitFor(); await shot('02-dashboard-empty');
    assert.equal(await p.evaluate(() => document.cookie), '');
  });
  await step('adds categories', async () => {
    await p.goto(`${WEB}/categories`);
    for (const [name, file] of [['Atta, Rice and Dal', 'atta-rice-dal'], ['Vegetables', 'vegetables']]) {
      await button('Add category').first().click(); await button('Add category').last().click();
      await dialog.getByText('Name is required').waitFor(); await dialog.getByText('Add a picture').waitFor();
      await uploadIn(`categories/${file}.webp`); await dialog.getByLabel('Name').fill(name!); await dialog.getByRole('button', { name: 'Add category' }).click();
      await p.getByRole('heading', { name: name! }).waitFor();
    }
    await shot('03-categories');
  });
  await step('adds, edits and finds products', async () => {
    await p.goto(`${WEB}/products`);
    for (const [name, cat, price, file, words] of [['Aata', 'Atta, Rice and Dal', '40', 'atta-rice-dal/aata', 'atta, आटा'], ['Arhar Dal', 'Atta, Rice and Dal', '145.50', 'atta-rice-dal/arhar-dal', 'toor'], ['Tomato', 'Vegetables', '30', 'vegetables/tomato', 'tamatar']]) {
      await button('Add product').first().click(); await uploadIn(`products/${file}.webp`);
      await dialog.getByLabel('Product name').fill(name!); await dialog.getByLabel('Category').selectOption({ label: cat! }); await dialog.getByLabel('Price (₹)').fill(price!); await dialog.getByLabel('Other names for search').fill(words!); await dialog.getByLabel('Description (optional)').fill('Fresh');
      if (name === 'Tomato') await shot('04-product-form');
      await dialog.getByRole('button', { name: 'Add product' }).click(); await p.getByRole('row', { name: new RegExp(name!) }).waitFor();
    }
    await p.getByText('₹145.50').first().waitFor();
    await p.getByRole('row', { name: /Aata/ }).getByRole('button', { name: 'Edit' }).click();
    await dialog.getByLabel('Price (₹)').fill('42'); await dialog.getByLabel('Description (optional)').fill(''); await dialog.getByRole('button', { name: 'Save changes' }).click(); await p.getByRole('row', { name: /Aata.*₹42/ }).waitFor();
    const aata = (await call<{ name: string; description?: string; priceInPaise: number }[]>('GET', '/products?limit=50')).find((x) => x.name === 'Aata')!;
    assert.deepEqual([aata.priceInPaise, aata.description], [4200, undefined]);
    await p.getByPlaceholder('Search products').fill('आटा'); await p.waitForURL(/q=/); await p.getByRole('row', { name: /Tomato/ }).waitFor({ state: 'detached' });
    await p.reload(); assert.equal(await p.getByPlaceholder('Search products').inputValue(), 'आटा');
    await p.getByPlaceholder('Search products').fill(''); await p.getByRole('row', { name: /Tomato/ }).waitFor();
    await p.getByLabel('Select all on this page').check(); await button('Deactivate').click(); await toast('Products updated');
    assert.equal((await call<unknown[]>('GET', '/products')).length, 0);
    await p.getByLabel('Select all on this page').check(); await button('Activate').click(); await p.waitForFunction(() => document.querySelectorAll('[role=switch][data-state=checked]').length >= 3);
    await shot('05-products');
  });
  await step('adds a banner linked to a category', async () => {
    await p.goto(`${WEB}/banners`); await button('Add banner').first().click(); await uploadIn('banners/2-ghar-ka-har-saman.webp');
    await dialog.getByLabel('Title', { exact: true }).fill('Ghar Ka Har Saman, Ab Ghar Tak.'); await dialog.getByLabel('Button text (optional)').fill('Shop now');
    await dialog.getByLabel('When tapped, open').selectOption('CATEGORY'); await dialog.getByRole('button', { name: 'Add banner' }).click(); await dialog.getByText('Choose what to open').waitFor();
    await dialog.getByLabel('Category', { exact: true }).selectOption({ label: 'Vegetables' }); await shot('06-banner-form'); await dialog.getByRole('button', { name: 'Add banner' }).click(); await p.getByText('Showing now').waitFor();
    assert.equal((await call<unknown[]>('GET', '/banners')).length, 1);
  });
  await step('saves store settings', async () => {
    await p.goto(`${WEB}/settings`); await p.getByLabel('Delivery charge').fill('20'); await p.getByLabel('Minimum order').fill('50'); await p.getByLabel('Contact number').fill('123'); await button('Save settings').click(); await p.getByText('Enter a valid 10-digit mobile number').waitFor();
    await p.getByLabel('Contact number').fill('98765 43210'); await button('Save settings').click(); await toast(/Settings saved/);
    const s = await call<{ deliveryChargeInPaise: number; contactNumber: string }>('GET', '/settings/public'); assert.deepEqual([s.deliveryChargeInPaise, s.contactNumber], [2000, '9876543210']);
    await shot('07-settings');
  });
  await step('creates the delivery person', async () => {
    await p.goto(`${WEB}/delivery`); await button('Create delivery account').click(); await dialog.getByLabel('Name').fill('Suresh'); await dialog.getByLabel('Mobile number').fill('9000000002'); await dialog.getByLabel('Password', { exact: true }).fill('riderpass1'); await dialog.getByRole('button', { name: 'Create account' }).click(); await p.getByText('Suresh').waitFor();
  });

  const customer = (await call<{ accessToken: string }>('POST', '/auth/register', { name: 'Ravi Kumar', phone: '9000000003', password: 'customer1', promoOptIn: true })).accessToken;
  const rider = (await call<{ accessToken: string }>('POST', '/auth/delivery/login', { phone: '9000000002', password: 'riderpass1' })).accessToken;
  const address = await call<{ id: string }>('POST', '/addresses', { fullName: 'Ravi Kumar', phone: '9000000003', houseNumber: '12', street: 'गांधी मार्ग', locality: 'Gandhi Nagar', landmark: 'Shiv Mandir', city: 'Indore', state: 'Madhya Pradesh', pincode: '452001' }, customer);
  const products = await call<{ id: string }[]>('GET', '/products');
  let n = 0;
  const order = async () => {
    for (const x of products.slice(0, 2)) await call('POST', '/cart/items', { productId: x.id, quantity: 2 }, customer);
    const { totalAmountInPaise } = await call<{ totalAmountInPaise: number }>('POST', '/checkout/preview', { addressId: address.id }, customer);
    return call<{ id: string; orderNumber: string; totalAmountInPaise: number }>('POST', '/orders', { addressId: address.id, expectedTotalInPaise: totalAmountInPaise, customerInstructions: 'Please call before coming' }, customer, { 'Idempotency-Key': `e2e-order-key-${String(++n).padStart(6, '0')}` });
  };
  const goto = (id: string) => p.goto(`${WEB}/orders/${id}`);

  await step('announces a new order by itself and takes it to delivery', async () => {
    await p.goto(`${WEB}/orders`); await p.getByText('No orders here').waitFor(); await p.waitForTimeout(1500);
    const o = await order();
    await p.getByText('New order received').waitFor({ timeout: 25_000 }); await p.getByRole('link', { name: o.orderNumber }).waitFor(); assert.match(await p.title(), /^\(1\)/); await shot('08-orders');
    await p.getByRole('link', { name: o.orderNumber }).click(); await p.getByRole('heading', { name: new RegExp(o.orderNumber) }).waitFor(); await shot('09-order');
    await p.getByLabel('Instructions for the delivery person').fill('Ring the bell twice'); await button('Save instructions').click(); await toast('Instructions saved');
    await button('Accept').click(); await button('Start preparing').click(); await button('Mark ready').click(); await button('Send for delivery').click(); await toast('Sent to the delivery person');
    assert.equal(await button('Accept').count(), 0);
    const seen = await call<{ deliveryNote: string }>('GET', `/delivery/orders/${o.id}`, undefined, rider); assert.equal(seen.deliveryNote, 'Ring the bell twice');
    await call('PATCH', `/delivery/orders/${o.id}/pickup`, {}, rider); await call('PATCH', `/delivery/orders/${o.id}/delivered`, { codCollected: true, collectedAmountInPaise: o.totalAmountInPaise }, rider);
    await p.reload(); await p.locator('.screen-only').getByText('Cash collected').waitFor();
    const [file] = await Promise.all([p.waitForEvent('download'), button('Receipt').click()]); assert.equal(file.suggestedFilename(), `${o.orderNumber}.pdf`);
    await p.emulateMedia({ media: 'print' }); assert.ok(await p.locator('.print-only').isVisible()); assert.ok(!(await button('Print').isVisible())); await p.emulateMedia({ media: 'screen' });
  });
  await step('rejects with a reason and answers a cancellation request', async () => {
    const a = await order(); await goto(a.id); await button('Reject').click(); assert.ok(await dialog.getByRole('button', { name: 'Reject order' }).isDisabled());
    await dialog.getByRole('button', { name: 'We do not deliver to this area' }).click(); await dialog.getByRole('button', { name: 'Reject order' }).click(); await toast('Order rejected'); await p.locator('.screen-only').getByText('No payment due').waitFor();
    const b = await order(); await goto(b.id); await button('Accept').click(); await button('Start preparing').waitFor();
    await call('POST', `/orders/${b.id}/cancel-request`, { reason: 'Ordered by mistake' }, customer); await p.goto(`${WEB}/orders?cancel=true`); await p.getByRole('link', { name: b.orderNumber }).click(); await button('Cancel the order').click(); await toast('Customer has been told'); await p.getByText('Cancelled:').waitFor();
  });
  await step('retries a failed delivery', async () => {
    const o = await order(); await goto(o.id); for (const x of ['Accept', 'Start preparing', 'Mark ready', 'Send for delivery']) await button(x).click();
    await toast('Sent to the delivery person'); await call('PATCH', `/delivery/orders/${o.id}/pickup`, {}, rider); await call('PATCH', `/delivery/orders/${o.id}/failed`, { reason: 'Nobody at home' }, rider);
    await p.reload(); await p.getByText('Nobody at home').first().waitFor(); await button('Retry delivery').click(); await toast('Sent out again');
    await p.goto(`${WEB}/delivery`); await p.getByRole('region', { name: 'To pick up' }).getByRole('link', { name: o.orderNumber }).waitFor(); await p.getByRole('region', { name: 'Delivered today' }).getByText('Cash collected').waitFor(); await p.getByText('1 to pick up').waitFor(); await shot('10-delivery');
    await call('PATCH', `/delivery/orders/${o.id}/pickup`, {}, rider); await p.getByRole('region', { name: 'On the way' }).getByRole('link', { name: o.orderNumber }).waitFor({ timeout: 15_000 });
    await p.goto(`${WEB}/customers?ordering=true`); await p.getByRole('row', { name: /Ravi Kumar.*Out for delivery/ }).waitFor(); await shot('10-customers'); await p.goto(`${WEB}/delivery`);
    await p.getByRole('button', { name: 'Cash collected' }).click(); await p.getByRole('cell', { name: 'Total' }).waitFor();
  });
  await step('filters and exports orders', async () => {
    await p.goto(`${WEB}/orders?status=DELIVERED`); await p.getByRole('row', { name: /Delivered/ }).waitFor(); assert.equal(await p.getByRole('row').count(), 2);
    const [file] = await Promise.all([p.waitForEvent('download'), button('Export CSV').click()]); assert.match(file.suggestedFilename(), /\.csv$/);
  });
  await step('resets a customer password and blocks the account', async () => {
    await p.goto(`${WEB}/customers`); await p.getByRole('link', { name: 'Ravi Kumar' }).click(); await button('Reset password').click(); await dialog.getByRole('button', { name: 'Reset password' }).click();
    const temporary = await dialog.locator('code').innerText(); await call('POST', '/auth/login', { phone: '9000000003', password: temporary }); await dialog.getByRole('button', { name: 'Close' }).click(); await p.getByRole('list', { name: 'Order progress: Out for delivery' }).waitFor(); await shot('11-customer');
    await button('Block').click(); await dialog.getByRole('button', { name: 'Block' }).click(); await toast('Customer updated'); await button('Unblock').click(); await dialog.getByRole('button', { name: 'Unblock' }).click(); await button('Block').waitFor();
    await button('Deletion request').click(); await dialog.getByRole('button', { name: 'Yes, record it' }).click(); await button('Erase personal data').waitFor();
  });
  await step('makes a coupon and tells customers about it', async () => {
    await p.goto(`${WEB}/coupons`); await p.getByText('No coupons yet').waitFor(); await button('Add coupon').click(); await dialog.getByLabel('Smallest order (₹)').fill('40'); await dialog.getByRole('button', { name: 'Add coupon' }).click();
    await dialog.getByText('Use 3 to 20 letters and numbers, without spaces').waitFor(); await dialog.getByText('Must be more than the discount').waitFor();
    await dialog.getByLabel('Code', { exact: true }).fill('welcome50'); await dialog.getByLabel('Title').fill('Welcome gift'); await dialog.getByLabel('Smallest order (₹)').fill('300'); await dialog.getByRole('switch', { name: 'First order only' }).click(); await shot('11-coupon-form'); await dialog.getByRole('button', { name: 'Add coupon' }).click();
    await toast('Coupon added'); await p.getByText('WELCOME50').waitFor(); await p.getByText('₹50 off').waitFor(); await p.getByText('First order only').waitFor();
    await button('Edit WELCOME50').click(); await dialog.getByLabel('Kind of discount').selectOption('PERCENT'); await dialog.getByLabel('Discount (%)').fill('10'); await dialog.getByLabel('Highest discount (₹)').fill('100'); await dialog.getByRole('button', { name: 'Save changes' }).click(); await p.getByText('10% off, up to ₹100').waitFor(); await shot('11-coupons');
    await p.getByRole('link', { name: 'Tell customers' }).click(); await p.waitForFunction(() => [...document.querySelectorAll('textarea')].some((t) => t.value.includes('Use code WELCOME50 on orders of ₹300 or more'))); assert.equal(await p.getByLabel('When tapped, open').inputValue(), 'COUPON'); await shot('11-coupon-message');
  });
  await step('sends an offer only after confirming', async () => {
    await p.goto(`${WEB}/notifications`); await p.getByLabel('Title').fill('Fresh tomatoes'); await p.getByLabel('Message').fill('Only ₹30 per kg today'); await button('Review and send').click(); await dialog.getByRole('button', { name: 'Send now' }).click(); await toast('Message is on its way'); await p.getByRole('row', { name: /Fresh tomatoes.*1 customers.*Done/ }).waitFor({ timeout: 20_000 }); await shot('12-notifications');
  });
  await step('moves products before archiving their category', async () => {
    await p.goto(`${WEB}/categories`); await p.getByRole('button', { name: 'Archive Vegetables' }).click(); assert.ok(await dialog.getByRole('button', { name: 'Move and archive' }).isDisabled());
    await dialog.getByLabel('Move products to').selectOption({ label: 'Atta, Rice and Dal' }); await dialog.getByRole('button', { name: 'Move and archive' }).click(); await p.getByText('3 products').waitFor();
  });
  await step('shows real figures on the dashboard', async () => {
    await p.goto(WEB); await p.getByText('Top-selling products').waitFor(); await p.locator('.recharts-surface').nth(3).waitFor(); await shot('13-dashboard');
    await p.getByRole('button', { name: 'Table' }).first().click(); await p.getByRole('rowheader').first().waitFor(); await p.getByRole('button', { name: 'Weekly' }).click(); await p.waitForURL(/interval=week/);
  });
  await step('fits a phone without sideways scrolling', async () => {
    await p.setViewportSize({ width: 375, height: 780 });
    for (const x of ['', 'orders', 'products', 'categories', 'banners', 'coupons', 'customers', 'delivery', 'notifications', 'settings']) {
      await p.goto(`${WEB}/${x}`); await p.getByRole('heading', { level: 1 }).waitFor(); await p.waitForTimeout(500);
      const extra = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); assert.ok(extra <= 0, `/${x} is ${extra}px too wide`);
      if (['', 'orders', 'products'].includes(x)) await shot(`14-phone-${x || 'dashboard'}`);
    }
    await button('Open menu').click(); await dialog.getByRole('link', { name: 'Orders' }).click(); await p.waitForURL('**/orders'); await p.setViewportSize({ width: 1360, height: 900 });
  });
  await step('logs out for good', async () => { await button('Log out').click(); await p.waitForURL('**/login'); await p.goto(`${WEB}/orders`); await p.waitForURL('**/login'); });
  assert.deepEqual(problems, [], 'browser errors');
  await browser.close();
  console.info('Admin panel end-to-end: passed');
} catch (e) {
  failed = true;
  console.error(e);
  if (page && shots) await page.screenshot({ path: path.join(shots, 'failure.png') }).catch(() => {});
} finally {
  procs.forEach((x) => x.kill());
  await rs.stop();
  rmSync(media, { recursive: true, force: true });
  // This build points at the test API; remove its marker so `next start` can never serve it by mistake.
  rmSync(path.join(ROOT, 'apps/admin-web/.next/BUILD_ID'), { force: true });
}
process.exit(failed ? 1 : 0);
