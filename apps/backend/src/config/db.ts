import mongoose, { type ClientSession } from 'mongoose';
import { env, isProduction } from './env';
import { logger } from './logger';

mongoose.set('strictQuery', 'throw');

export async function connectDatabase(uri = env.MONGODB_URI, dbName = env.MONGODB_DB_NAME): Promise<void> {
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected'));
  await mongoose.connect(uri, { dbName, maxPoolSize: 20, minPoolSize: 2, serverSelectionTimeoutMS: 8000, autoIndex: !isProduction });
  const hello = await mongoose.connection.db!.admin().command({ hello: 1 });
  if (!hello.setName) throw new Error('MongoDB must run as a replica set: orders rely on transactions.');
}

/** Builds indexes and waits for them. Production runs this from the init script instead of on every boot. */
export async function ensureIndexes(): Promise<void> {
  for (const model of Object.values(mongoose.connection.models)) {
    await model.createCollection();
    await model.createIndexes();
  }
}

/** The callback may run more than once, so keep side effects outside the database out of it. */
export async function inTransaction<T>(fn: (session: ClientSession) => Promise<T>): Promise<T> {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => fn(session), { writeConcern: { w: 'majority' } });
  } finally {
    await session.endSession();
  }
}
