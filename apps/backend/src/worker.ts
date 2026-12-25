import mongoose from 'mongoose';
import { connectDatabase } from './config/db';
import { logger } from './config/logger';
import { startWorker } from './jobs/notification-worker';

await connectDatabase().catch((err) => { logger.fatal({ err }, 'Could not connect to MongoDB'); process.exit(1); });
const stop = startWorker();
const shutdown = async () => { await stop(); await mongoose.disconnect(); process.exit(0); };
process.once('SIGTERM', () => void shutdown());
process.once('SIGINT', () => void shutdown());
