'use client';
import { useQuery } from '@tanstack/react-query';
import { Download, Phone, Printer } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import type { OrderDto, PublicSettingsDto, TimelineEntryDto } from '@apna-mart/shared-types';
import { CLOSED_STATUSES, ORDER_STATUS_LABELS, formatDateTime, formatPaise, formatUnit } from '@apna-mart/shared-utils';
import { ORDER_KEYS, OrderActions } from '@/components/order-actions';
import { OrderTracker } from '@/components/order-tracker';
import { Button, Field, Textarea } from '@/components/ui/controls';
import { Card, Loaded, PaymentBadge, StatusBadge, Thumb } from '@/components/ui/display';
import { api, download } from '@/lib/api';
import { useAction } from '@/lib/hooks';

type Order = OrderDto & { timeline: TimelineEntryDto[] };
const WHO = { ADMIN: 'Store', CUSTOMER: 'Customer', DELIVERY_PERSON: 'Delivery person' };
const lines = (a: OrderDto['deliveryAddress']) => [`${a.houseNumber}, ${a.street}`, a.locality, a.landmark && `Near ${a.landmark}`, a.village, `${a.city}, ${a.state} ${a.pincode}`].filter(Boolean) as string[];

function Totals({ o }: { o: OrderDto }) {
  return <dl className="space-y-1.5 text-sm">{[['Subtotal', formatPaise(o.subtotalInPaise)], ['Delivery', o.deliveryChargeInPaise ? formatPaise(o.deliveryChargeInPaise) : 'Free'], ...(o.discountInPaise ? [[`Coupon ${o.couponCode ?? ''}`, `- ${formatPaise(o.discountInPaise)}`]] : [])].map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}<div className="flex justify-between border-t border-line pt-2 text-base font-semibold"><dt>Total</dt><dd>{formatPaise(o.totalAmountInPaise)}</dd></div></dl>;
}

function DeliveryNote({ order }: { order: Order }) {
  const [note, setNote] = useState(order.deliveryNote ?? '');
  const save = useAction(() => api.patch(`/admin/orders/${order.id}/delivery-note`, { deliveryNote: note.trim() }), { success: 'Instructions saved', refresh: ['order'] });
  if (CLOSED_STATUSES.includes(order.status)) return order.deliveryNote ? <Card><h2 className="mb-1 font-semibold">Delivery instructions</h2><p className="text-sm">{order.deliveryNote}</p></Card> : null;
  return <Card><Field label="Instructions for the delivery person" hint="They are notified if the order is already with them"><Textarea className="min-h-20" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></Field><Button size="sm" className="mt-3" variant="outline" loading={save.isPending} disabled={note.trim() === (order.deliveryNote ?? '')} onClick={() => save.mutate()}>Save instructions</Button></Card>;
}

function CancelRequest({ order }: { order: Order }) {
  const resolve = useAction((approve: boolean) => api.post(`/admin/orders/${order.id}/cancellation-request/resolve`, { approve }), { success: 'Customer has been told', refresh: ORDER_KEYS });
  const r = order.cancellationRequest;
  if (r?.status !== 'PENDING') return null;
  return <Card className="border-amber-300 bg-amber-50"><h2 className="font-semibold">The customer wants to cancel</h2><p className="mt-1 text-sm">&ldquo;{r.reason}&rdquo;</p><div className="mt-3 flex flex-wrap gap-2"><Button variant="danger" size="sm" loading={resolve.isPending && resolve.variables === true} disabled={resolve.isPending} onClick={() => resolve.mutate(true)}>Cancel the order</Button><Button variant="outline" size="sm" loading={resolve.isPending && resolve.variables === false} disabled={resolve.isPending} onClick={() => resolve.mutate(false)}>Keep the order</Button></div></Card>;
}

function Receipt({ o, s }: { o: Order; s?: PublicSettingsDto }) {
  return (
    <div className="print-only text-sm">
      <h1 className="text-2xl font-bold">{s?.storeName ?? 'Apna Mart'}</h1><p>By {s?.companyName ?? 'Triveni Enterprises'}</p>{s?.storeAddress && <p>{s.storeAddress}</p>}{s?.contactNumber && <p>Phone: {s.contactNumber}</p>}
      <hr className="my-3" /><p className="font-semibold">Order {o.orderNumber}</p><p>{formatDateTime(o.createdAt)}</p><p className="mt-2 font-semibold">{o.deliveryAddress.fullName}, {o.deliveryAddress.phone}</p><p>{lines(o.deliveryAddress).join(', ')}</p>
      <table className="my-3 w-full border-y"><tbody>{o.items.map((i) => <tr key={i.productId}><td className="py-1">{i.productName} ({formatUnit(i.unitValue, i.unit)}) x {i.quantity}</td><td className="text-right">{formatPaise(i.totalPriceInPaise)}</td></tr>)}</tbody></table>
      <Totals o={o} /><p className="mt-3">Cash on Delivery: {o.paymentStatus === 'COLLECTED' ? 'paid' : 'not yet paid'}</p>
    </div>
  );
}

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const query = useQuery({ queryKey: ['order', id], queryFn: () => api.get<Order>(`/admin/orders/${id}`), refetchInterval: 15_000 });
  const settings = useQuery({ queryKey: ['settings-public'], queryFn: () => api.get<PublicSettingsDto>('/settings/public') });
  const receipt = useAction((n: string) => download(`/admin/orders/${id}/receipt`, `${n}.pdf`), { success: 'Receipt downloaded' });
  return (
    <Loaded query={query}>{(o) => (
      <>
        <Receipt o={o} s={settings.data} />
        <div className="screen-only space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="mr-auto"><h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold">{o.orderNumber}<StatusBadge status={o.status} /></h1><p className="text-sm text-muted">Placed {formatDateTime(o.createdAt)}</p></div>
            <Button variant="outline" onClick={() => window.print()}><Printer />Print</Button><Button variant="outline" loading={receipt.isPending} onClick={() => receipt.mutate(o.orderNumber)}>{!receipt.isPending && <Download />}Receipt</Button>
          </div>
          <OrderActions order={o} />
          {!['CANCELLED', 'REJECTED'].includes(o.status) && <Card><OrderTracker order={o} /></Card>}
          <CancelRequest order={o} />
          {(o.rejectionReason ?? o.cancellationReason ?? o.failureReason) && <Card className="border-red-200 bg-red-50 text-sm"><span className="font-semibold">{ORDER_STATUS_LABELS[o.status]}: </span>{o.rejectionReason ?? o.cancellationReason ?? o.failureReason}</Card>}
          <div className="grid items-start gap-4 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <Card><h2 className="mb-3 font-semibold">Items ({o.itemCount})</h2><ul className="mb-4 divide-y divide-line">{o.items.map((i) => <li key={i.productId} className="flex items-center gap-3 py-3 text-sm"><Thumb src={i.imageUrl} /><div className="mr-auto"><p className="font-medium">{i.productName}</p><p className="text-muted">{formatUnit(i.unitValue, i.unit)}, {formatPaise(i.unitPriceInPaise)} each</p></div><span className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold">x {i.quantity}</span><span className="w-20 text-right font-medium">{formatPaise(i.totalPriceInPaise)}</span></li>)}</ul><Totals o={o} /></Card>
              {o.customerInstructions && <Card><h2 className="mb-1 font-semibold">Customer&apos;s message</h2><p className="whitespace-pre-line text-sm">{o.customerInstructions}</p></Card>}
              <DeliveryNote key={o.deliveryNote} order={o} />
            </div>
            <div className="space-y-4">
              <Card><h2 className="mb-2 font-semibold">Deliver to</h2><Link href={`/customers/${o.customerId}`} className="font-medium text-primary hover:underline">{o.deliveryAddress.fullName}</Link>{lines(o.deliveryAddress).map((l) => <p key={l} className="text-sm">{l}</p>)}{o.deliveryAddress.instructions && <p className="mt-2 text-sm text-muted">{o.deliveryAddress.instructions}</p>}<Button variant="outline" size="sm" className="mt-3" asChild><a href={`tel:+91${o.deliveryAddress.phone}`}><Phone />{o.deliveryAddress.phone}</a></Button></Card>
              <Card><h2 className="mb-2 font-semibold">Payment</h2><div className="flex items-center justify-between text-sm"><span>Cash on Delivery</span><PaymentBadge order={o} /></div>{o.collectedAt && <p className="mt-2 text-sm text-muted">{formatPaise(o.collectedAmountInPaise ?? 0)} on {formatDateTime(o.collectedAt)}</p>}</Card>
              <Card><h2 className="mb-3 font-semibold">History</h2><ol className="space-y-4 border-l-2 border-light pl-4">{o.timeline.map((t) => <li key={t.id} className="relative text-sm"><span className="absolute -left-[22px] top-1.5 size-2.5 rounded-full bg-primary" /><p className="font-medium">{ORDER_STATUS_LABELS[t.newStatus]}</p><p className="text-xs text-muted">{formatDateTime(t.createdAt)}, {WHO[t.updatedByRole]}</p>{t.reason && <p className="text-xs">{t.reason}</p>}</li>)}</ol></Card>
            </div>
          </div>
        </div>
      </>
    )}</Loaded>
  );
}
