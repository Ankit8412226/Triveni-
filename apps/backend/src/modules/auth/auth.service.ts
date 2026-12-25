import { createHmac, randomBytes, randomInt, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { Role, SessionDto } from '@apna-mart/shared-types';
import type { Types } from 'mongoose';
import { durationMs, env } from '../../config/env';
import { conflict, isDuplicateKey, unauthorized, badRequest } from '../../utils/errors';
import { DeviceTokenModel } from '../notifications/notification.model';
import { UserModel, toUserDto, type User } from '../users/user.model';
import { RefreshTokenModel } from './refresh-token.model';

const COST = env.NODE_ENV === 'test' ? 4 : 12;
export const hashPassword = (plain: string) => bcrypt.hash(plain, COST);
// Compared when the account does not exist, so response time does not reveal which numbers are registered.
const DUMMY_HASH = bcrypt.hashSync(randomUUID(), COST);

/** Easy to read out over the phone: no look-alike characters. */
export function temporaryPassword(): string {
  const letters = 'abcdefghjkmnpqrstuvwxyz';
  const pick = (set: string, n: number) => Array.from({ length: n }, () => set[randomInt(set.length)]).join('');
  return `${pick(letters, 5)}-${pick('23456789', 5)}`;
}

/** A lost response must not log a phone out, so a just-rotated token still works briefly. */
const ROTATION_GRACE_MS = 30_000;
const hashToken = (t: string) => createHmac('sha256', env.JWT_REFRESH_SECRET).update(t).digest('hex');

export async function createSession(user: User & { _id: Types.ObjectId }, familyId: string = randomUUID()): Promise<SessionDto> {
  const refreshToken = randomBytes(48).toString('base64url');
  await RefreshTokenModel.create({ userId: user._id, tokenHash: hashToken(refreshToken), familyId, expiresAt: new Date(Date.now() + durationMs(env.JWT_REFRESH_EXPIRY)) });
  const accessToken = jwt.sign({ role: user.role }, env.JWT_ACCESS_SECRET, { subject: String(user._id), issuer: 'apna-mart', algorithm: 'HS256', expiresIn: env.JWT_ACCESS_EXPIRY as SignOptions['expiresIn'] });
  return { user: toUserDto(user), accessToken, refreshToken };
}

export async function register(input: { name: string; phone: string; password: string; promoOptIn: boolean }): Promise<SessionDto> {
  try {
    const user = await UserModel.create({ name: input.name, phone: input.phone, promoOptIn: input.promoOptIn, passwordHash: await hashPassword(input.password), role: 'CUSTOMER' });
    return await createSession(user.toObject());
  } catch (e) {
    if (isDuplicateKey(e, 'phone')) throw conflict('PHONE_TAKEN', 'This mobile number is already registered. Please log in.');
    throw e;
  }
}

export async function login(by: { phone: string } | { email: string }, password: string, role: Role): Promise<SessionDto> {
  const user = await UserModel.findOne({ ...by, role }).select('+passwordHash').lean();
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw unauthorized('Those login details are not correct', 'INVALID_CREDENTIALS');
  if (!user.isActive) throw unauthorized('This account is not active. Please contact the store.', 'ACCOUNT_INACTIVE');
  return createSession(user);
}

export async function refresh(token: string): Promise<SessionDto> {
  const expired = () => unauthorized('Please log in again', 'SESSION_EXPIRED');
  const tokenHash = hashToken(token);
  const now = new Date();
  let stored = await RefreshTokenModel.findOneAndUpdate({ tokenHash, revokedAt: null, expiresAt: { $gt: now } }, { revokedAt: now, revokedReason: 'ROTATED' }).lean();
  if (!stored) {
    stored = await RefreshTokenModel.findOne({ tokenHash, expiresAt: { $gt: now } }).lean();
    if (!stored || stored.revokedReason !== 'ROTATED') throw expired();
    if (now.getTime() - stored.revokedAt!.getTime() > ROTATION_GRACE_MS) {
      // An old token came back: someone copied it. End every session from that login.
      await RefreshTokenModel.updateMany({ familyId: stored.familyId }, { revokedAt: now, revokedReason: 'SECURITY' });
      throw expired();
    }
    // Inside the grace window, but the family may have been logged out since.
    if (await RefreshTokenModel.exists({ familyId: stored.familyId, revokedReason: { $in: ['LOGOUT', 'SECURITY'] } })) throw expired();
  }
  const user = await UserModel.findById(stored.userId).lean();
  if (!user?.isActive) throw expired();
  return createSession(user, stored.familyId);
}

export async function logout(token: string | undefined, pushToken?: string): Promise<void> {
  if (!token) return;
  const stored = await RefreshTokenModel.findOne({ tokenHash: hashToken(token) }).lean();
  if (!stored) return;
  await RefreshTokenModel.updateMany({ familyId: stored.familyId }, { revokedAt: new Date(), revokedReason: 'LOGOUT' });
  if (pushToken) await DeviceTokenModel.deleteOne({ token: pushToken, userId: stored.userId });
}

/** Signs the account out everywhere, including access tokens that have not expired yet. */
export async function revokeAllSessions(userId: string | Types.ObjectId): Promise<void> {
  const now = new Date();
  await UserModel.updateOne({ _id: userId }, { sessionsValidFrom: now });
  await RefreshTokenModel.updateMany({ userId, revokedReason: { $nin: ['LOGOUT', 'SECURITY'] } }, { revokedAt: now, revokedReason: 'SECURITY' });
}

export async function changePassword(userId: string, current: string, next: string): Promise<SessionDto> {
  const user = await UserModel.findById(userId).select('+passwordHash').lean();
  if (!user || !(await bcrypt.compare(current, user.passwordHash ?? DUMMY_HASH))) throw badRequest('WRONG_PASSWORD', 'Your current password is not correct');
  if (current === next) throw badRequest('SAME_PASSWORD', 'Choose a password different from the current one');
  await revokeAllSessions(userId);
  const updated = await UserModel.findByIdAndUpdate(userId, { passwordHash: await hashPassword(next), mustChangePassword: false }, { returnDocument: 'after' }).lean();
  return createSession(updated!);
}

export async function resetToTemporaryPassword(userId: string | Types.ObjectId): Promise<string> {
  const plain = temporaryPassword();
  await UserModel.updateOne({ _id: userId }, { passwordHash: await hashPassword(plain), mustChangePassword: true });
  await revokeAllSessions(userId);
  return plain;
}
