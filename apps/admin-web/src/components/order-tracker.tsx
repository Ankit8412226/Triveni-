import { Check, X } from 'lucide-react';
import type { OrderDto, OrderStatus } from '@apna-mart/shared-types';
import { ORDER_STATUS_LABELS, istTimeOfDay } from '@apna-mart/shared-utils';
import { cn } from '@/lib/utils';

const STEPS: [string, OrderStatus[]][] = [['Placed', ['PLACED']], ['Accepted', ['ACCEPTED']], ['Packing', ['PREPARING', 'READY_FOR_DELIVERY']], ['With delivery person', ['ASSIGNED']], ['On the way', ['OUT_FOR_DELIVERY', 'DELIVERY_FAILED']], ['Delivered', ['DELIVERED']]];

/** Where an order is between the store and the customer's door. */
export function OrderTracker({ order }: { order: OrderDto }) {
  if (order.status === 'CANCELLED' || order.status === 'REJECTED') return null;
  const at = STEPS.findIndex(([, s]) => s.includes(order.status)), failed = order.status === 'DELIVERY_FAILED', done = order.status === 'DELIVERED';
  const times: (string | undefined)[] = [order.createdAt, undefined, undefined, order.assignedAt, failed ? order.failedAt : order.pickedUpAt, order.deliveredAt];
  return (
    <ol className="grid grid-cols-6" aria-label={`Order progress: ${ORDER_STATUS_LABELS[order.status]}`}>
      {STEPS.map(([label], i) => {
        const past = i < at || done, now = i === at && !done;
        return (
          <li key={label} aria-current={now ? 'step' : undefined} className="relative text-center">
            {i > 0 && <span className={cn('absolute right-1/2 top-3.5 h-0.5 w-full', i <= at ? 'bg-primary' : 'bg-line')} />}
            <span className={cn('relative z-10 mx-auto flex size-7 items-center justify-center rounded-full border-2 bg-white text-xs font-semibold [&_svg]:size-4', past ? 'border-primary bg-primary text-white' : now ? (failed ? 'border-danger bg-danger text-white' : 'border-primary text-primary ring-4 ring-light') : 'border-line text-muted')}>{past ? <Check /> : now && failed ? <X /> : i + 1}</span>
            <span className={cn('mt-1.5 block text-[11px] leading-tight sm:text-xs', now ? 'font-semibold' : 'text-muted')}>{now && failed ? 'Delivery failed' : label}</span>
            {times[i] && i <= at && <span className="block text-[11px] text-muted">{clock(times[i])}</span>}
          </li>
        );
      })}
    </ol>
  );
}
export function clock(iso: string) { const [h, m] = istTimeOfDay(new Date(iso)).split(':').map(Number) as [number, number]; return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }
