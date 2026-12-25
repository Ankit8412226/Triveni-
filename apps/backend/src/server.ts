import mongoose from 'mongoose';
import { createApp } from './app';
import { connectDatabase } from './config/db';
import { env } from './config/env';
import { logger } from './config/logger';
import { startWorker } from './jobs/notification-worker';

await connectDatabase().catch((err) => { logger.fatal({ err }, 'Could not connect to MongoDB'); process.exit(1); });
const stopWorker = env.RUN_WORKER_IN_PROCESS ? startWorker() : null;
const server = createApp().listen(env.PORT, () => logger.info(`API listening on port ${env.PORT}${env.NODE_ENV === 'production' ? '' : ', docs at /docs'}`));

let closing = false;
async function shutdown(signal: string) {
  if (closing) return;
  closing = true;
  logger.info(`${signal} received, shutting down`);
  setTimeout(() => process.exit(1), 15_000).unref();
  await new Promise((r) => { server.close(r); server.closeIdleConnections(); });
  await stopWorker?.();
  await mongoose.disconnect();
  process.exit(0);
}
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
