/** First-time setup: database indexes, default settings and the admin login. Safe to run again. Adds no sample data. */
import mongoose from 'mongoose';
import { z } from 'zod';
import { password, phone } from '@apna-mart/validation';

await import('../src/app');
const { connectDatabase, ensureIndexes } = await import('../src/config/db');
const { hashPassword } = await import('../src/modules/auth/auth.service');
const { getSettings } = await import('../src/modules/settings/settings.model');
const { UserModel } = await import('../src/modules/users/user.model');

async function run() {
  await connectDatabase();
  await ensureIndexes();
  await getSettings();
  console.info('Indexes and default settings are ready.');
  if (await UserModel.exists({ role: 'ADMIN' })) return console.info('An admin account already exists; it was not changed.');
  const input = z.object({ INITIAL_ADMIN_EMAIL: z.email().toLowerCase(), INITIAL_ADMIN_PASSWORD: password, INITIAL_ADMIN_PHONE: phone }).safeParse(process.env);
  if (!input.success) {
    console.error(`Set these before running setup:\n${input.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n')}`);
    process.exitCode = 1;
    return;
  }
  const { INITIAL_ADMIN_EMAIL: email, INITIAL_ADMIN_PASSWORD: plain, INITIAL_ADMIN_PHONE } = input.data;
  // The environment password may linger in files or shell history, so it only works until first login.
  await UserModel.create({ name: 'Store Admin', email, phone: INITIAL_ADMIN_PHONE, role: 'ADMIN', passwordHash: await hashPassword(plain), mustChangePassword: true });
  console.info('Admin account created. You will be asked to choose a new password at first login.');
}
await run().finally(() => mongoose.disconnect());
