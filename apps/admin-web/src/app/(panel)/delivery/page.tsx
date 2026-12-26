'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Bike, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import type { CollectionsDto, DeliveryDashboardDto, OrderDto, UserDto } from '@apna-mart/shared-types';
import { formatPaise } from '@apna-mart/shared-utils';
import { createRiderBody, password } from '@apna-mart/validation';
import { DeliveryBoard } from '@/components/delivery-board';
import { orderColumns } from '@/components/order-columns';
import { Button, Field, Input, PasswordInput, Switch, Tabs } from '@/components/ui/controls';
import { Dialog } from '@/components/ui/dialog';
import { Badge, Card, DataTable, Empty, Loaded, PageHeader, Pager } from '@/components/ui/display';
import { api } from '@/lib/api';
import { useAction, useFilters, usePage } from '@/lib/hooks';

type Rider = UserDto & { stats: DeliveryDashboardDto };
type Tab = 'live' | 'pickup' | 'active' | 'DELIVERED' | 'DELIVERY_FAILED' | 'cash';
const editSchema = createRiderBody.extend({ password: z.union([z.literal(''), password]), isActive: z.boolean() });

function RiderForm({ rider, onClose }: { rider?: Rider; onClose: () => void }) {
  const schema = rider ? editSchema : createRiderBody.extend({ isActive: z.boolean() });
  const { register, control, handleSubmit, formState: { errors } } = useForm<z.infer<typeof editSchema>>({ resolver: zodResolver(schema), defaultValues: { name: rider?.name ?? '', phone: rider?.phone ?? '', password: '', isActive: rider?.isActive ?? true } });
  const save = useAction(({ isActive, password: pw, ...v }: z.infer<typeof editSchema>) => (rider ? api.patch('/admin/delivery-person', { ...v, isActive, ...(pw && { password: pw }) }) : api.post('/admin/delivery-person', { ...v, password: pw })), { success: rider ? 'Delivery person updated' : 'Delivery account created', refresh: ['rider'], onDone: onClose });
  return (
    <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate className="space-y-4">
      <Field label="Name" error={errors.name?.message}><Input {...register('name')} /></Field>
      <Field label="Mobile number" hint="Used to log in to the delivery app" error={errors.phone?.message}><Input type="tel" inputMode="numeric" {...register('phone')} /></Field>
      <Field label={rider ? 'New password (leave empty to keep)' : 'Password'} hint={rider ? 'Changing it logs them out' : 'At least 8 characters, with a letter and a number'} error={errors.password?.message}><PasswordInput autoComplete="new-password" {...register('password')} /></Field>
      {rider && <Controller control={control} name="isActive" render={({ field }) => <Switch label="Account active" hint="Off means they cannot log in or receive orders" checked={field.value} onCheckedChange={field.onChange} />} />}
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending}>{rider ? 'Save changes' : 'Create account'}</Button></div>
    </form>
  );
}

function Orders({ tab, q }: { tab: Exclude<Tab, 'cash' | 'live'>; q: { from?: string; to?: string } }) {
  const f = useFilters();
  const open = tab === 'pickup' || tab === 'active';
  const orders = usePage<OrderDto>('orders', open ? '/admin/delivery-person/orders' : '/admin/delivery-person/history', { ...(open ? { scope: tab } : { status: tab, ...q }), page: f.page, limit: 20 }, { refetchInterval: 20_000 });
  return <Loaded query={orders}>{(p) => p.data.length ? <><DataTable rows={p.data} stale={orders.isPlaceholderData} columns={[...orderColumns, ...(tab === 'DELIVERY_FAILED' ? [{ header: 'Reason', cell: (o: OrderDto) => o.failureReason }] : [])]} /><Pager p={p.pagination} onPage={(n) => f.set({ page: String(n) })} /></> : <Empty title="Nothing here right now" />}</Loaded>;
}
function Cash({ q }: { q: { from?: string; to?: string } }) {
  const query = useQuery({ queryKey: ['rider', 'cash', q], queryFn: () => api.get<CollectionsDto>('/admin/delivery-person/collections', q) });
  return <Loaded query={query}>{(c) => c.days.length ? <table className="w-full text-sm"><thead><tr className="border-b border-line text-left text-xs text-muted"><th className="px-5 py-3 font-medium">Date</th><th className="px-5 py-3 text-right font-medium">Orders</th><th className="px-5 py-3 text-right font-medium">Cash</th></tr></thead><tbody>{c.days.map((d) => <tr key={d.date} className="border-b border-line"><td className="px-5 py-3">{new Date(d.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</td><td className="px-5 py-3 text-right">{d.orders}</td><td className="px-5 py-3 text-right font-medium">{formatPaise(d.amountInPaise)}</td></tr>)}</tbody><tfoot><tr className="font-semibold"><td className="px-5 py-3">Total</td><td className="px-5 py-3 text-right">{c.totalOrders}</td><td className="px-5 py-3 text-right">{formatPaise(c.totalInPaise)}</td></tr></tfoot></table> : <Empty title="No cash collected in this period" />}</Loaded>;
}

export default function DeliveryPage() {
  const f = useFilters();
  const [editing, setEditing] = useState(false);
  const rider = useQuery({ queryKey: ['rider'], queryFn: () => api.get<Rider | null>('/admin/delivery-person'), refetchInterval: 30_000 });
  const tab = (f.get('tab') ?? 'live') as Tab;
  const q = { from: f.get('from'), to: f.get('to') };
  return (
    <>
      <PageHeader title="Delivery" description="Your delivery person, their orders and the cash they collected" />
      <Loaded query={rider}>{(r) => r ? (
        <div className="space-y-4">
          <Card className="flex flex-wrap items-center gap-4"><span className="rounded-full bg-light p-3 text-primary"><Bike /></span><div className="mr-auto"><p className="flex items-center gap-2 font-semibold">{r.name}<Badge tone={r.isActive ? 'green' : 'red'}>{r.isActive ? 'Active' : 'Not active'}</Badge></p><a href={`tel:+91${r.phone}`} className="text-sm text-muted hover:underline">{r.phone}</a></div><p className="rounded-xl bg-slate-100 px-3 py-2 text-sm font-medium">{!r.isActive ? 'Cannot receive orders' : r.stats.activeDeliveries ? `On the way with ${r.stats.activeDeliveries} order${r.stats.activeDeliveries > 1 ? 's' : ''}` : r.stats.pendingPickups ? `${r.stats.pendingPickups} to pick up` : 'Free right now'}</p><Button variant="outline" onClick={() => setEditing(true)}><Pencil />Edit account</Button></Card>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{[['Waiting for pickup', r.stats.pendingPickups], ['Out for delivery', r.stats.activeDeliveries], ['Delivered today', r.stats.completedToday], ['Failed today', r.stats.failedToday], ['Cash today', formatPaise(r.stats.codTodayInPaise)]].map(([k, v]) => <Card key={k} className="p-4"><p className="text-sm text-muted">{k}</p><p className="mt-1 text-2xl font-semibold">{v}</p></Card>)}</div>
          <Tabs<Tab> label="Deliveries" value={tab} onChange={(v) => f.set({ tab: v })} items={[{ value: 'live', label: 'Live board' }, { value: 'pickup', label: 'Waiting for pickup', count: r.stats.pendingPickups }, { value: 'active', label: 'Out for delivery', count: r.stats.activeDeliveries }, { value: 'DELIVERED', label: 'Completed' }, { value: 'DELIVERY_FAILED', label: 'Failed' }, { value: 'cash', label: 'Cash collected' }]} />
          {tab === 'live' ? <DeliveryBoard /> : <Card className="p-0">{tab !== 'pickup' && tab !== 'active' && <div className="flex flex-wrap gap-2 border-b border-line p-4"><Input type="date" aria-label="From date" className="w-auto" value={q.from ?? ''} max={q.to} onChange={(e) => f.set({ from: e.target.value })} /><Input type="date" aria-label="To date" className="w-auto" value={q.to ?? ''} min={q.from} onChange={(e) => f.set({ to: e.target.value })} /></div>}{tab === 'cash' ? <Cash q={q} /> : <Orders tab={tab} q={q} />}</Card>}
        </div>
      ) : <Card><Empty icon={Bike} title="No delivery person yet" text="Create one account. They use its mobile number and password in the delivery app."><Button onClick={() => setEditing(true)}><Plus />Create delivery account</Button></Empty></Card>}</Loaded>
      <Dialog open={editing} onClose={() => setEditing(false)} title={rider.data ? 'Edit delivery person' : 'Create delivery account'}><RiderForm rider={rider.data ?? undefined} onClose={() => setEditing(false)} /></Dialog>
    </>
  );
}
