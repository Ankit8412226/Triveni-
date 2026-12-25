import { Schema, model, type InferSchemaType } from 'mongoose';
import { JOB_STATUSES } from '@apna-mart/shared-types';

const notification = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  /** Same event + same person = same notification, however often it is attempted. */
  eventId: { type: String, required: true, unique: true },
  type: { type: String, required: true }, title: { type: String, required: true }, body: { type: String, required: true },
  imageKey: String, data: { type: Schema.Types.Mixed, default: {} }, campaignId: Schema.Types.ObjectId, readAt: Date,
}, { timestamps: true, minimize: false });
notification.index({ userId: 1, createdAt: -1 });
notification.index({ userId: 1, readAt: 1 });
export type Notification = InferSchemaType<typeof notification>;
export const NotificationModel = model('Notification', notification);

const job = new Schema({
  eventId: { type: String, required: true, unique: true },
  kind: { type: String, enum: ['PUSH', 'BROADCAST'], required: true },
  userId: Schema.Types.ObjectId, campaignId: { type: Schema.Types.ObjectId, index: true },
  title: { type: String, required: true }, body: { type: String, required: true }, imageKey: String, data: { type: Schema.Types.Mixed, default: {} },
  status: { type: String, enum: JOB_STATUSES, default: 'PENDING', required: true },
  retryCount: { type: Number, default: 0, required: true }, nextRetryAt: { type: Date, default: Date.now, required: true },
  lockedUntil: Date, lastError: String,
  /** Devices already accepted by Expo, so a retry never pushes to them again. */
  tickets: [{ _id: false, ticketId: String, token: String }],
  receiptsDueAt: Date,
}, { timestamps: true, minimize: false });
job.index({ status: 1, nextRetryAt: 1 });
job.index({ receiptsDueAt: 1 }, { sparse: true });
export type NotificationJob = InferSchemaType<typeof job>;
export const NotificationJobModel = model('NotificationJob', job);

const campaign = new Schema({
  title: { type: String, required: true }, body: { type: String, required: true }, imageKey: String, data: { type: Schema.Types.Mixed, default: {} },
  audience: { type: String, enum: ['ALL_OPTED_IN', 'CUSTOMER'], required: true }, customerId: Schema.Types.ObjectId, createdBy: Schema.Types.ObjectId,
}, { timestamps: true, minimize: false });
campaign.index({ createdAt: -1 });
export const CampaignModel = model('Campaign', campaign);

const device = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  token: { type: String, required: true, unique: true }, platform: { type: String, required: true }, app: { type: String, required: true }, lastSeenAt: { type: Date, default: Date.now },
}, { timestamps: true });
export const DeviceTokenModel = model('DeviceToken', device);
