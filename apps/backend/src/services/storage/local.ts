import { createHmac, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import express, { Router } from 'express';
import { env } from '../../config/env';
import { AppError } from '../../utils/errors';
import type { Storage } from './index';

const ROOT = path.resolve(process.env.LOCAL_STORAGE_DIR ?? '.dev-db/media');
const sign = (s: string) => createHmac('sha256', env.JWT_ACCESS_SECRET).update(`storage:${s}`).digest('hex');
const fileOf = (key: string) => {
  const file = path.resolve(ROOT, key);
  if (!file.startsWith(ROOT + path.sep)) throw new AppError(400, 'INVALID_KEY', 'Invalid file name');
  return file;
};

/** Development stand-in for S3. The environment check refuses it in production. */
export class LocalStorage implements Storage {
  async presignPut(key: string, contentType: string, size: number) {
    const expires = Date.now() + 300_000;
    const sig = sign(`${key}|${contentType}|${size}|${expires}`);
    return { url: `${env.PUBLIC_API_URL}/dev-media/${key}?expires=${expires}&size=${size}&sig=${sig}`, headers: { 'Content-Type': contentType }, expiresInSeconds: 300 };
  }
  async presignGet(key: string) { return `${env.PUBLIC_API_URL}/dev-media/${key}`; }
  async put(key: string, body: Buffer) { const f = fileOf(key); await mkdir(path.dirname(f), { recursive: true }); await writeFile(f, body); }
  read(key: string) { return readFile(fileOf(key)); }
  async size(key: string) { return stat(fileOf(key)).then((s) => s.size, () => null); }
  async delete(key: string) { await rm(fileOf(key), { force: true }); }
}

export function localStorageRouter(store: Storage): Router {
  const router = Router();
  router.put('/*key', express.raw({ type: () => true, limit: '6mb' }), async (req, res) => {
    const key = (req.params.key as unknown as string[]).join('/');
    const { expires, size, sig } = req.query as Record<string, string>;
    const expected = Buffer.from(sign(`${key}|${req.get('content-type')}|${size}|${expires}`));
    const given = Buffer.from(sig ?? '');
    const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    if (given.length !== expected.length || !timingSafeEqual(given, expected) || Number(expires) < Date.now() || body.length !== Number(size)) throw new AppError(403, 'INVALID_SIGNATURE', 'Upload link is invalid or expired');
    await store.put(key, body, '');
    res.sendStatus(200);
  });
  router.use(express.static(ROOT, { maxAge: '1h' }));
  return router;
}
