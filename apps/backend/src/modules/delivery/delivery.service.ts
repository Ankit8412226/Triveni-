import { Types } from 'mongoose';
import type { CollectionsDto, DeliveryDashboardDto } from '@apna-mart/shared-types';
import { STORE_TIMEZONE, istDateKey } from '@apna-mart/shared-utils';
import type { AuthUser } from '../../middleware/auth';
import { badRequest, notFound } from '../../utils/errors';
import { dayRange } from '../../utils/helpers';
import { OrderModel, OrderStatusHistoryModel } from '../orders/order.model';
import { orderDetails, transition } from '../orders/order.service';

const today = () => dayRange(istDateKey(), istDateKey())!;
const own = (rider: string) => ({ deliveryPersonId: new Types.ObjectId(rider) });

export async function dashboard(rider: string): Promise<DeliveryDashboardDto> {
  const mine = own(rider);
  const day = today();
  const [assignedToday, pendingPickups, activeDeliveries, completedToday, failedToday, cod] = await Promise.all([
    OrderModel.countDocuments({ ...mine, assignedAt: day }), OrderModel.countDocuments({ ...mine, status: 'ASSIGNED' }), OrderModel.countDocuments({ ...mine, status: 'OUT_FOR_DELIVERY' }),
    OrderModel.countDocuments({ ...mine, status: 'DELIVERED', deliveredAt: day }),
    // Counted from history so an order that failed and was retried today still shows.
    OrderStatusHistoryModel.countDocuments({ newStatus: 'DELIVERY_FAILED', updatedBy: rider, createdAt: day }), collections(rider, istDateKey(), istDateKey()),
  ]);
  return { assignedToday, pendingPickups, activeDeliveries, completedToday, failedToday, codTodayInPaise: cod.totalInPaise };
}

export async function collections(rider: string, from?: string, to?: string): Promise<CollectionsDto> {
  const range = dayRange(from, to);
  const rows = await OrderModel.aggregate<{ _id: string; orders: number; amount: number }>([
    { $match: { ...own(rider), paymentStatus: 'COLLECTED', ...(range && { collectedAt: range }) } },
    { $group: { _id: { $dateToString: { date: '$collectedAt', format: '%Y-%m-%d', timezone: STORE_TIMEZONE } }, orders: { $sum: 1 }, amount: { $sum: '$collectedAmountInPaise' } } }, { $sort: { _id: -1 } },
  ]);
  return { days: rows.map((r) => ({ date: r._id, orders: r.orders, amountInPaise: r.amount })), totalInPaise: rows.reduce((n, r) => n + r.amount, 0), totalOrders: rows.reduce((n, r) => n + r.orders, 0) };
}

export const riderOrder = (id: string, rider: string) => orderDetails({ _id: id, ...own(rider) });

export async function pickup(id: string, rider: AuthUser) {
  await transition(id, 'OUT_FOR_DELIVERY', rider, { scope: own(rider.id), set: { pickedUpAt: new Date() } });
  return riderOrder(id, rider.id);
}
/** Cash and delivery are one write: an order can never be delivered but unpaid, or paid but undelivered. */
export async function deliver(id: string, rider: AuthUser, collected: number) {
  const o = await OrderModel.findOne({ _id: id, ...own(rider.id) }).select('totalAmountInPaise status').lean();
  if (!o) throw notFound('Order');
  if (o.status === 'OUT_FOR_DELIVERY' && collected !== o.totalAmountInPaise) throw badRequest('WRONG_AMOUNT', 'The collected amount must equal the order total', { totalAmountInPaise: o.totalAmountInPaise });
  const now = new Date();
  await transition(id, 'DELIVERED', rider, { scope: own(rider.id), set: { deliveredAt: now, paymentStatus: 'COLLECTED', collectedAt: now, collectedAmountInPaise: collected, collectedBy: rider.id } });
  return riderOrder(id, rider.id);
}
export async function fail(id: string, rider: AuthUser, reason: string) {
  await transition(id, 'DELIVERY_FAILED', rider, { scope: own(rider.id), reason, set: { failureReason: reason, failedAt: new Date() } });
  return riderOrder(id, rider.id);
}
