'use client';
import Link from 'next/link';
import type { OrderDto } from '@apna-mart/shared-types';
import { formatDateTime, formatPaise } from '@apna-mart/shared-utils';
import { Badge, PaymentBadge, StatusBadge, type Column } from './ui/display';

export const orderColumns: Column<OrderDto>[] = [
  { header: 'Order', lead: true, cell: (o) => <div><Link href={`/orders/${o.id}`} className="font-medium text-primary hover:underline">{o.orderNumber}</Link><p className="text-xs text-muted">{formatDateTime(o.createdAt)}</p>{o.cancellationRequest?.status === 'PENDING' && <Badge tone="red">Wants to cancel</Badge>}</div> },
  { header: 'Customer', cell: (o) => <div><p>{o.deliveryAddress.fullName}</p><a href={`tel:+91${o.deliveryAddress.phone}`} className="text-xs text-muted hover:underline">{o.deliveryAddress.phone}</a></div> },
  { header: 'Items', cell: (o) => o.itemCount },
  { header: 'Total', cell: (o) => <span className="font-medium">{formatPaise(o.totalAmountInPaise)}</span> },
  { header: 'Payment', cell: (o) => <PaymentBadge order={o} /> },
  { header: 'Status', cell: (o) => <StatusBadge status={o.status} /> },
];
