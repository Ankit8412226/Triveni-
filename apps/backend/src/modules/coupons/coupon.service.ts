import type { ClientSession, QueryFilter } from 'mongoose';
import type { CouponDto } from '@apna-mart/shared-types';
import { couponProblem } from '@apna-mart/shared-utils';
import { badRequest } from '../../utils/errors';
import { OrderModel } from '../orders/order.model';
import { CouponModel, toCouponDto, type Coupon } from './coupon.model';

/** Switched on, inside its dates and not used up. */
export function running(now = new Date()): QueryFilter<Coupon> {
  return { isActive: true, archivedAt: null, $and: [
    { $or: [{ startDate: null }, { startDate: { $lte: now } }] }, { $or: [{ endDate: null }, { endDate: { $gt: now } }] },
    { $or: [{ totalLimit: 0 }, { $expr: { $lt: ['$usedCount', '$totalLimit'] } }] },
  ] };
}
/** Cancelled and rejected orders do not count: the customer got nothing for them. */
const counted = (customerId: string) => ({ customerId, status: { $nin: ['CANCELLED', 'REJECTED'] } }) as const;

type Limits = Pick<CouponDto, 'id' | 'firstOrderOnly' | 'perCustomerLimit'>;
async function customerProblem(c: Limits, userId: string): Promise<string | null> {
  if (c.firstOrderOnly && (await OrderModel.exists(counted(userId)))) return 'This coupon is only for your first order';
  if (c.perCustomerLimit && (await OrderModel.countDocuments({ ...counted(userId), couponId: c.id })) >= c.perCustomerLimit) return c.perCustomerLimit === 1 ? 'You have already used this coupon' : `You have used this coupon ${c.perCustomerLimit} times already`;
  return null;
}

const UNKNOWN = 'This coupon is not valid or has ended';
export async function findCoupon(code: string): Promise<CouponDto> {
  const c = await CouponModel.findOne({ code, ...running() }).lean();
  if (!c) throw badRequest('COUPON_INVALID', UNKNOWN);
  return toCouponDto(c);
}
export async function findUsableCoupon(code: string, userId: string, subtotal: number, delivery: number): Promise<{ coupon?: CouponDto; error?: string }> {
  const c = await CouponModel.findOne({ code, ...running() }).lean();
  if (!c) return { error: UNKNOWN };
  const coupon = toCouponDto(c), error = (await customerProblem(coupon, userId)) ?? couponProblem(coupon, subtotal, delivery);
  return error ? { error } : { coupon };
}
/** Offers for the app. With an account, those the customer can no longer use are left out. */
export async function listCoupons(userId?: string, linked?: string): Promise<CouponDto[]> {
  const rows = (await CouponModel.find({ ...running(), $or: [{ isPublic: true }, ...(linked ? [{ _id: linked }] : [])] }).sort({ minimumOrderInPaise: 1, createdAt: -1 }).limit(50).lean()).map(toCouponDto);
  if (!userId) return rows;
  const problems = await Promise.all(rows.map((c) => customerProblem(c, userId)));
  return rows.filter((_, i) => !problems[i]);
}

/** Counts one use inside the order's transaction, so the last coupon cannot be given twice. */
export async function takeCoupon(id: string, session: ClientSession): Promise<void> {
  const r = await CouponModel.updateOne({ _id: id, ...running() }, { $inc: { usedCount: 1 } }, { session });
  if (!r.modifiedCount) throw badRequest('COUPON_INVALID', UNKNOWN);
}
export async function releaseCoupon(id: unknown, session: ClientSession): Promise<void> {
  await CouponModel.updateOne({ _id: id, usedCount: { $gt: 0 } } as QueryFilter<Coupon>, { $inc: { usedCount: -1 } }, { session });
}
