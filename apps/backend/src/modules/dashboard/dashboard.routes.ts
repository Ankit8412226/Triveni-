import { z } from 'zod';
import { ORDER_STATUSES, type DashboardSummaryDto, type OrderStatus, type PopularProductDto, type TrendPoint } from '@apna-mart/shared-types';
import { STORE_TIMEZONE, addDays, istDateKey, istMonthStart } from '@apna-mart/shared-utils';
import { dateRangeQuery } from '@apna-mart/validation';
import { ApiModule } from '../../utils/api-module';
import { badRequest } from '../../utils/errors';
import { dayRange } from '../../utils/helpers';
import { CategoryModel } from '../categories/category.model';
import { CancellationRequestModel, OrderModel } from '../orders/order.model';
import { ProductModel } from '../products/product.model';
import { UserModel } from '../users/user.model';

const trendQuery = dateRangeQuery.extend({ interval: z.enum(['day', 'week', 'month']).default('day') });
const range = (q: { from?: string; to?: string }) => {
  const to = q.to ?? istDateKey();
  const from = q.from ?? addDays(to, -29);
  if (from > to) throw badRequest('INVALID_RANGE', 'The start date must be before the end date');
  if (addDays(from, 1100) < to) throw badRequest('INVALID_RANGE', 'Choose a range of three years or less');
  return { from, to, match: dayRange(from, to)! };
};
const sum = async (match: object, field: string) => (await OrderModel.aggregate<{ t: number }>([{ $match: match }, { $group: { _id: null, t: { $sum: field } } }]))[0]?.t ?? 0;

/** Start of the bucket holding a date; weeks start on Monday. */
function bucketOf(date: string, interval: 'day' | 'week' | 'month'): string {
  if (interval === 'month') return `${date.slice(0, 7)}-01`;
  if (interval === 'week') return addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
  return date;
}
/** Orders by the day placed, sales by the day delivered. Quiet days appear as zero rather than vanishing. */
async function trends(q: z.output<typeof trendQuery>): Promise<TrendPoint[]> {
  const { from, to, match } = range(q);
  const byDay = (field: string, extra: object) => OrderModel.aggregate<{ _id: string; n: number; s: number }>([{ $match: { [field]: match, ...extra } }, { $group: { _id: { $dateToString: { date: `$${field}`, format: '%Y-%m-%d', timezone: STORE_TIMEZONE } }, n: { $sum: 1 }, s: { $sum: '$totalAmountInPaise' } } }]);
  const [placed, delivered] = await Promise.all([byDay('createdAt', {}), byDay('deliveredAt', { status: 'DELIVERED' })]);
  const points = new Map<string, TrendPoint>();
  for (let d = from; d <= to; d = addDays(d, 1)) { const k = bucketOf(d, q.interval); if (!points.has(k)) points.set(k, { date: k, orders: 0, salesInPaise: 0 }); }
  for (const r of placed) points.get(bucketOf(r._id, q.interval))!.orders += r.n;
  for (const r of delivered) points.get(bucketOf(r._id, q.interval))!.salesInPaise += r.s;
  return [...points.values()];
}

export const dashboardModule = new ApiModule('/admin/dashboard', 'Admin: dashboard')
  .route('get', '/summary', { summary: 'Key numbers', access: 'ADMIN', query: dateRangeQuery }, async ({ query }): Promise<DashboardSummaryDto> => {
    const { match } = range(query);
    const today = dayRange(istDateKey(), istDateKey())!;
    const [todayOrders, statuses, todaySales, monthSales, todayCod, totalCustomers, activeProducts, activeCategories, rangeSales, pendingCancellationRequests] = await Promise.all([
      OrderModel.countDocuments({ createdAt: today }), OrderModel.aggregate<{ _id: OrderStatus; n: number }>([{ $match: { createdAt: match } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
      sum({ status: 'DELIVERED', deliveredAt: today }, '$totalAmountInPaise'), sum({ status: 'DELIVERED', deliveredAt: { $gte: istMonthStart() } }, '$totalAmountInPaise'), sum({ paymentStatus: 'COLLECTED', collectedAt: today }, '$collectedAmountInPaise'),
      UserModel.countDocuments({ role: 'CUSTOMER', deletedAt: null }), ProductModel.countDocuments({ isActive: true, archivedAt: null }), CategoryModel.countDocuments({ isActive: true, archivedAt: null }),
      sum({ status: 'DELIVERED', deliveredAt: match }, '$totalAmountInPaise'), CancellationRequestModel.countDocuments({ status: 'PENDING' }),
    ]);
    const statusCounts = Object.fromEntries(ORDER_STATUSES.map((s) => [s, statuses.find((x) => x._id === s)?.n ?? 0])) as Record<OrderStatus, number>;
    return { todayOrders, statusCounts, todaySalesInPaise: todaySales, monthSalesInPaise: monthSales, todayCodInPaise: todayCod, totalCustomers, activeProducts, activeCategories, rangeOrders: Object.values(statusCounts).reduce((a, b) => a + b, 0), rangeSalesInPaise: rangeSales, pendingCancellationRequests };
  })
  .route('get', '/sales', { summary: 'Delivered sales over time', access: 'ADMIN', query: trendQuery }, ({ query }) => trends(query))
  .route('get', '/order-trends', { summary: 'Orders over time', access: 'ADMIN', query: trendQuery }, ({ query }) => trends(query))
  .route('get', '/popular-products', { summary: 'Top products by quantity delivered', access: 'ADMIN', query: dateRangeQuery }, async ({ query }): Promise<PopularProductDto[]> =>
    (await OrderModel.aggregate<{ _id: unknown; name: string; q: number; r: number }>([
      { $match: { status: 'DELIVERED', deliveredAt: range(query).match } }, { $sort: { deliveredAt: 1 } }, { $unwind: '$items' },
      { $group: { _id: '$items.productId', name: { $last: '$items.productName' }, q: { $sum: '$items.quantity' }, r: { $sum: '$items.totalPriceInPaise' } } }, { $sort: { q: -1, _id: 1 } }, { $limit: 10 },
    ])).map((p) => ({ productId: String(p._id), name: p.name, quantity: p.q, revenueInPaise: p.r })));
