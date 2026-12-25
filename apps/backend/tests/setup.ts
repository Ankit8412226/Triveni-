import { randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, inject } from 'vitest';

Object.assign(process.env, {
  NODE_ENV: 'test', MONGODB_URI: inject('mongoUri'), MONGODB_DB_NAME: `t_${randomUUID().slice(0, 8)}`,
  JWT_ACCESS_SECRET: 'a'.repeat(40), JWT_REFRESH_SECRET: 'b'.repeat(40), STORAGE_DRIVER: 'local', LOCAL_STORAGE_DIR: path.join(os.tmpdir(), `apna-media-${randomUUID()}`),
});

beforeAll(async () => {
  await import('../src/app');
  const { connectDatabase, ensureIndexes } = await import('../src/config/db');
  await connectDatabase();
  await ensureIndexes();
});
afterAll(async () => {
  const { default: mongoose } = await import('mongoose');
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  await (await import('node:fs/promises')).rm(process.env.LOCAL_STORAGE_DIR!, { recursive: true, force: true });
});
