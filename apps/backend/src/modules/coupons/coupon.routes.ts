import { couponBody, couponCheckBody, couponListQuery, idParams, statusBody } from '@apna-mart/validation';
import { ApiModule } from '../../utils/api-module';
import { conflict, isDuplicateKey, notFound } from '../../utils/errors';
import { audit } from '../audit/audit.model';
import { OrderModel } from '../orders/order.model';
import { CouponModel, toAdminCouponDto } from './coupon.model';
import { findCoupon, listCoupons } from './coupon.service';

export const couponModule = new ApiModule('/coupons', 'Coupons')
  .route('get', '', { summary: 'Coupons running now', access: 'public', query: couponListQuery }, ({ query }) => listCoupons(undefined, query.id))
  .route('get', '/mine', { summary: 'Running coupons this customer can still use', access: 'CUSTOMER', query: couponListQuery }, ({ user, query }) => listCoupons(user.id, query.id))
  .route('post', '/check', { summary: 'Look up a typed code. Personal limits are checked at checkout', access: 'public', body: couponCheckBody }, ({ body }) => findCoupon(body.code));

const takenCode = (e: unknown) => (isDuplicateKey(e, 'code') ? conflict('CODE_TAKEN', 'This code exists already, or was used before. Choose another one.') : e);

export const adminCouponModule = new ApiModule('/admin/coupons', 'Admin: coupons')
  .route('get', '', { summary: 'All coupons with their use', access: 'ADMIN' }, async () => {
    const [rows, given] = await Promise.all([
      CouponModel.find({ archivedAt: null }).sort({ createdAt: -1 }).lean(),
      OrderModel.aggregate<{ _id: unknown; paise: number }>([{ $match: { couponId: { $ne: null }, status: { $nin: ['CANCELLED', 'REJECTED'] } } }, { $group: { _id: '$couponId', paise: { $sum: '$discountInPaise' } } }]),
    ]);
    const total = new Map(given.map((g) => [String(g._id), g.paise]));
    return rows.map((c) => toAdminCouponDto(c, total.get(String(c._id))));
  })
  .route('post', '', { summary: 'Create a coupon', access: 'ADMIN', body: couponBody, status: 201 }, async ({ user, body }) => {
    const c = await CouponModel.create(body).catch((e: unknown) => { throw takenCode(e); });
    await audit(user.id, 'CREATE', 'coupon', c._id);
    return toAdminCouponDto(c.toObject());
  })
  .route('put', '/:id', { summary: 'Change a coupon. Orders already placed keep their discount', access: 'ADMIN', params: idParams, body: couponBody }, async ({ user, params, body }) => {
    const c = await CouponModel.findOne({ _id: params.id, archivedAt: null });
    if (!c) throw notFound('Coupon');
    c.set({ ...body, description: body.description, startDate: body.startDate ?? undefined, endDate: body.endDate ?? undefined });
    await c.save().catch((e: unknown) => { throw takenCode(e); });
    await audit(user.id, 'UPDATE', 'coupon', params.id);
    return toAdminCouponDto(c.toObject());
  })
  .route('patch', '/:id/status', { summary: 'Switch a coupon on or off', access: 'ADMIN', params: idParams, body: statusBody }, async ({ user, params, body }) => {
    const c = await CouponModel.findOneAndUpdate({ _id: params.id, archivedAt: null }, body, { returnDocument: 'after' }).lean();
    if (!c) throw notFound('Coupon');
    await audit(user.id, body.isActive ? 'ACTIVATE' : 'DEACTIVATE', 'coupon', params.id);
    return toAdminCouponDto(c);
  })
  .route('delete', '/:id', { summary: 'Archive a coupon', access: 'ADMIN', params: idParams }, async ({ user, params }) => {
    const c = await CouponModel.findOneAndUpdate({ _id: params.id, archivedAt: null }, { archivedAt: new Date(), isActive: false }).lean();
    if (!c) throw notFound('Coupon');
    await audit(user.id, 'ARCHIVE', 'coupon', params.id);
  });
