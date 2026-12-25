'use client';
import { Check, PackageCheck, PackageOpen, RotateCcw, Send, X } from 'lucide-react';
import { useState } from 'react';
import type { OrderDto, OrderStatus } from '@apna-mart/shared-types';
import { canTransition } from '@apna-mart/shared-utils';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { Button } from './ui/controls';
import { ReasonDialog } from './ui/dialog';

export const ORDER_KEYS = ['orders', 'order', 'order-counts', 'summary', 'inbox', 'unread', 'rider'];
const NEXT: Partial<Record<OrderStatus, { to: OrderStatus; label: string; icon: typeof Check; done: string; run: (id: string) => Promise<unknown> }>> = {
  PLACED: { to: 'ACCEPTED', label: 'Accept', icon: Check, done: 'Order accepted', run: (id) => api.patch(`/admin/orders/${id}/accept`) },
  ACCEPTED: { to: 'PREPARING', label: 'Start preparing', icon: PackageOpen, done: 'Order is being prepared', run: (id) => api.patch(`/admin/orders/${id}/status`, { status: 'PREPARING' }) },
  PREPARING: { to: 'READY_FOR_DELIVERY', label: 'Mark ready', icon: PackageCheck, done: 'Order is ready', run: (id) => api.patch(`/admin/orders/${id}/status`, { status: 'READY_FOR_DELIVERY' }) },
  READY_FOR_DELIVERY: { to: 'ASSIGNED', label: 'Send for delivery', icon: Send, done: 'Sent to the delivery person', run: (id) => api.post(`/admin/orders/${id}/assign`) },
  DELIVERY_FAILED: { to: 'ASSIGNED', label: 'Retry delivery', icon: RotateCcw, done: 'Sent out again', run: (id) => api.post(`/admin/orders/${id}/reassign`) },
};

/** Offers only the moves the shared order rules allow an admin to make. */
export function OrderActions({ order, compact }: { order: OrderDto; compact?: boolean }) {
  const [ask, setAsk] = useState<'reject' | 'cancel' | null>(null);
  const next = NEXT[order.status];
  const go = useAction(() => next!.run(order.id), { success: next?.done, refresh: ORDER_KEYS });
  const stop = useAction((reason: string) => (ask === 'reject' ? api.patch(`/admin/orders/${order.id}/reject`, { reason }) : api.post(`/admin/orders/${order.id}/cancel`, { reason })), { success: ask === 'reject' ? 'Order rejected' : 'Order cancelled', refresh: ORDER_KEYS, onDone: () => setAsk(null) });
  const may = (to: OrderStatus) => canTransition(order.status, to, 'ADMIN');
  const size = compact ? 'sm' : 'md';
  return (
    <div className="flex flex-wrap items-center gap-2">
      {next && may(next.to) && <Button size={size} loading={go.isPending} onClick={() => go.mutate()}>{!go.isPending && <next.icon />}{next.label}</Button>}
      {may('REJECTED') && <Button size={size} variant="dangerOutline" onClick={() => setAsk('reject')}><X />Reject</Button>}
      {!compact && !may('REJECTED') && may('CANCELLED') && <Button size={size} variant="dangerOutline" onClick={() => setAsk('cancel')}><X />Cancel order</Button>}
      {ask && <ReasonDialog onClose={() => setAsk(null)} loading={stop.isPending} onSubmit={(r) => stop.mutate(r)} title={`${ask === 'reject' ? 'Reject' : 'Cancel'} order ${order.orderNumber}?`} description="The customer is notified. This cannot be undone." action={ask === 'reject' ? 'Reject order' : 'Cancel order'}
        suggestions={ask === 'reject' ? ['We do not deliver to this area', 'An item is not available', 'The store is closing', 'Could not confirm the order by phone'] : ['Customer asked to cancel', 'An item is not available', 'Customer could not be reached']} />}
    </div>
  );
}
