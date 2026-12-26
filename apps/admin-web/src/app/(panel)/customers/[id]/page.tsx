'use client';
import { useQuery } from '@tanstack/react-query';
import { Ban, CircleCheck, Copy, KeyRound, Phone, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import type { AddressDto, CustomerSummaryDto, OrderDto } from '@apna-mart/shared-types';
import { ACTIVE_STATUSES, formatDateTime, formatPaise } from '@apna-mart/shared-utils';
import { Button } from '@/components/ui/controls';
import { Confirm, Dialog } from '@/components/ui/dialog';
import { Badge, Card, DataTable, Empty, Loaded, Pager } from '@/components/ui/display';
import { api } from '@/lib/api';
import { useAction, useFilters, usePage } from '@/lib/hooks';
import { OrderTracker } from '@/components/order-tracker';
import { orderColumns } from '@/components/order-columns';

export default function CustomerPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const f = useFilters();
  const [ask, setAsk] = useState<'status' | 'reset' | 'request' | 'erase' | null>(null);
  const [temporary, setTemporary] = useState('');
  const query = useQuery({ queryKey: ['customer', id], queryFn: () => api.get<CustomerSummaryDto & { addresses: AddressDto[] }>(`/admin/customers/${id}`) });
  const orders = usePage<OrderDto>('orders', `/admin/customers/${id}/orders`, { page: f.page, limit: 10 }, { refetchInterval: 15_000 });
  const close = () => setAsk(null);
  const refresh = ['customer', 'customers'];
  const status = useAction((isActive: boolean) => api.patch(`/admin/customers/${id}/status`, { isActive }), { success: 'Customer updated', refresh, onDone: close });
  const reset = useAction(() => api.post<{ temporaryPassword: string }>(`/admin/customers/${id}/reset-password`), { refresh, onDone: (r) => { close(); setTemporary(r.temporaryPassword); } });
  const request = useAction(() => api.post(`/admin/customers/${id}/deletion-request`), { success: 'Request recorded', refresh, onDone: close });
  const erase = useAction(() => api.delete(`/admin/customers/${id}`), { success: 'Personal data erased', refresh: ['customers'], onDone: () => router.replace('/customers') });
  return (
    <Loaded query={query}>{(c) => (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-auto"><h1 className="flex items-center gap-3 text-2xl font-semibold">{c.name}<Badge tone={c.isActive ? 'green' : 'red'}>{c.isActive ? 'Active' : 'Blocked'}</Badge></h1><p className="text-sm text-muted">Joined {formatDateTime(c.createdAt)}</p></div>
          <Button variant="outline" asChild><a href={`tel:+91${c.phone}`}><Phone />{c.phone}</a></Button><Button variant="outline" onClick={() => setAsk('reset')}><KeyRound />Reset password</Button>
          <Button variant={c.isActive ? 'dangerOutline' : 'outline'} onClick={() => setAsk('status')}>{c.isActive ? <Ban /> : <CircleCheck />}{c.isActive ? 'Block' : 'Unblock'}</Button>
          {!c.deletionRequestedAt && <Button variant="ghost" onClick={() => setAsk('request')}><Trash2 />Deletion request</Button>}
        </div>
        {c.deletionRequestedAt && <Card className="flex flex-wrap items-center gap-3 border-amber-300 bg-amber-50"><p className="mr-auto text-sm"><strong>This customer asked for their account to be deleted</strong> on {formatDateTime(c.deletionRequestedAt)}.</p><Button size="sm" variant="danger" onClick={() => setAsk('erase')}><Trash2 />Erase personal data</Button></Card>}
        <div className="grid grid-cols-3 gap-3">{[['Active orders', c.activeOrders], ['Delivered orders', c.deliveredOrders], ['Total bought', formatPaise(c.deliveredValueInPaise)]].map(([k, v]) => <Card key={k} className="p-4"><p className="text-sm text-muted">{k}</p><p className="mt-1 text-xl font-semibold">{v}</p></Card>)}</div>
        {orders.data?.data.filter((o) => ACTIVE_STATUSES.includes(o.status) || o.status === 'DELIVERY_FAILED').map((o) => <Card key={o.id}><div className="mb-4 flex flex-wrap items-center gap-3"><h2 className="font-semibold">Order in progress</h2><Link href={`/orders/${o.id}`} className="text-sm font-medium text-primary hover:underline">{o.orderNumber}</Link><span className="ml-auto font-semibold">{formatPaise(o.totalAmountInPaise)}</span></div><OrderTracker order={o} /></Card>)}
        <Card><h2 className="mb-3 font-semibold">Saved addresses</h2>{c.addresses.length ? <ul className="grid gap-3 md:grid-cols-2">{c.addresses.map((a) => <li key={a.id} className="rounded-xl border border-line p-3 text-sm"><p className="font-medium">{a.fullName} <Badge>{{ HOME: 'Home', WORK: 'Work', OTHER: 'Other' }[a.label]}</Badge> {a.isDefault && <Badge tone="green">Default</Badge>}</p><p className="mt-1 text-muted">{[a.houseNumber, a.street, a.locality, a.landmark, a.village, a.city, a.state, a.pincode].filter(Boolean).join(', ')}</p><p className="text-muted">{a.phone}</p></li>)}</ul> : <p className="text-sm text-muted">No addresses saved.</p>}</Card>
        <Card className="p-0"><h2 className="p-5 pb-3 font-semibold">Orders</h2><Loaded query={orders}>{(p) => p.data.length ? <><DataTable rows={p.data} columns={orderColumns.filter((x) => x.header !== 'Customer')} stale={orders.isPlaceholderData} /><Pager p={p.pagination} onPage={(n) => f.set({ page: String(n) })} /></> : <Empty title="No orders yet" />}</Loaded></Card>
        <Confirm open={ask === 'status'} danger={c.isActive} onClose={close} loading={status.isPending} onConfirm={() => status.mutate(!c.isActive)} title={c.isActive ? `Block ${c.name}?` : `Unblock ${c.name}?`} description={c.isActive ? 'They are logged out now and cannot order until unblocked.' : 'They can log in and order again.'} action={c.isActive ? 'Block' : 'Unblock'} />
        <Confirm open={ask === 'request'} onClose={close} loading={request.isPending} onConfirm={() => request.mutate()} title="Did this customer ask you to delete their account?" description="Use this when they asked by phone or email. First call them back on this number to make sure it is really them. Nothing is erased yet." action="Yes, record it" />
        <Confirm open={ask === 'reset'} onClose={close} loading={reset.isPending} onConfirm={() => reset.mutate()} title="Reset this customer's password?" description="First make sure you are really talking to the owner of this number, for example by calling them back on it. They are logged out everywhere and get a temporary password." action="Reset password" />
        <Confirm open={ask === 'erase'} danger onClose={close} loading={erase.isPending} onConfirm={() => erase.mutate()} title="Erase this customer's data?" description="Their name, number, addresses and login are removed for good. Past orders stay in your records." action="Erase for good" />
        <Dialog open={!!temporary} onClose={() => setTemporary('')} title="Temporary password" description="Tell it to the customer now. It is shown only once, and they choose a new one when they log in."><div className="flex items-center justify-between rounded-xl bg-light p-4"><code className="select-all text-xl font-semibold tracking-wider">{temporary}</code><Button variant="outline" size="sm" onClick={() => void navigator.clipboard.writeText(temporary).then(() => toast.success('Copied'), () => toast.error('Select the password and copy it'))}><Copy />Copy</Button></div></Dialog>
      </div>
    )}</Loaded>
  );
}
