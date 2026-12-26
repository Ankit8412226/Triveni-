'use client';
import { Banknote, MapPin, Phone } from 'lucide-react';
import Link from 'next/link';
import type { OrderDto } from '@apna-mart/shared-types';
import { formatPaise, istDateKey } from '@apna-mart/shared-utils';
import { usePage } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { OrderActions } from './order-actions';
import { clock } from './order-tracker';
import { Loaded, Skeleton } from './ui/display';

const ago = (iso: string) => { const m = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60_000)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min ago` : `${Math.floor(m / 1440)} days ago`; };
const LIVE = { refetchInterval: 10_000 };

function Item({ o, note }: { o: OrderDto; note?: string }) {
  const a = o.deliveryAddress;
  return (
    <li className="space-y-2 rounded-xl border border-line bg-white p-3 text-sm">
      <div className="flex flex-wrap justify-between gap-x-2"><Link href={`/orders/${o.id}`} className="whitespace-nowrap font-semibold text-primary hover:underline">{o.orderNumber}</Link><span className="font-semibold">{formatPaise(o.totalAmountInPaise)}</span></div>
      <Link href={`/customers/${o.customerId}`} className="block font-medium hover:underline">{a.fullName}</Link>
      <p className="flex gap-1.5 text-muted"><MapPin className="mt-0.5 size-4 shrink-0" />{[a.houseNumber, a.street, a.locality].filter(Boolean).join(', ')}</p>
      <a href={`tel:+91${a.phone}`} className="flex items-center gap-1.5 text-muted hover:underline"><Phone className="size-4" />{a.phone}</a>
      {o.paymentStatus === 'COLLECTED' && <p className="flex items-center gap-1.5 text-primary"><Banknote className="size-4" />Cash collected</p>}
      {o.failureReason && <p className="font-medium text-danger">{o.failureReason}</p>}
      {note && <p className="text-xs text-muted">{note}</p>}
      <OrderActions order={o} compact />
    </li>
  );
}

function Column({ title, tone, empty, path, query, note }: { title: string; tone: string; empty: string; path: string; query: Record<string, string>; note: (o: OrderDto) => string | undefined }) {
  const q = usePage<OrderDto>('orders', path, { ...query, limit: 50 }, LIVE);
  return (
    <section className="flex w-72 shrink-0 flex-col rounded-2xl bg-slate-100 p-3 xl:w-auto" aria-label={title}>
      <h3 className="mb-3 flex items-center gap-2 px-1 text-sm font-semibold"><span className={cn('size-2.5 rounded-full', tone)} />{title}<span className="ml-auto rounded-full bg-white px-2 py-0.5 text-xs">{q.data?.pagination.total ?? ''}</span></h3>
      <Loaded query={q} skeleton={<Skeleton className="h-32" />}>{(p) => p.data.length ? <ul className="space-y-2">{p.data.map((o) => <Item key={o.id} o={o} note={note(o)} />)}</ul> : <p className="px-1 pb-2 text-sm text-muted">{empty}</p>}</Loaded>
    </section>
  );
}

/** Every delivery by stage, refreshed every ten seconds. */
export function DeliveryBoard() {
  const today = istDateKey(), when = (label: string, t?: string) => (t ? `${label} ${clock(t)}, ${ago(t)}` : undefined);
  return (
    <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 xl:mx-0 xl:grid xl:grid-cols-5 xl:items-start xl:overflow-visible xl:px-0">
      <Column title="Ready to send" tone="bg-cyan-500" empty="Nothing is waiting to be sent." path="/admin/orders" query={{ status: 'READY_FOR_DELIVERY' }} note={(o) => when('Packed', o.updatedAt)} />
      <Column title="To pick up" tone="bg-purple-500" empty="Nothing to pick up." path="/admin/delivery-person/orders" query={{ scope: 'pickup' }} note={(o) => when('Assigned', o.assignedAt)} />
      <Column title="On the way" tone="bg-orange-500" empty="No one is on the way." path="/admin/delivery-person/orders" query={{ scope: 'active' }} note={(o) => when('Left', o.pickedUpAt)} />
      <Column title="Failed" tone="bg-red-500" empty="No failed deliveries." path="/admin/orders" query={{ status: 'DELIVERY_FAILED' }} note={(o) => when('Failed', o.failedAt)} />
      <Column title="Delivered today" tone="bg-green-600" empty="None yet today." path="/admin/delivery-person/history" query={{ status: 'DELIVERED', from: today, to: today }} note={(o) => when('Delivered', o.deliveredAt)} />
    </div>
  );
}
