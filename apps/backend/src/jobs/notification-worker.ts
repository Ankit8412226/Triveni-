import type { Types } from 'mongoose';
import { logger } from '../config/logger';
import { CampaignModel, DeviceTokenModel, NotificationJobModel, NotificationModel, type NotificationJob } from '../modules/notifications/notification.model';
import { cleanupUploads } from '../modules/uploads/upload.service';
import { UserModel } from '../modules/users/user.model';
import { mediaUrl } from '../services/storage';
import { expoPushClient, type PushClient } from './push-client';

export const MAX_RETRIES = 6;
const LOCK_MS = 2 * 60_000;
const RECEIPT_DELAY_MS = 15 * 60_000;
const BATCH = 500;
type Job = NotificationJob & { _id: Types.ObjectId };

/** 30s, 1m, 2m, 4m, 8m, 16m. */
export const backoffMs = (retry: number) => 30_000 * 2 ** (retry - 1);

async function claim(now: Date): Promise<Job | null> {
  // An expired lock means a worker died mid-job; the job becomes available again.
  return NotificationJobModel.findOneAndUpdate(
    { $or: [{ status: 'PENDING', nextRetryAt: { $lte: now } }, { status: 'PROCESSING', lockedUntil: { $lt: now } }] },
    { status: 'PROCESSING', lockedUntil: new Date(now.getTime() + LOCK_MS) }, { sort: { nextRetryAt: 1 }, returnDocument: 'after' },
  ).lean() as Promise<Job | null>;
}

async function retryLater(job: Job, error: string, now: Date) {
  const retryCount = job.retryCount + 1;
  const giveUp = retryCount > MAX_RETRIES;
  await NotificationJobModel.updateOne({ _id: job._id }, { $set: { status: giveUp ? 'FAILED' : 'PENDING', retryCount, lastError: error.slice(0, 500), ...(!giveUp && { nextRetryAt: new Date(now.getTime() + backoffMs(retryCount)) }) }, $unset: { lockedUntil: 1 } });
}

/** Creates one inbox entry and one push job per customer. Unique event ids make a rerun harmless. */
async function broadcast(job: Job) {
  const campaign = await CampaignModel.findById(job.campaignId).lean();
  if (!campaign) return;
  const filter = campaign.audience === 'CUSTOMER' ? { _id: campaign.customerId } : { role: 'CUSTOMER' as const, isActive: true, promoOptIn: true };
  let after: Types.ObjectId | undefined;
  for (;;) {
    const users = await UserModel.find({ $and: [filter, after ? { _id: { $gt: after } } : {}] }).sort({ _id: 1 }).limit(BATCH).select('_id').lean();
    if (!users.length) return;
    after = users.at(-1)!._id;
    const rows = users.map((u) => ({ eventId: `campaign:${job.campaignId}:${u._id}`, userId: u._id, campaignId: job.campaignId, title: job.title, body: job.body, imageKey: job.imageKey, data: job.data }));
    const upsert = (r: (typeof rows)[number], extra: object) => ({ updateOne: { filter: { eventId: r.eventId }, update: { $setOnInsert: { ...r, ...extra } }, upsert: true } });
    await NotificationModel.bulkWrite(rows.map((r) => upsert(r, { type: 'PROMOTION' })));
    await NotificationJobModel.bulkWrite(rows.map((r) => upsert(r, { kind: 'PUSH', data: { ...(r.data as object), type: 'PROMOTION' } })));
    await NotificationJobModel.updateOne({ _id: job._id }, { lockedUntil: new Date(Date.now() + LOCK_MS) });
  }
}

async function push(job: Job, client: PushClient, now: Date) {
  const already = new Set((job.tickets ?? []).map((t) => t.token));
  const devices = (await DeviceTokenModel.find({ userId: job.userId }).lean()).filter((d) => !already.has(d.token));
  const image = job.imageKey ? await mediaUrl(job.imageKey) : undefined;
  const results = devices.length ? await client.send(devices.map((d) => ({ to: d.token, title: job.title, body: job.body, data: job.data as Record<string, unknown>, sound: 'default', priority: 'high', channelId: 'default', ...(image && { richContent: { image } }) }))) : [];

  const dead = results.filter((r) => r.error === 'DeviceNotRegistered').map((r) => r.token);
  if (dead.length) await DeviceTokenModel.deleteMany({ token: { $in: dead } });
  const tickets = results.filter((r) => r.ticketId).map((r) => ({ ticketId: r.ticketId, token: r.token }));
  if (tickets.length) await NotificationJobModel.updateOne({ _id: job._id }, { $push: { tickets: { $each: tickets } }, receiptsDueAt: new Date(now.getTime() + RECEIPT_DELAY_MS) });
  const failed = results.find((r) => r.error && r.error !== 'DeviceNotRegistered');
  if (failed) throw new Error(failed.error);
}

/** Handles up to `max` due jobs and returns how many ran. */
export async function processJobs(client: PushClient, max = 50, now = new Date()): Promise<number> {
  let n = 0;
  for (; n < max; n++) {
    const job = await claim(now);
    if (!job) break;
    try {
      if (job.kind === 'BROADCAST') await broadcast(job); else await push(job, client, now);
      await NotificationJobModel.updateOne({ _id: job._id }, { $set: { status: 'SENT' }, $unset: { lockedUntil: 1, lastError: 1 } });
    } catch (e) {
      logger.warn({ jobId: String(job._id), error: (e as Error).message }, 'Notification will be retried');
      await retryLater(job, (e as Error).message, now);
    }
  }
  return n;
}

/** Expo reports final delivery a while after accepting a message. */
export async function checkReceipts(client: PushClient, now = new Date()): Promise<void> {
  const jobs = await NotificationJobModel.find({ receiptsDueAt: { $lte: now } }).limit(200).lean();
  const tickets = jobs.flatMap((j) => (j.tickets ?? []).map((t) => ({ ...t, job: j._id })));
  if (!jobs.length) return;
  const receipts = await client.receipts(tickets.map((t) => t.ticketId!));
  const dead = tickets.filter((t) => receipts[t.ticketId!]?.error === 'DeviceNotRegistered').map((t) => t.token!);
  if (dead.length) await DeviceTokenModel.deleteMany({ token: { $in: dead } });
  for (const j of jobs) {
    const errors = (j.tickets ?? []).map((t) => receipts[t.ticketId!]?.error).filter(Boolean);
    const allFailed = errors.length > 0 && errors.length === j.tickets?.length;
    await NotificationJobModel.updateOne({ _id: j._id }, { $unset: { receiptsDueAt: 1 }, ...(errors.length && { $set: { lastError: errors.join(', ').slice(0, 500), ...(allFailed && { status: 'FAILED' }) } }) });
  }
}

export function startWorker(client: PushClient = expoPushClient()): () => Promise<void> {
  let stopped = false;
  const timers = new Set<NodeJS.Timeout>();
  const running = new Set<Promise<void>>();
  const every = (name: string, ms: number, fn: () => Promise<unknown>) => {
    const tick = () => {
      const p: Promise<void> = fn().then(() => {}, (err) => logger.error({ err, job: name }, 'Background job failed')).finally(() => {
        running.delete(p);
        if (stopped) return;
        const t = setTimeout(() => { timers.delete(t); tick(); }, ms);
        timers.add(t);
      });
      running.add(p);
    };
    tick();
  };
  every('notifications', 3000, () => processJobs(client));
  every('receipts', 60_000, () => checkReceipts(client));
  every('upload-cleanup', 60 * 60_000, () => cleanupUploads());
  logger.info('Notification worker started');
  return async () => { stopped = true; timers.forEach(clearTimeout); await Promise.allSettled(running); };
}
