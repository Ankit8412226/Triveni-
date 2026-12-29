/**
 * Drives the web build of the customer app in real Chrome against the real API and a temporary database.
 * Push, the phone dialler and the system keychain need a real phone and are not covered here.
 * Usage: npm run test:e2e -w @apna-mart/customer-app [-- folder-for-screenshots]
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
const API = 'http://localhost:8104', APP = 'http://localhost:4104';
const shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const media = mkdtempSync(path.join(os.tmpdir(), 'apna-customer-'));
const FIRST = 'Temporary123', TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.wav': 'audio/wav' };
const site = http.createServer((q, r) => {
  const f = path.join(DIST, decodeURIComponent(new URL(q.url!, APP).pathname)), real = f.startsWith(DIST) && existsSync(f) && statSync(f).isFile() ? f : path.join(DIST, 'index.html');
  r.writeHead(200, { 'Content-Type': TYPES[path.extname(real)] ?? 'application/octet-stream' }).end(readFileSync(real));
}).listen(4104);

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
const env = { ...process.env, NODE_ENV: 'development', LOG_LEVEL: 'fatal', PORT: '8104', MONGODB_URI: rs.getUri(), MONGODB_DB_NAME: 'e2e', JWT_ACCESS_SECRET: 'x'.repeat(40), JWT_REFRESH_SECRET: 'y'.repeat(40), STORAGE_DRIVER: 'local', LOCAL_STORAGE_DIR: media, PUBLIC_API_URL: API, CORS_ALLOWED_ORIGINS: APP, RUN_WORKER_IN_PROCESS: 'true', INITIAL_ADMIN_EMAIL: 'owner@test.local', INITIAL_ADMIN_PASSWORD: FIRST, INITIAL_ADMIN_PHONE: '9000000001' };
const node = (file: string) => spawn(process.execPath, [file], { cwd: path.join(ROOT, 'apps/backend'), env, stdio: ['ignore', 'ignore', 'inherit'] });
let failed = false, page: Page | undefined, server: ReturnType<typeof node> | undefined;
setTimeout(() => { console.error('Stopped: took longer than 5 minutes'); server?.kill(); void rs.stop().finally(() => process.exit(1)); }, 300_000).unref();
try {
  assert.equal(await new Promise((r) => node('dist/setup.js').on('exit', r)), 0);
  server = node('dist/server.js');
  for (let i = 0; !(await fetch(`${API}/health`).then((r) => r.ok, () => false)); i++) { assert.ok(i < 120, 'The API did not start'); await new Promise((r) => setTimeout(r, 250)); }

  await call('POST', '/auth/admin/login', { email: 'owner@test.local', password: FIRST });
  await call('POST', '/auth/change-password', { currentPassword: FIRST, newPassword: 'OwnerPass456' }, 'admin');
  await call('PATCH', '/admin/settings', { deliveryChargeInPaise: 2000, contactNumber: '9876543210' }, 'admin');
  await call('POST', '/admin/delivery-person', { name: 'Mohan Lal', phone: '9000000002', password: 'riderpass1' }, 'admin');
  const image = async (kind: string, file: string) => upload(kind, file);
  const make = async (name: string, file: string) => (await call<{ id: string }>('POST', '/admin/categories', { name, imageKey: await image('categories', `categories/${file}.webp`) }, 'admin')).id;
  const vegetables = await make('Vegetables', 'vegetables'), staples = await make('Atta, Rice and Dal', 'atta-rice-dal');
  for (const [name, file] of [['Fruits', 'fruits'], ['Dairy Products', 'dairy'], ['Beverages', 'beverages']] as const) await make(name, file);
  const id: Record<string, string> = {};
  const add = async (name: string, categoryId: string, priceInPaise: number, extra: object = {}) => { id[name] = (await call<{ id: string }>('POST', '/admin/products', { name, categoryId, imageKey: await image('products', `categories/${categoryId === staples ? 'atta-rice-dal' : 'vegetables'}.webp`), priceInPaise, unit: 'kg', unitValue: 1, ...extra }, 'admin')).id; };
  await add('Aata', staples, 4000, { isFeatured: true, searchKeywords: ['आटा', 'atta'], description: 'Freshly ground wheat flour.' }); await add('Chawal', staples, 6000, { isFeatured: true }); await add('Arhar Dal', staples, 14000, { isPopular: true });
  for (let i = 1; i <= 24; i++) await add(i === 1 ? 'Potato' : i === 2 ? 'Onion' : `Vegetable ${String(i).padStart(2, '0')}`, vegetables, 1000 + i * 100, { displayOrder: i, isPopular: i < 4 });
  await call('POST', '/admin/banners', { title: 'Fresh Groceries Delivered to Your Doorstep', subtitle: 'From your own neighbourhood store', buttonText: 'Shop now', imageKey: await image('banners', 'banners/1-fresh-groceries-delivered.webp'), linkType: 'CATEGORY', linkId: staples }, 'admin');
  await call('POST', '/admin/banners', { title: 'Ghar Ka Har Saman, Ab Ghar Tak', imageKey: await image('banners', 'banners/2-ghar-ka-har-saman.webp'), displayOrder: 1 }, 'admin');
  await call('PATCH', '/admin/settings', { minimumOrderInPaise: 10000, freeDeliveryThresholdInPaise: 50000, whatsappNumber: '9876543210', supportEmail: 'help@test.local', storeAddress: 'Main Road, Test Town', privacyPolicy: 'We use your details only to deliver your order.', estimatedDeliveryMinutes: 90 }, 'admin');
  const rider = (await call<{ accessToken: string }>('POST', '/auth/delivery/login', { phone: '9000000002', password: 'riderpass1' })).accessToken;
  type Placed = { id: string; orderNumber: string; totalAmountInPaise: number; status: string; customerInstructions?: string; items: { productName: string; quantity: number }[] };
  const orders = async () => (await call<Placed[]>('GET', '/admin/orders', undefined, 'admin'));
  const advance = async (order: string, to: 'ACCEPTED' | 'OUT_FOR_DELIVERY') => {
    await call('PATCH', `/admin/orders/${order}/accept`, {}, 'admin'); if (to === 'ACCEPTED') return;
    for (const status of ['PREPARING', 'READY_FOR_DELIVERY']) await call('PATCH', `/admin/orders/${order}/status`, { status }, 'admin');
    await call('POST', `/admin/orders/${order}/assign`, {}, 'admin'); await call('PATCH', `/delivery/orders/${order}/pickup`, {}, rider);
  };

  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-IN', deviceScaleFactor: 2 });
  const p = page = await context.newPage(); p.setDefaultTimeout(10_000); await p.clock.install();
  /** Jumps to the next automatic refresh instead of waiting for it. */
  const poll = () => p.clock.runFor(16_000);
  const problems: string[] = [];
  p.on('pageerror', (e) => problems.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d|ERR_INTERNET_DISCONNECTED|ERR_FAILED/.test(m.text())) problems.push(m.text()); });
  const shot = async (name: string) => { if (shots) { await p.waitForTimeout(500); await p.screenshot({ path: path.join(shots, `${name}.png`) }); } };
  const button = (name: string | RegExp) => p.getByRole('button', { name, exact: true }).filter({ visible: true }).last();
  const text = (t: string | RegExp) => p.getByText(t).filter({ visible: true }).last();
  const field = (name: string) => p.getByLabel(name, { exact: true }).filter({ visible: true }).last();
  const tab = (name: string | RegExp) => p.getByRole('tab', { name }).filter({ visible: true }).last();
  const saved = async () => (await p.evaluate(() => JSON.parse(localStorage.getItem('apna-mart-cart') ?? '{}') as { state?: { pending: string | null; lines: { name: string; quantity: number }[] } })).state;
  const serverHas = async () => { for (let i = 0; (await saved())?.pending; i++) { assert.ok(i < 40, 'The cart was not saved to the account'); await p.waitForTimeout(150); } };

  await step('welcomes once, then shows the shop without an account', async () => {
    await p.goto(APP); await text('Pay in cash').waitFor(); await shot('01-welcome'); await button('Start shopping').click(); await text('Featured products').waitFor(); await text('Fresh Groceries Delivered to Your Doorstep').waitFor(); await button(/^Aata, 1 kg/).waitFor(); await shot('02-home');
    for (const t of ['Daily essentials', 'Popular products', 'View all products']) await text(t).waitFor();
    await p.reload(); await text('Featured products').waitFor(); assert.equal(await p.getByText('Start shopping').count(), 0);
  });
  await step('adds, changes and keeps a guest cart', async () => {
    await button('Add Aata').click(); await button('One more Aata').click(); await button('One more Aata').click(); await button('View cart, 3 items').waitFor(); await shot('03-cart-bar');
    await button('One less Aata').click(); await button('View cart, 2 items').waitFor(); await p.reload(); await button('View cart, 2 items').waitFor();
  });
  await step('lists a category page by page, sorted', async () => {
    await tab('Categories').click(); await button('Vegetables').waitFor(); await shot('04-categories'); await button('Vegetables').click(); await button('Add Potato').waitFor(); await shot('05-products');
    assert.equal(await p.getByRole('button', { name: 'Add Vegetable 24' }).count(), 0); await p.mouse.move(195, 600);
    for (let i = 0; !(await p.getByRole('button', { name: 'Add Vegetable 24' }).count()); i++) { assert.ok(i < 40, 'The second page did not load'); await p.mouse.wheel(0, 900); await p.waitForTimeout(150); }
    await p.mouse.wheel(0, -20_000); await button('Sort and filter').click(); await p.getByRole('radio', { name: 'Price: high to low' }).click(); await shot('06-sort'); await button('Show products').click(); await button('Add Vegetable 24').waitFor();
  });
  await step('searches in Hindi and says when nothing is found', async () => {
    await button('Search products').click(); await field('Search products').fill('आटा'); await button('Open Aata').waitFor(); await button('One more Aata').waitFor(); await shot('07-search');
    await field('Search products').fill('zzzz'); await text('Nothing found').waitFor(); await button('Clear search').click(); await field('Search products').fill('ATTA'); await button('Open Aata').click();
    await text('Freshly ground wheat flour.').waitFor(); await text('More like this').waitFor(); await shot('08-product');
  });
  await step('blocks a small order and shows the bill', async () => {
    await button('View cart').click(); await text('Add ₹20 more. The smallest order is ₹100.').waitFor(); assert.ok(await button(/^Checkout/).isDisabled()); await button('One more Aata').click(); await button('Checkout · ₹140').waitFor(); await text('Add ₹380 more for free delivery.').waitFor(); await shot('09-cart');
  });
  await step('asks for an account at checkout and keeps the cart', async () => {
    await button('Checkout · ₹140').click(); await button('Log in').click(); await text(/valid 10-digit/).waitFor(); await field('Mobile number').fill('9000000009'); await field('Password').fill('nothing12'); await button('Log in').click(); await text(/not correct/).waitFor(); await shot('10-login');
    await tab('I am new').click(); await field('Your name').fill('Sunita Devi'); await field('Mobile number').fill('98765 43211'); await field('Choose a password').fill('short'); await button('Create account').click(); await text('Use at least 8 characters').waitFor(); await field('Choose a password').fill('sunita123'); await shot('11-register'); await button('Create account').click();
    await button('Add delivery address').waitFor(); await text('Tell us where to bring your order.').waitFor(); await serverHas();
  });
  await step('saves an address and returns to checkout with it', async () => {
    await button('Add delivery address').click(); await button('Save address').click(); await text('Check the fields marked in red.').waitFor(); assert.equal(await field('Full name').inputValue(), 'Sunita Devi');
    for (const [k, v] of [['House or flat number', '12'], ['Street or road', 'गांधी मार्ग'], ['Area or locality', 'Gandhi Nagar'], ['Landmark', 'Shiv Mandir'], ['City', 'Siwan'], ['PIN code', '0123'], ['State', 'Bihar']] as const) await field(k).fill(v);
    await button('Save address').click(); await text('Enter a valid 6-digit PIN code').waitFor(); await shot('12-address'); await field('PIN code').fill('841226'); await button('Save address').click(); await text(/Near Shiv Mandir/).waitFor(); await button('Place order · ₹140').waitFor(); await shot('13-checkout');
  });
  let first!: Placed;
  await step('shows a new price before ordering, and orders once', async () => {
    await call('PATCH', `/admin/products/${id.Aata}`, { priceInPaise: 4500 }, 'admin'); await field('Message for the store').fill('Please pack well');
    await button('Place order · ₹140').click(); await text(/Prices have changed/).waitFor(); await shot('14-price-changed'); assert.equal((await orders()).length, 0);
    // The order arrives but the reply is lost: trying again must not make a second one.
    let lost = false; await p.route(`${API}/api/v1/orders`, async (r) => { if (r.request().method() !== 'POST' || lost) return r.fallback(); lost = true; await r.fetch(); await r.abort('internetdisconnected'); });
    await button('Place order · ₹155').click(); await text(/Check your internet connection/).waitFor(); await button('Place order · ₹155').click(); await text('Order placed').waitFor(); await p.unroute(`${API}/api/v1/orders`);
    const all = await orders(); assert.equal(all.length, 1); first = all[0]!; assert.deepEqual([first.totalAmountInPaise, first.customerInstructions, first.items[0]!.quantity], [15500, 'Please pack well', 3]); await text(first.orderNumber).waitFor(); await text(/1 hour 30 minutes/).waitFor(); await shot('15-placed');
  });
  await step('follows the order live, and asks to cancel after acceptance', async () => {
    await button('View order').click(); await button('Cancel order').waitFor(); await advance(first.id, 'ACCEPTED'); await poll(); await button('Ask to cancel').waitFor(); await button('Ask to cancel').click(); assert.ok(await button('Send request').isDisabled()); await field('Reason').fill('Ordered by mistake'); await button('Send request').click(); await text(/The store will answer soon/).waitFor(); await shot('16-cancel-request');
    await call('POST', `/admin/orders/${first.id}/cancellation-request/resolve`, { approve: false, note: 'Already packed' }, 'admin');
    for (const status of ['PREPARING', 'READY_FOR_DELIVERY']) await call('PATCH', `/admin/orders/${first.id}/status`, { status }, 'admin'); await call('POST', `/admin/orders/${first.id}/assign`, {}, 'admin'); await call('PATCH', `/delivery/orders/${first.id}/pickup`, {}, rider);
    await poll(); await text(/could not cancel this order. Already packed/).waitFor(); await p.getByLabel(/^On the way, /).waitFor(); await shot('17-on-the-way');
    await call('PATCH', `/delivery/orders/${first.id}/delivered`, { codCollected: true, collectedAmountInPaise: 15500 }, rider); await poll(); await text('Paid in cash').waitFor(); await shot('18-delivered');
  });
  await step('orders again at today\'s price, leaving out what is gone', async () => {
    await call('PATCH', `/admin/products/${id.Aata}`, { priceInPaise: 5000 }, 'admin'); await button('Order again').click(); await text('New price: Aata').waitFor(); await button('View cart').click(); await button('Checkout · ₹170').waitFor();
    await tab('Home').click(); await text('Featured products').waitFor(); await button('Add Chawal').click(); await button('View cart, 4 items').waitFor(); await serverHas(); await call('PATCH', `/admin/products/${id.Chawal}/status`, { isActive: false }, 'admin');
    await tab('Cart').click(); await text('Not available now').waitFor(); assert.ok(await button(/^Checkout/).isDisabled()); await shot('19-unavailable'); await button('Remove Chawal').click(); await button('Checkout · ₹170').click(); await button('Place order · ₹170').click(); await text('Order placed').waitFor();
  });
  await step('cancels directly before acceptance, and shows a rejection reason', async () => {
    await button('View order').click(); await button('Cancel order').click(); await button('Yes, cancel it').click(); await p.getByLabel(/^Order cancelled/).waitFor(); await text('Nothing to pay').waitFor(); await shot('20-cancelled');
    await button('Order again').click(); await button('Checkout · ₹170').click(); await button('Place order · ₹170').click(); await text('Order placed').waitFor(); const last = (await orders()).find((o) => o.status === 'PLACED')!; await call('PATCH', `/admin/orders/${last.id}/reject`, { reason: 'Too far away' }, 'admin');
    await button('View order').click(); await poll(); await text('Reason: Too far away').waitFor();
    await p.goto(`${APP}/orders`); await text('No orders on the way').waitFor(); await tab('Delivered').click(); await button(`View order ${first.orderNumber}`).waitFor(); await shot('21-orders'); await tab('Cancelled').click(); await button(`View order ${last.orderNumber}`).waitFor();
  });
  await step('shows notifications, marks them read and opens the order', async () => {
    await p.goto(APP); await button(/^Notifications, \d+ unread/).click(); await button(/^New: Order delivered/).waitFor(); await shot('22-notifications'); await button(/^New: Order delivered/).click(); await text(first.orderNumber).waitFor(); await button('Go back').click(); await button(/^Order delivered/).waitFor(); await button('Mark all as read').click(); await p.waitForFunction(() => !document.querySelector('[aria-label^="New: "]'));
  });
  await step('manages addresses', async () => {
    await p.goto(`${APP}/addresses`); await button('Add a new address').click(); await tab('Work').click(); for (const [k, v] of [['House or flat number', '4'], ['Street or road', 'Station Road'], ['Area or locality', 'Bazaar']] as const) await field(k).fill(v); await button('Save address').click();
    await button('Edit Work address').waitFor(); await button('Make default').click(); await p.waitForTimeout(600); await shot('23-addresses'); await button('Edit Home address').click(); await field('Landmark').fill(''); await button('Save address').click(); await button('Edit Home address').waitFor(); assert.equal(await p.getByText(/Shiv Mandir/).filter({ visible: true }).count(), 0);
    await button('Delete Home address').click(); await button('Delete address').click(); await p.getByRole('button', { name: 'Edit Home address' }).waitFor({ state: 'detached' }); await p.goto(APP); await text(/Station Road/).waitFor(); await shot('24-home-signed-in');
  });
  await step('drops in a message with a coupon, takes the discount off and gives it back', async () => {
    const coupon = (code: string, extra: object) => call<{ id: string }>('POST', '/admin/coupons', { code, title: 'Festival offer', type: 'FLAT', value: 3000, minimumOrderInPaise: 14000, ...extra }, 'admin');
    const open = await coupon('SAVE30', {}); await coupon('SECRET10', { type: 'PERCENT', value: 10, minimumOrderInPaise: 0, isPublic: false }); await p.goto(APP); await button('Offer SAVE30, ₹30 off').waitFor(); await p.waitForTimeout(800); await shot('24-home-offers');
    const customer = (await call<{ id: string }[]>('GET', '/admin/customers?q=9876543211', undefined, 'admin'))[0]!.id;
    await call('POST', '/admin/notifications/send', { audience: 'CUSTOMER', customerId: customer, title: 'Festival offer', body: 'Use code SAVE30 today', linkType: 'COUPON', linkId: open.id }, 'admin'); await p.waitForTimeout(3000); await poll(); await button('Open: Festival offer. Use code SAVE30 today').waitFor(); await shot('24-popup');
    await button('Open: Festival offer. Use code SAVE30 today').click(); await button('Use SAVE30').click(); await text(/SAVE30 is chosen/).waitFor(); await shot('24-offers'); await button('Start shopping').click();
    await button('Add Aata').click(); await button('One more Aata').click(); await button(/^View cart/).click(); await text('Add ₹40 more to use this coupon').waitFor(); await button('Checkout · ₹120').waitFor(); await button('One more Aata').click(); await text('You save ₹30').waitFor(); await button('Checkout · ₹140').waitFor(); await shot('24-cart-coupon');
    await button('Change coupon').click(); await field('Coupon code').fill('nothing'); await button('Apply').click(); await text(/not valid or has ended/).waitFor(); await shot('24-coupon-sheet'); await field('Coupon code').fill('secret10'); await button('Apply').click(); await button('Checkout · ₹155').click(); await text('SECRET10 applied').waitFor(); await button('Place order · ₹155').waitFor();
    // Ended while the customer was looking at the bill: the new total is shown before anything is ordered.
    const secret = (await call<{ id: string; code: string }[]>('GET', '/admin/coupons', undefined, 'admin')).find((c) => c.code === 'SECRET10')!; await call('PATCH', `/admin/coupons/${secret.id}/status`, { isActive: false }, 'admin'); await button('Place order · ₹155').click(); await button('Place order · ₹170').waitFor(); assert.equal((await orders()).filter((o) => o.status === 'PLACED').length, 0);
    await button('Remove coupon').click(); await button('Apply a coupon').click(); await button('Use SAVE30').click(); await button('Place order · ₹140').waitFor(); assert.equal(await p.getByText(/not valid or has ended/).filter({ visible: true }).count(), 0); await shot('24-checkout-coupon'); await button('Place order · ₹140').click(); await text('You saved ₹30 with SAVE30').waitFor(); await shot('24-placed-coupon');
    const o = (await orders()).find((x) => x.status === 'PLACED')! as Placed & { discountInPaise: number }; assert.deepEqual([o.totalAmountInPaise, o.discountInPaise], [14000, 3000]);
    await p.goto(`${APP}/offers`); await text('No offers right now').waitFor(); await p.goto(`${APP}/order/${o.id}`); await text('Coupon SAVE30').waitFor(); await shot('24-order-coupon'); await button('Cancel order').click(); await button('Yes, cancel it').click(); await text('Nothing to pay').waitFor(); await p.goto(`${APP}/offers`); await button('Use SAVE30').waitFor();
  });
  await step('edits the profile, offers and policies', async () => {
    await p.goto(`${APP}/profile`); await button('Edit profile').click(); await field('Your name').fill('Sunita Kumari'); await button('Save').click(); await text('Sunita Kumari').waitFor(); await p.getByRole('switch').click(); await p.waitForFunction(() => (document.querySelector('[role=switch]') as HTMLInputElement | null)?.checked); await shot('25-profile');
    for (const t of ['Call the store', 'WhatsApp the store', 'Email the store']) await button(t).waitFor(); await button('Privacy policy').click(); await text('We use your details only to deliver your order.').waitFor(); await button('Go back').click(); await button('Terms and conditions').click(); await text('Not published yet').waitFor(); await button('Go back').click();
    await button('Delete account').click(); await shot('26-delete'); await button('Delete my account').click(); await text(/You asked us to delete your account/).waitFor(); await button('Keep my account').click(); await button('Delete account').waitFor();
  });
  await step('still opens the shop without internet and sends the cart later', async () => {
    await p.goto(APP); await button('Add Aata').waitFor(); await p.waitForTimeout(1500); await p.route(`${API}/api/**`, (r) => r.abort('internetdisconnected')); await p.reload(); await button('Add Aata').click(); await button('View cart, 1 item').click(); await text(/Check your internet connection/).waitFor(); await shot('27-offline');
    await p.unroute(`${API}/api/**`); await tab('Home').click(); await tab('Cart').click(); await serverHas();
  });
  await step('logs out leaving nothing private, and joins the guest cart at the next login', async () => {
    await p.goto(`${APP}/profile`); await button('Log out').click(); await button('Log out').click(); await text('Welcome to Apna Mart').waitFor(); await p.waitForTimeout(1500); assert.doesNotMatch(await p.evaluate(() => JSON.stringify({ ...localStorage })), /Sunita|Station Road|accessToken/);
    await p.goto(`${APP}/product/${id['Arhar Dal']}`); await button('Add · ₹140').click(); await button('Go back').click();
    const customer = (await call<{ id: string }[]>('GET', '/admin/customers?q=9876543211', undefined, 'admin'))[0]!.id, { temporaryPassword } = await call<{ temporaryPassword: string }>('POST', `/admin/customers/${customer}/reset-password`, {}, 'admin');
    await p.goto(`${APP}/login`); await field('Mobile number').fill('9876543211'); await field('Password').fill(temporaryPassword); await button('Log in').click(); await text('Choose your own password').waitFor(); await shot('28-new-password');
    await field('Temporary password').fill(temporaryPassword); await field('New password').fill('sunita456'); await button('Save new password').click(); await button('View cart, 2 items').waitFor(); await button('View cart, 2 items').click(); await text('Arhar Dal').waitFor(); await text('Aata').waitFor(); await shot('29-merged');
  });
  await step('fits small phones and tablets', async () => {
    for (const [name, width, height] of [['small', 320, 640], ['tablet', 1024, 768]] as const) { await p.setViewportSize({ width, height }); for (const at of ['', 'cart', 'checkout', 'profile', 'offers']) { await p.goto(`${APP}/${at}`); await p.waitForTimeout(700); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${at} is too wide at ${width}`); await shot(`30-${name}-${at || 'home'}`); } }
  });
  assert.deepEqual(problems, [], 'browser errors');
  await browser.close();
  console.info('Customer app end-to-end: passed');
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
