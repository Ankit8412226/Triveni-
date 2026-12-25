'use client';
import { ChevronLeft, ChevronRight, CircleAlert, Inbox, type LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import type { OrderDto, OrderStatus, Pagination as P } from '@apna-mart/shared-types';
import { ORDER_STATUS_LABELS, STATUS_COLORS } from '@apna-mart/shared-utils';
import { messageOf } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button } from './controls';

export const Card = ({ className, ...p }: ComponentProps<'div'>) => <div className={cn('rounded-2xl border border-line bg-white p-5 shadow-card', className)} {...p} />;
export const Skeleton = ({ className }: { className?: string }) => <div aria-hidden className={cn('animate-pulse rounded-xl bg-slate-200/70', className)} />;
export const Badge = ({ tone = 'gray', children }: { tone?: 'gray' | 'green' | 'yellow' | 'red'; children: ReactNode }) => (
  <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium', { gray: 'bg-slate-100 text-slate-600', green: 'bg-light text-dark', yellow: 'bg-amber-100 text-amber-800', red: 'bg-red-100 text-red-800' }[tone])}>{children}</span>
);
export const StatusBadge = ({ status }: { status: OrderStatus }) => <span className="inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: STATUS_COLORS[status].bg, color: STATUS_COLORS[status].fg }}>{ORDER_STATUS_LABELS[status]}</span>;
export function PaymentBadge({ order }: { order: Pick<OrderDto, 'status' | 'paymentStatus'> }) {
  if (order.paymentStatus === 'COLLECTED') return <Badge tone="green">Cash collected</Badge>;
  // Nothing is owed on an order that will never be delivered.
  if (order.status === 'CANCELLED' || order.status === 'REJECTED') return <Badge>No payment due</Badge>;
  return <Badge tone="yellow">Cash pending</Badge>;
}

export const PageHeader = ({ title, description, children }: { title: string; description?: string; children?: ReactNode }) => (
  <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-semibold">{title}</h1>{description && <p className="mt-0.5 text-sm text-muted">{description}</p>}</div><div className="flex flex-wrap gap-2">{children}</div></div>
);
export const Empty = ({ title, text, icon: Icon = Inbox, children }: { title: string; text?: string; icon?: LucideIcon; children?: ReactNode }) => (
  <div className="flex flex-col items-center px-4 py-12 text-center"><span className="mb-3 rounded-full bg-light p-4 text-primary"><Icon className="size-6" /></span><p className="font-medium">{title}</p>{text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}{children && <div className="mt-4">{children}</div>}</div>
);
export const ErrorState = ({ error, retry }: { error: unknown; retry: () => void }) => (
  <div role="alert" className="flex flex-col items-center px-4 py-12 text-center"><span className="mb-3 rounded-full bg-red-50 p-4 text-danger"><CircleAlert className="size-6" /></span><p className="font-medium">{messageOf(error)}</p><Button className="mt-4" variant="outline" onClick={retry}>Try again</Button></div>
);

/** Shows the right thing for a query: skeleton, error with retry, or the content. */
export function Loaded<T>({ query, skeleton, children }: { query: { data?: T; error: unknown; refetch: () => unknown }; skeleton?: ReactNode; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) return children(query.data);
  if (query.error) return <ErrorState error={query.error} retry={() => void query.refetch()} />;
  return skeleton ?? <div className="space-y-3" aria-label="Loading"><Skeleton className="h-14" /><Skeleton className="h-14" /><Skeleton className="h-14" /></div>;
}

export function Pager({ p, onPage }: { p: P; onPage: (n: number) => void }) {
  if (p.total === 0) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-muted">
      <span>{(p.page - 1) * p.limit + 1} to {Math.min(p.page * p.limit, p.total)} of {p.total}</span>
      <div className="flex gap-2"><Button variant="outline" size="sm" disabled={p.page <= 1} onClick={() => onPage(p.page - 1)}><ChevronLeft />Previous</Button><Button variant="outline" size="sm" disabled={p.page >= p.totalPages} onClick={() => onPage(p.page + 1)}>Next<ChevronRight /></Button></div>
    </div>
  );
}

export interface Column<T> { header: string; cell: (row: T) => ReactNode; className?: string; /** Full width at the top of the phone card. */ lead?: boolean }
/** A table on wide screens and a list of cards on phones. */
export function DataTable<T extends { id: string }>({ rows, columns, stale }: { rows: T[]; columns: Column<T>[]; stale?: boolean }) {
  return (
    <div className={cn('transition-opacity', stale && 'opacity-60')}>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-line bg-slate-50/70 text-xs text-muted">{columns.map((c, i) => <th key={i} scope="col" className={cn('px-4 py-3 font-medium', c.className)}>{c.header}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id} className="border-b border-line last:border-0 hover:bg-slate-50/60">{columns.map((c, i) => <td key={i} className={cn('px-4 py-3 align-middle', c.className)}>{c.cell(r)}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <ul className="divide-y divide-line md:hidden">
        {rows.map((r) => <li key={r.id} className="space-y-2 p-4 text-sm">{columns.map((c, i) => c.lead || !c.header ? <div key={i}>{c.cell(r)}</div> : <div key={i} className="flex items-center justify-between gap-4"><span className="text-muted">{c.header}</span><span className="text-right">{c.cell(r)}</span></div>)}</li>)}
      </ul>
    </div>
  );
}
export const Thumb = ({ src, className }: { src: string; className?: string }) => <img src={src} alt="" loading="lazy" className={cn('size-12 shrink-0 rounded-xl bg-slate-100 object-cover', className)} />;
