import { Schema, model, type InferSchemaType } from 'mongoose';
import { COUPON_TYPES, type AdminCouponDto, type CouponDto } from '@apna-mart/shared-types';
import { iso } from '../../utils/helpers';

const count = (value: number) => ({ type: Number, default: value, min: 0, required: true, validate: Number.isInteger }) as const;
const schema = new Schema({
  code: { type: String, required: true, unique: true }, title: { type: String, required: true }, description: String,
  type: { type: String, enum: COUPON_TYPES, required: true },
  /** Paise for FLAT, percent for PERCENT, 0 for FREE_DELIVERY. */
  value: count(0), maxDiscountInPaise: count(0), minimumOrderInPaise: count(0),
  firstOrderOnly: { type: Boolean, default: false, required: true }, perCustomerLimit: count(1), totalLimit: count(0),
  /** Orders holding this coupon. Goes down again when one is cancelled or rejected. */
  usedCount: count(0),
  /** Shown to everyone in the app. A hidden coupon works only for people who were given the code. */
  isPublic: { type: Boolean, default: true, required: true }, isActive: { type: Boolean, default: true, required: true },
  startDate: Date, endDate: Date, archivedAt: Date,
}, { timestamps: true });
export type Coupon = InferSchemaType<typeof schema>;
export const CouponModel = model('Coupon', schema);

export const toCouponDto = (c: Coupon & { _id: unknown }): CouponDto => ({
  id: String(c._id), code: c.code, title: c.title, description: c.description ?? undefined, type: c.type, value: c.value, maxDiscountInPaise: c.maxDiscountInPaise,
  minimumOrderInPaise: c.minimumOrderInPaise, firstOrderOnly: c.firstOrderOnly, perCustomerLimit: c.perCustomerLimit, endDate: iso(c.endDate),
});
export const toAdminCouponDto = (c: Coupon & { _id: unknown }, discountGivenInPaise = 0): AdminCouponDto => ({
  ...toCouponDto(c), totalLimit: c.totalLimit, usedCount: c.usedCount, discountGivenInPaise, isPublic: c.isPublic, isActive: c.isActive, startDate: iso(c.startDate), createdAt: iso(c.createdAt)!,
});
