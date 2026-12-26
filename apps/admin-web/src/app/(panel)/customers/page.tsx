'use client';
import { Users } from 'lucide-react';
import Link from 'next/link';
import type { CustomerSummaryDto } from '@apna-mart/shared-types';
import { formatDateTime, formatPaise } from '@apna-mart/shared-utils';
import { Button, SearchInput, Select } from '@/components/ui/controls';
import { Badge, Card, DataTable, Empty, Loaded, PageHeader, Pager, StatusBadge } from '@/components/ui/display';
import { useFilters, usePage, useSearchFilter } from '@/lib/hooks';

export default function CustomersPage() {
  const f = useFilters();
  const [q, setQ] = useSearchFilter(f);
  const query = usePage<CustomerSummaryDto>('customers', '/admin/customers', { q: f.get('q'), isActive: f.get('active'), hasActiveOrder: f.get('ordering'), page: f.page, limit: 20 }, { refetchInterval: 20_000 });
  return (
    <>
      <PageHeader title="Customers" description="People who registered in the app" />
      <Card className="p-0">
        <div className="flex flex-wrap gap-2 border-b border-line p-4"><SearchInput className="min-w-56 flex-1" placeholder="Search name or phone" value={q} onChange={(e) => setQ(e.target.value)} /><Select aria-label="Status" className="w-auto" value={f.get('ordering') ? 'ordering' : f.get('active') ?? ''} onChange={(e) => f.set(e.target.value === 'ordering' ? { ordering: 'true', active: undefined } : { ordering: undefined, active: e.target.value })}><option value="">Everyone</option><option value="ordering">Order in progress</option><option value="true">Active</option><option value="false">Blocked</option></Select></div>
        <Loaded query={query}>{(p) => p.data.length ? <><DataTable stale={query.isPlaceholderData} rows={p.data} columns={[
          { header: 'Customer', lead: true, cell: (c) => <div><Link href={`/customers/${c.id}`} className="font-medium text-primary hover:underline">{c.name}</Link><p className="text-xs text-muted">{c.phone}</p></div> },
          { header: 'Latest order', cell: (c) => c.latestOrder ? <Link href={`/orders/${c.latestOrder.id}`} className="inline-flex flex-col items-start gap-1 max-md:items-end"><StatusBadge status={c.latestOrder.status} /><span className="text-xs text-muted">{c.latestOrder.orderNumber}</span></Link> : <span className="text-muted">No orders yet</span> }, { header: 'In progress', cell: (c) => c.activeOrders }, { header: 'Delivered', cell: (c) => c.deliveredOrders }, { header: 'Total bought', cell: (c) => formatPaise(c.deliveredValueInPaise) }, { header: 'Joined', cell: (c) => formatDateTime(c.createdAt) },
          { header: 'Status', cell: (c) => c.deletionRequestedAt ? <Badge tone="yellow">Wants deletion</Badge> : <Badge tone={c.isActive ? 'green' : 'red'}>{c.isActive ? 'Active' : 'Blocked'}</Badge> },
          { header: '', cell: (c) => <div className="flex justify-end"><Button size="sm" variant="outline" asChild><Link href={`/customers/${c.id}`}>View</Link></Button></div> },
        ]} /><Pager p={p.pagination} onPage={(n) => f.set({ page: String(n) })} /></> : <Empty icon={Users} title="No customers found" text="Customers appear here after they register in the app." />}</Loaded>
      </Card>
    </>
  );
}
