import { Schema, model, type HydratedDocument, type InferSchemaType } from 'mongoose';
import { ROLES, type UserDto } from '@apna-mart/shared-types';
import { iso } from '../../utils/helpers';

const schema = new Schema({
  name: { type: String, required: true, trim: true },
  phone: { type: String, required: true, unique: true },
  email: { type: String, lowercase: true, trim: true },
  passwordHash: { type: String, select: false },
  role: { type: String, enum: ROLES, required: true },
  isActive: { type: Boolean, default: true, required: true },
  mustChangePassword: { type: Boolean, default: false, required: true },
  /** Access tokens issued before this moment are refused (password change, deactivation). */
  sessionsValidFrom: Date,
  promoOptIn: { type: Boolean, default: false, required: true },
  deletionRequestedAt: Date,
  deletedAt: Date,
}, { timestamps: true });
schema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });
schema.index({ role: 1, createdAt: -1 });
// Two concurrent "create delivery person" requests cannot both succeed: the store has exactly one.
schema.index({ role: 1 }, { unique: true, partialFilterExpression: { role: 'DELIVERY_PERSON' }, name: 'single_delivery_person' });

export type User = InferSchemaType<typeof schema>;
export type UserDoc = HydratedDocument<User>;
export const UserModel = model('User', schema);

export const toUserDto = (u: User & { _id: unknown }): UserDto => ({
  id: String(u._id), name: u.name, phone: u.phone, email: u.email ?? undefined, role: u.role, isActive: u.isActive,
  mustChangePassword: u.mustChangePassword, promoOptIn: u.promoOptIn, deletionRequestedAt: iso(u.deletionRequestedAt), createdAt: iso(u.createdAt)!,
});
