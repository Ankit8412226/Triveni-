/** Starts a real MongoDB replica set for development, keeping data in .dev-db. No Docker needed. */
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

const dbPath = path.resolve('.dev-db/mongo');
mkdirSync(dbPath, { recursive: true });
const rs = await MongoMemoryReplSet.create({ binary: { version: '7.0.24' }, replSet: { name: 'rs0', count: 1, storageEngine: 'wiredTiger' }, instanceOpts: [{ port: 27018, dbPath }] });
console.info(`MongoDB ready on mongodb://127.0.0.1:27018/?replicaSet=rs0 (data in ${dbPath}). Press Ctrl+C to stop.`);
const stop = async () => { await rs.stop({ doCleanup: false }); process.exit(0); };
process.once('SIGINT', () => void stop());
process.once('SIGTERM', () => void stop());
