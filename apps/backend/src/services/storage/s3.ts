import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client, S3ServiceException } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { AppError } from '../../utils/errors';
import type { Storage } from './index';

const PUT_TTL = 300;

export class S3Storage implements Storage {
  // Credentials come from the AWS default chain: an IAM role on EC2, a profile or env vars locally.
  // WHEN_REQUIRED keeps checksum parameters out of presigned URLs, which browsers cannot satisfy.
  private readonly client = new S3Client({ region: env.AWS_REGION, requestChecksumCalculation: 'WHEN_REQUIRED', maxAttempts: 3 });
  private readonly Bucket = env.AWS_S3_BUCKET!;

  private async run<T>(action: string, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      logger.error({ err, action }, 'S3 request failed');
      throw new AppError(502, 'STORAGE_UNAVAILABLE', 'Image storage is unavailable. Please try again.');
    }
  }

  async presignPut(Key: string, ContentType: string, size: number) {
    const url = await this.run('presignPut', () => getSignedUrl(this.client, new PutObjectCommand({ Bucket: this.Bucket, Key, ContentType, ContentLength: size }), { expiresIn: PUT_TTL, signableHeaders: new Set(['content-type', 'content-length', 'host']) }));
    return { url, headers: { 'Content-Type': ContentType }, expiresInSeconds: PUT_TTL };
  }
  presignGet(Key: string, expiresIn = 3600) {
    return this.run('presignGet', () => getSignedUrl(this.client, new GetObjectCommand({ Bucket: this.Bucket, Key }), { expiresIn }));
  }
  async put(Key: string, Body: Buffer, ContentType: string) {
    await this.run('put', () => this.client.send(new PutObjectCommand({ Bucket: this.Bucket, Key, Body, ContentType, CacheControl: 'public, max-age=31536000, immutable', ServerSideEncryption: 'AES256' })));
  }
  read(Key: string) {
    return this.run('read', async () => Buffer.from(await (await this.client.send(new GetObjectCommand({ Bucket: this.Bucket, Key }))).Body!.transformToByteArray()));
  }
  size(Key: string) {
    return this.run('size', async () => {
      try {
        return (await this.client.send(new HeadObjectCommand({ Bucket: this.Bucket, Key }))).ContentLength ?? 0;
      } catch (err) {
        if (err instanceof S3ServiceException && err.$metadata.httpStatusCode === 404) return null;
        throw err;
      }
    });
  }
  async delete(Key: string) {
    await this.run('delete', () => this.client.send(new DeleteObjectCommand({ Bucket: this.Bucket, Key })));
  }
}
