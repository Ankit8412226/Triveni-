import sharp from 'sharp';
import { Types } from 'mongoose';
import { MAX_IMAGE_BYTES } from '@apna-mart/validation';
import type { PresignDto, UploadKind, UploadResultDto } from '@apna-mart/shared-types';
import { logger } from '../../config/logger';
import { incomingKey, mediaUrl, objectKey, storage } from '../../services/storage';
import { badRequest, notFound } from '../../utils/errors';
import { OrderModel } from '../orders/order.model';
import { UploadModel } from './upload.model';

const MAX_WIDTH: Record<UploadKind, number> = { products: 800, categories: 600, banners: 1400, branding: 600, notifications: 1000 };

export async function presign(userId: string, input: { kind: UploadKind; entityId?: string; contentType: string; sizeInBytes: number }): Promise<PresignDto> {
  const key = incomingKey();
  const { url, headers, expiresInSeconds } = await storage.presignPut(key, input.contentType, input.sizeInBytes);
  // A new product has no id yet. This one becomes its id, so the image folder matches the record.
  const upload = await UploadModel.create({ kind: input.kind, key, entityId: input.entityId ?? String(new Types.ObjectId()), createdBy: userId });
  return { uploadId: String(upload._id), uploadUrl: url, method: 'PUT', headers, expiresInSeconds };
}

/** Decodes the real bytes (never trusting the declared type), resizes, strips metadata and stores WebP. */
export async function toWebp(input: Buffer, kind: UploadKind): Promise<Buffer> {
  try {
    const image = sharp(input, { limitInputPixels: 50_000_000, failOn: 'error' });
    const { format } = await image.metadata();
    if (!format || !['jpeg', 'png', 'webp'].includes(format)) throw new Error('unsupported format');
    return await image.rotate().resize({ width: MAX_WIDTH[kind], withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  } catch {
    throw badRequest('INVALID_IMAGE', 'That file is not a valid JPG, PNG or WebP image');
  }
}

export async function confirm(uploadId: string): Promise<UploadResultDto> {
  const upload = await UploadModel.findOne({ _id: uploadId, status: 'PENDING' });
  if (!upload) throw notFound('Upload');
  const raw = upload.key;
  const size = await storage.size(raw);
  if (size === null) throw badRequest('UPLOAD_MISSING', 'The image did not finish uploading. Please try again.');
  if (size > MAX_IMAGE_BYTES) {
    await storage.delete(raw);
    throw badRequest('IMAGE_TOO_LARGE', 'Image must be 5 MB or smaller');
  }
  const webp = await toWebp(await storage.read(raw), upload.kind);
  const key = objectKey(upload.kind, upload.entityId);
  await storage.put(key, webp, 'image/webp');
  upload.set({ key, status: 'READY' });
  await upload.save();
  await storage.delete(raw).catch((err) => logger.warn({ err, raw }, 'Could not delete the original upload'));
  return { uploadId: String(upload._id), key, url: await mediaUrl(key) };
}

/** Checks that a key came from our own upload flow, for the right kind of record. */
export async function requireUpload(key: string, kind: UploadKind) {
  const upload = await UploadModel.findOne({ key, kind, status: { $in: ['READY', 'ATTACHED'] } }).lean();
  if (!upload) throw badRequest('UNKNOWN_IMAGE', 'Upload the image again before saving');
  return upload;
}
/** The id reserved for this image's record, when it can still be used for a new document. */
export const reservedId = (u: { entityId: string }) => new Types.ObjectId(u.entityId);
export const attach = (key: string) => UploadModel.updateOne({ key }, { status: 'ATTACHED' });

/** Call only after the replacement is saved. Images shown in past orders are kept. */
export async function release(key: string | undefined | null): Promise<void> {
  if (!key || (await OrderModel.exists({ 'items.productImageKey': key }))) return;
  await UploadModel.updateOne({ key }, { status: 'DELETING' });
  await purge(key).catch((err) => logger.warn({ err, key }, 'Image cleanup will be retried'));
}
async function purge(key: string) {
  await storage.delete(key);
  await UploadModel.deleteOne({ key });
}

export async function discard(uploadId: string): Promise<void> {
  const u = await UploadModel.findOneAndUpdate({ _id: uploadId, status: { $in: ['PENDING', 'READY'] } }, { status: 'DELETING' }).lean();
  if (!u) throw notFound('Unused upload');
  await purge(u.key);
}

/** Removes uploads nobody used within a day, and retries failed deletions. */
export async function cleanupUploads(now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - 86_400_000);
  const stale = await UploadModel.find({ $or: [{ status: 'DELETING' }, { status: { $in: ['PENDING', 'READY'] }, updatedAt: { $lt: cutoff } }] }).limit(200).lean();
  let removed = 0;
  for (const u of stale) {
    // Claim it first, in case an admin is saving a record with this image right now.
    const claimed = await UploadModel.findOneAndUpdate({ _id: u._id, status: u.status }, { status: 'DELETING' });
    if (!claimed) continue;
    await purge(u.key).then(() => { removed += 1; }, (err) => logger.warn({ err, key: u.key }, 'Image cleanup failed'));
  }
  return removed;
}
