import { randomUUID } from 'node:crypto';
import type { UploadKind } from '@apna-mart/shared-types';
import { env } from '../../config/env';
import { LocalStorage } from './local';
import { S3Storage } from './s3';

export interface PresignedPut { url: string; headers: Record<string, string>; expiresInSeconds: number }
export interface Storage {
  presignPut(key: string, contentType: string, size: number): Promise<PresignedPut>;
  presignGet(key: string, expiresInSeconds?: number): Promise<string>;
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  read(key: string): Promise<Buffer>;
  /** Size of the object, or null when it does not exist. */
  size(key: string): Promise<number | null>;
  delete(key: string): Promise<void>;
}

export const storage: Storage = env.STORAGE_DRIVER === 's3' ? new S3Storage() : new LocalStorage();

export const objectKey = (kind: UploadKind, entityId: string, ext = 'webp') =>
  kind === 'branding' || kind === 'notifications' ? `apna-mart/${kind}/${randomUUID()}.${ext}` : `apna-mart/${kind}/${entityId}/${randomUUID()}.${ext}`;
export const incomingKey = () => `apna-mart/incoming/${randomUUID()}`;

const URL_TTL_MS = 60 * 60_000;
const urlCache = new Map<string, { url: string; expires: number }>();

/** Public URL for a stored image. Signed URLs are reused for a while so clients can cache the image. */
export async function mediaUrl(key: string): Promise<string> {
  if (env.STORAGE_DRIVER === 's3' && env.AWS_CLOUDFRONT_URL) return `${env.AWS_CLOUDFRONT_URL.replace(/\/$/, '')}/${key}`;
  const hit = urlCache.get(key);
  if (hit && hit.expires > Date.now()) return hit.url;
  const url = await storage.presignGet(key, (2 * URL_TTL_MS) / 1000);
  if (urlCache.size > 5000) urlCache.clear();
  urlCache.set(key, { url, expires: Date.now() + URL_TTL_MS });
  return url;
}
