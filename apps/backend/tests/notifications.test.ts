import { beforeEach, describe, expect, it } from 'vitest';
import type { PushClient } from '../src/jobs/push-client';
import { place, settings, shopper, user } from './helpers';

const { MAX_RETRIES, backoffMs, checkReceipts, processJobs } = await import('../src/jobs/notification-worker');
const { DeviceTokenModel, NotificationJobModel, NotificationModel } = await import('../src/modules/notifications/notification.model');
const { UserModel } = await import('../src/modules/users/user.model');

const token = (n: string) => `ExponentPushToken[${n}]`;
function fakeExpo(errors: Record<string, string> = {}, receipts: Record<string, string> = {}) {
  const sent: string[] = [];
  const client: PushClient = {
    send: async (ms) => ms.map((m) => { if (errors[m.to]) return { token: m.to, error: errors[m.to] }; sent.push(m.to); return { token: m.to, ticketId: `t-${m.to}` }; }),
    receipts: async (ids) => Object.fromEntries(ids.map((i) => [i, receipts[i] ? { ok: false, error: receipts[i] } : { ok: true }])),
  };
  return { client, sent };
}
const later = (ms: number) => new Date(Date.now() + ms);
beforeEach(async () => { await settings({ deliveryChargeInPaise: 0 }); await Promise.all([NotificationJobModel.deleteMany(), NotificationModel.deleteMany(), DeviceTokenModel.deleteMany()]); });
const register = (u: { api: Awaited<ReturnType<typeof user>>['api'] }, name: string) => u.api('post', '/devices/register', { token: token(name), platform: 'android', app: 'customer' }).expect(201);

describe('order notifications', () => {
  it('reaches the inbox at once and every phone through the worker, once', async () => {
    const admin = await user('ADMIN');
    const s = await shopper();
    await register(s, 'a'); await register(s, 'b');
    const id = (await place(s, 12000).expect(201)).body.data.id;
    const inbox = (await s.api('get', '/notifications').expect(200)).body.data;
    expect(inbox[0]).toMatchObject({ type: 'ORDER_PLACED', data: { orderId: id } });
    expect(inbox[0].body).not.toMatch(/Ravi|Main Road|₹/);
    expect((await admin.api('get', '/notifications/unread-count')).body.data.count).toBe(1);
    const expo = fakeExpo();
    await processJobs(expo.client, 50, later(1000)); await processJobs(expo.client, 50, later(2000));
    expect(expo.sent.sort()).toEqual([token('a'), token('b')]);
  });
  it('marks one and all as read, only for the owner', async () => {
    const [s, other] = [await shopper(), await user('CUSTOMER')];
    await place(s, 12000).expect(201);
    const n = (await s.api('get', '/notifications')).body.data[0];
    await other.api('patch', `/notifications/${n.id}/read`).expect(404);
    expect((await s.api('patch', `/notifications/${n.id}/read`).expect(200)).body.data.readAt).toBeTruthy();
    expect((await s.api('get', '/notifications/unread-count')).body.data.count).toBe(0);
    await s.api('patch', '/notifications/read-all').expect(200);
  });
});

describe('delivery of pushes', () => {
  it('retries with growing gaps, only for phones that failed, then gives up', async () => {
    const s = await shopper();
    await register(s, 'good'); await register(s, 'bad');
    await place(s, 12000).expect(201);
    const expo = fakeExpo({ [token('bad')]: 'MessageRateExceeded' });
    let now = later(1000);
    await processJobs(expo.client, 50, now);
    let job = (await NotificationJobModel.findOne({ userId: s.id }))!;
    expect(job).toMatchObject({ status: 'PENDING', retryCount: 1, lastError: 'MessageRateExceeded' });
    expect(job.nextRetryAt.getTime() - now.getTime()).toBe(backoffMs(1));
    expect(await processJobs(expo.client, 50, now)).toBe(0);
    for (let i = 0; i < MAX_RETRIES; i++) { now = new Date(now.getTime() + backoffMs(MAX_RETRIES) + 1000); await processJobs(expo.client, 50, now); }
    job = (await NotificationJobModel.findOne({ userId: s.id }))!;
    expect(job.status).toBe('FAILED');
    expect(expo.sent).toEqual([token('good')]);
  });
  it('forgets phones that uninstalled the app, from tickets and receipts', async () => {
    const s = await shopper();
    await register(s, 'gone'); await register(s, 'gone-later');
    await place(s, 12000).expect(201);
    const expo = fakeExpo({ [token('gone')]: 'DeviceNotRegistered' }, { [`t-${token('gone-later')}`]: 'DeviceNotRegistered' });
    await processJobs(expo.client, 50, later(1000));
    expect((await DeviceTokenModel.find({ userId: s.id })).map((d) => d.token)).toEqual([token('gone-later')]);
    await checkReceipts(expo.client, later(20 * 60_000));
    expect(await DeviceTokenModel.countDocuments({ userId: s.id })).toBe(0);
  });
  it('recovers a job whose worker died', async () => {
    const s = await shopper();
    await register(s, 'x'); await place(s, 12000).expect(201);
    await NotificationJobModel.updateMany({}, { status: 'PROCESSING', lockedUntil: later(60_000) });
    const expo = fakeExpo();
    expect(await processJobs(expo.client, 50, later(1000))).toBe(0);
    await processJobs(expo.client, 50, later(120_000));
    expect(expo.sent).toEqual([token('x')]);
  });
  it('moves a phone to whoever logged in last', async () => {
    const [a, b] = [await user('CUSTOMER'), await user('CUSTOMER')];
    await register(a, 'shared'); await register(b, 'shared');
    expect(await DeviceTokenModel.countDocuments({ userId: a.id })).toBe(0);
  });
});

describe('promotions', () => {
  it('needs confirmation and reaches only customers who opted in, once', async () => {
    const admin = await user('ADMIN');
    await UserModel.updateMany({}, { promoOptIn: false });
    const yes = await user('CUSTOMER', { promoOptIn: true });
    await user('CUSTOMER'); await user('CUSTOMER', { promoOptIn: true, isActive: false });
    const body = { audience: 'ALL_OPTED_IN', title: 'Offer', body: 'Fresh fruit today' };
    await admin.api('post', '/admin/notifications/send', body).expect(400);
    await admin.api('post', '/admin/notifications/send', { ...body, confirmBulk: true }).expect(201);
    const expo = fakeExpo();
    await processJobs(expo.client, 50, later(1000));
    await NotificationJobModel.updateOne({ kind: 'BROADCAST' }, { status: 'PENDING' });
    await processJobs(expo.client, 50, later(2000));
    expect((await NotificationModel.find({ type: 'PROMOTION' })).map((n) => String(n.userId))).toEqual([yes.id]);
    expect((await admin.api('get', '/admin/notifications/history').expect(200)).body.data[0]).toMatchObject({ title: 'Offer', recipients: 1, pushSent: 1, status: 'SENT' });
  });
});
