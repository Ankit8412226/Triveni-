'use client';
import { Download } from 'lucide-react';
import Link from 'next/link';
import { ORDER_STATUSES, type OrderDto, type OrderStatus } from '@apna-mart/shared-types';
import { ORDER_STATUS_LABELS, istDateKey } from '@apna-mart/shared-utils';
import { orderColumns } from '@/components/order-columns';
import { OrderActions } from '@/components/order-actions';
import { Button, Input, SearchInput, Tabs } from '@/components/ui/controls';
import { Card, DataTable, Empty, Loaded, PageHeader, Pager } from '@/components/ui/display';
import { download } from '@/lib/api';
import { useAction, useFilters, useOrderCounts, usePage, useSearchFilter } from '@/lib/hooks';

type Tab = 'ALL' | 'CANCEL_REQUESTS' | OrderStatus;

export default function OrdersPage() {
  const f = useFilters();
  const [q, setQ] = useSearchFilter(f);
  const counts = useOrderCounts();
  const cancel = f.get('cancel');
  const status = f.get('status');
  const filter = { status, q: f.get('q'), from: f.get('from'), to: f.get('to'), cancellationRequested: cancel };
  const orders = usePage<OrderDto>('orders', '/admin/orders', { ...filter, page: f.page, limit: 20 }, { refetchInterval: 20_000 });
  const exporting = useAction(() => download('/admin/orders/export', `apna-mart-orders-${istDateKey()}.csv`, filter), { success: 'Orders downloaded' });
  const c = counts.data?.counts ?? {};
  const tab: Tab = cancel ? 'CANCEL_REQUESTS' : ((status as OrderStatus | undefined) ?? 'ALL');
  return (
    <>
      <PageHeader title="Orders" description="New orders appear here on their own"><Button variant="outline" loading={exporting.isPending} onClick={() => exporting.mutate()}>{!exporting.isPending && <Download />}Export CSV</Button></PageHeader>
      <Tabs<Tab> label="Filter by status" value={tab} onChange={(v) => f.set({ status: v === 'ALL' || v === 'CANCEL_REQUESTS' ? undefined : v, cancel: v === 'CANCEL_REQUESTS' ? 'true' : undefined })}
        items={[{ value: 'ALL', label: 'All' }, ...ORDER_STATUSES.map((s) => ({ value: s as Tab, label: s === 'PLACED' ? 'New' : ORDER_STATUS_LABELS[s], count: ['DELIVERED', 'CANCELLED', 'REJECTED'].includes(s) ? undefined : c[s], alert: s === 'PLACED' || s === 'DELIVERY_FAILED' })), { value: 'CANCEL_REQUESTS', label: 'Cancellation requests', count: counts.data?.cancellationRequests, alert: true }]} />
      <Card className="mt-4 p-0">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-4">
          <SearchInput className="min-w-56 flex-1" placeholder="Search order, name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
          <Input type="date" aria-label="From date" className="w-auto" value={f.get('from') ?? ''} max={f.get('to')} onChange={(e) => f.set({ from: e.target.value })} /><Input type="date" aria-label="To date" className="w-auto" value={f.get('to') ?? ''} min={f.get('from')} onChange={(e) => f.set({ to: e.target.value })} />
          {(filter.q || filter.from || filter.to) && <Button variant="ghost" size="sm" onClick={() => { setQ(''); f.set({ q: undefined, from: undefined, to: undefined }); }}>Clear</Button>}
        </div>
        <Loaded query={orders}>{(p) => p.data.length ? <><DataTable stale={orders.isPlaceholderData} rows={p.data} columns={[...orderColumns, { header: '', cell: (o) => <div className="flex justify-end gap-2"><OrderActions order={o} compact /><Button size="sm" variant="outline" asChild><Link href={`/orders/${o.id}`}>View</Link></Button></div> }]} /><Pager p={p.pagination} onPage={(n) => f.set({ page: String(n) })} /></> : <Empty title="No orders here" text="Try another tab or clear the filters." />}</Loaded>
      </Card>
    </>
  );
}
