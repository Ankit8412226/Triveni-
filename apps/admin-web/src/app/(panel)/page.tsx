'use client';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { ORDER_STATUSES, type DashboardSummaryDto, type OrderDto, type OrderStatus, type PopularProductDto, type TrendPoint } from '@apna-mart/shared-types';
import { ORDER_STATUS_LABELS, addDays, formatDateTime, formatPaise, istDateKey } from '@apna-mart/shared-utils';
import { ChartCard } from '@/components/charts';
import { Button, Input, Select, Tabs } from '@/components/ui/controls';
import { Card, Empty, Loaded, PageHeader, Skeleton, StatusBadge } from '@/components/ui/display';
import { api } from '@/lib/api';
import { useFilters, useOrderCounts, usePage } from '@/lib/hooks';
import { compact } from '@/lib/utils';

const LIVE: OrderStatus[] = ['PLACED', 'ACCEPTED', 'PREPARING', 'READY_FOR_DELIVERY', 'ASSIGNED', 'OUT_FOR_DELIVERY', 'DELIVERY_FAILED'];
const Tile = ({ label, value, big }: { label: string; value: string | number; big?: boolean }) => <Card className="p-4"><p className="text-sm text-muted">{label}</p><p className={big ? 'mt-1 text-3xl font-semibold' : 'mt-1 text-2xl font-semibold'}>{value}</p></Card>;
type Interval = 'day' | 'week' | 'month';

export default function DashboardPage() {
  const f = useFilters();
  const today = istDateKey();
  const range = f.get('range') ?? '30';
  const to = (range === 'custom' && f.get('to')) || today;
  const from = (range === 'custom' && f.get('from')) || addDays(today, -(Number(range === 'custom' ? 30 : range) - 1));
  const interval = (f.get('interval') ?? 'day') as Interval;
  const q = { from, to };
  const get = <T,>(key: string, path: string, extra = {}) => ({ queryKey: ['summary', key, q, extra], queryFn: () => api.get<T>(`/admin/dashboard/${path}`, { ...q, ...extra }), refetchInterval: 60_000 });
  const summary = useQuery(get<DashboardSummaryDto>('totals', 'summary'));
  const trend = useQuery(get<TrendPoint[]>('trend', 'order-trends', { interval }));
  const popular = useQuery(get<PopularProductDto[]>('popular', 'popular-products'));
  const counts = useOrderCounts();
  const recent = usePage<OrderDto>('orders', '/admin/orders', { limit: 6 });
  const label = (d: string) => (interval === 'month' ? new Date(d).toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }) : new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }));
  const chartSkeleton = <Skeleton className="h-80" />;

  return (
    <>
      <PageHeader title="Dashboard" description="Live numbers from your store" />
      <Loaded query={summary} skeleton={<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div>}>{(s) => (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile big label="Orders today" value={s.todayOrders} /><Tile big label="Delivered sales today" value={formatPaise(s.todaySalesInPaise)} /><Tile big label="Cash collected today" value={formatPaise(s.todayCodInPaise)} /><Tile big label="Delivered sales this month" value={formatPaise(s.monthSalesInPaise)} />
          <Tile label="Customers" value={s.totalCustomers} /><Tile label="Active products" value={s.activeProducts} /><Tile label="Active categories" value={s.activeCategories} />
          <Link href="/orders?cancel=true" className="rounded-2xl"><Card className="h-full p-4 hover:border-primary"><p className="text-sm text-muted">Cancellation requests</p><p className="mt-1 flex items-center text-2xl font-semibold">{s.pendingCancellationRequests}<ChevronRight className="ml-auto size-5 text-muted" /></p></Card></Link>
        </div>
      )}</Loaded>

      <h2 className="mb-3 mt-8 text-lg font-semibold">Orders in progress now</h2>
      <Loaded query={counts} skeleton={<Skeleton className="h-24" />}>{({ counts: c }) => (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">{LIVE.map((s) => <Link key={s} href={`/orders?status=${s}`} className="rounded-2xl"><Card className="h-full p-4 hover:border-primary"><p className="text-2xl font-semibold">{c[s] ?? 0}</p><p className="text-sm text-muted">{s === 'PLACED' ? 'New' : ORDER_STATUS_LABELS[s]}</p></Card></Link>)}</div>
      )}</Loaded>

      <div className="mb-3 mt-8 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">Reports</h2>
        <Select aria-label="Date range" className="w-auto" value={range} onChange={(e) => f.set({ range: e.target.value, ...(e.target.value === 'custom' ? { from, to } : { from: undefined, to: undefined }) })}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last 12 months</option><option value="custom">Choose dates</option></Select>
        {range === 'custom' && <><Input aria-label="From" type="date" className="w-auto" max={to} value={from} onChange={(e) => e.target.value && f.set({ from: e.target.value })} /><Input aria-label="To" type="date" className="w-auto" min={from} max={today} value={to} onChange={(e) => e.target.value && f.set({ to: e.target.value })} /></>}
        <Tabs<Interval> label="Group by" value={interval} onChange={(v) => f.set({ interval: v })} items={[{ value: 'day', label: 'Daily' }, { value: 'week', label: 'Weekly' }, { value: 'month', label: 'Monthly' }]} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Loaded query={trend} skeleton={chartSkeleton}>{(t) => <ChartCard kind="line" title="Orders placed" subtitle={`${t.reduce((n, p) => n + p.orders, 0)} orders in this period`} valueName="orders" format={String} data={t.map((p) => ({ label: label(p.date), value: p.orders }))} emptyText="No orders were placed in this period." />}</Loaded>
        <Loaded query={trend} skeleton={chartSkeleton}>{(t) => <ChartCard kind="column" title="Delivered sales" subtitle={`${formatPaise(t.reduce((n, p) => n + p.salesInPaise, 0))} in this period`} valueName="sales" format={formatPaise} axis={(n) => `₹${compact(n / 100)}`} data={t.map((p) => ({ label: label(p.date), value: p.salesInPaise }))} emptyText="Sales appear once orders are delivered." />}</Loaded>
        <Loaded query={summary} skeleton={chartSkeleton}>{(s) => <ChartCard kind="bar" title="Orders by status" subtitle="Orders placed in this period" valueName="orders" format={String} data={ORDER_STATUSES.map((x) => ({ label: ORDER_STATUS_LABELS[x], value: s.statusCounts[x] }))} emptyText="No orders were placed in this period." />}</Loaded>
        <Loaded query={popular} skeleton={chartSkeleton}>{(p) => <ChartCard kind="bar" title="Top-selling products" subtitle="Units delivered in this period" valueName="units" format={String} data={p.map((x) => ({ label: x.name, value: x.quantity }))} emptyText="Best sellers appear once orders are delivered." />}</Loaded>
      </div>

      <Card className="mt-4 p-0">
        <div className="flex items-center justify-between p-5 pb-3"><h2 className="font-semibold">Recent orders</h2><Button variant="ghost" size="sm" asChild><Link href="/orders">View all<ChevronRight /></Link></Button></div>
        <Loaded query={recent}>{({ data }) => data.length ? <ul className="divide-y divide-line border-t border-line">{data.map((o) => <li key={o.id}><Link href={`/orders/${o.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm hover:bg-slate-50"><span className="font-medium">{o.orderNumber}</span><span className="text-muted">{o.deliveryAddress.fullName}</span><span className="hidden text-muted sm:inline">{formatDateTime(o.createdAt)}</span><span className="ml-auto font-medium">{formatPaise(o.totalAmountInPaise)}</span><StatusBadge status={o.status} /></Link></li>)}</ul> : <Empty title="No orders yet" text="Orders from the customer app will appear here." />}</Loaded>
      </Card>
    </>
  );
}
