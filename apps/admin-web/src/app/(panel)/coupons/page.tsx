'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { Archive, Megaphone, Pencil, Plus, TicketPercent } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { COUPON_TYPES, type AdminCouponDto } from '@apna-mart/shared-types';
import { couponOffer, formatDateTime, formatPaise, rupeesToPaise } from '@apna-mart/shared-utils';
import { couponCode } from '@apna-mart/validation';
import { Button, Field, Input, Select, Switch, Toggle } from '@/components/ui/controls';
import { Confirm, Dialog } from '@/components/ui/dialog';
import { Badge, Card, Empty, Loaded, PageHeader, Skeleton } from '@/components/ui/display';
import { api } from '@/lib/api';
import { useAction, useCoupons } from '@/lib/hooks';
import { fromInputDateTime, toInputDateTime } from '@/lib/utils';

const number = (max: number) => z.number('Enter a number').min(0).max(max), whole = (max: number) => z.number('Enter a whole number').int('Enter a whole number').min(0).max(max);
/** Money is typed in rupees here and sent in paise. */
const schema = z.object({
  code: couponCode, title: z.string().trim().min(1, 'Title is required').max(60), description: z.string().trim().max(200), type: z.enum(COUPON_TYPES), value: number(100_000), cap: number(100_000), minimum: number(100_000),
  firstOrderOnly: z.boolean(), perCustomerLimit: whole(1000), totalLimit: whole(1_000_000), isPublic: z.boolean(), isActive: z.boolean(), start: z.string(), end: z.string(),
}).superRefine((v, c) => {
  const bad = (path: string, message: string) => c.addIssue({ code: 'custom', path: [path], message });
  if (v.type === 'FLAT' && v.value < 1) bad('value', 'Give at least ₹1 off');
  if (v.type === 'PERCENT' && (v.value < 1 || v.value > 90 || !Number.isInteger(v.value))) bad('value', 'Use a whole number from 1 to 90');
  if (v.type === 'FLAT' && v.minimum <= v.value) bad('minimum', 'Must be more than the discount');
  if (v.start && v.end && v.start >= v.end) bad('end', 'Must be after the start');
});
type Values = z.input<typeof schema>;
const toBody = ({ value, cap, minimum, start, end, ...v }: Values) => ({
  ...v, value: v.type === 'FLAT' ? rupeesToPaise(value) : v.type === 'PERCENT' ? value : 0, maxDiscountInPaise: v.type === 'PERCENT' ? rupeesToPaise(cap) : 0,
  minimumOrderInPaise: rupeesToPaise(minimum), startDate: fromInputDateTime(start), endDate: fromInputDateTime(end),
});

function state(c: AdminCouponDto) {
  const now = Date.now();
  if (!c.isActive) return <Badge>Off</Badge>;
  if (c.endDate && Date.parse(c.endDate) <= now) return <Badge tone="red">Ended</Badge>;
  if (c.totalLimit && c.usedCount >= c.totalLimit) return <Badge tone="red">Used up</Badge>;
  if (c.startDate && Date.parse(c.startDate) > now) return <Badge tone="yellow">Starts {formatDateTime(c.startDate)}</Badge>;
  return <Badge tone="green">Running</Badge>;
}
const rules = (c: AdminCouponDto) => [
  c.minimumOrderInPaise ? `Orders of ${formatPaise(c.minimumOrderInPaise)} or more` : 'Any order', c.firstOrderOnly && 'First order only',
  c.perCustomerLimit ? `${c.perCustomerLimit === 1 ? 'Once' : `${c.perCustomerLimit} times`} per customer` : 'No limit per customer', c.endDate && `Until ${formatDateTime(c.endDate)}`, !c.isPublic && 'Hidden: works only for people who know the code',
].filter(Boolean) as string[];

function CouponForm({ coupon: c, onClose }: { coupon?: AdminCouponDto; onClose: () => void }) {
  const { register, control, handleSubmit, watch, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: {
    code: c?.code ?? '', title: c?.title ?? '', description: c?.description ?? '', type: c?.type ?? 'FLAT', value: c ? (c.type === 'FLAT' ? c.value / 100 : c.value) : 50, cap: (c?.maxDiscountInPaise ?? 0) / 100, minimum: (c?.minimumOrderInPaise ?? 50000) / 100,
    firstOrderOnly: c?.firstOrderOnly ?? false, perCustomerLimit: c?.perCustomerLimit ?? 1, totalLimit: c?.totalLimit ?? 0, isPublic: c?.isPublic ?? true, isActive: c?.isActive ?? true, start: toInputDateTime(c?.startDate), end: toInputDateTime(c?.endDate),
  } });
  const type = watch('type');
  const save = useAction((v: Values) => (c ? api.put(`/admin/coupons/${c.id}`, toBody(v)) : api.post('/admin/coupons', toBody(v))), { success: c ? 'Coupon updated' : 'Coupon added', refresh: ['coupons'], onDone: onClose });
  const flag = (name: 'firstOrderOnly' | 'isPublic' | 'isActive', label: string, hint?: string) => <Controller control={control} name={name} render={({ field }) => <Switch label={label} hint={hint} checked={field.value} onCheckedChange={field.onChange} />} />;
  return (
    <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate className="grid gap-x-6 gap-y-4 md:grid-cols-2">
      <Field label="Code" hint="What the customer types, such as WELCOME50" error={errors.code?.message}><Input maxLength={20} autoCapitalize="characters" className="font-semibold uppercase tracking-wide" {...register('code')} /></Field>
      <Field label="Title" hint="Shown on the coupon" error={errors.title?.message}><Input maxLength={60} placeholder="Welcome gift for new customers" {...register('title')} /></Field>
      <Field label="Kind of discount"><Select {...register('type')}><option value="FLAT">Rupees off</option><option value="PERCENT">Percent off</option><option value="FREE_DELIVERY">Free delivery</option></Select></Field>
      {type !== 'FREE_DELIVERY' && <Field label={type === 'FLAT' ? 'Discount (₹)' : 'Discount (%)'} error={errors.value?.message}><Input type="number" min="0" {...register('value', { valueAsNumber: true })} /></Field>}
      {type === 'PERCENT' && <Field label="Highest discount (₹)" hint="0 means no upper limit" error={errors.cap?.message}><Input type="number" min="0" {...register('cap', { valueAsNumber: true })} /></Field>}
      <Field label="Smallest order (₹)" hint="Total of the items, before delivery" error={errors.minimum?.message}><Input type="number" min="0" {...register('minimum', { valueAsNumber: true })} /></Field>
      <Field label="Uses per customer" hint="0 means no limit" error={errors.perCustomerLimit?.message}><Input type="number" min="0" {...register('perCustomerLimit', { valueAsNumber: true })} /></Field>
      <Field label="Uses in total" hint="0 means no limit" error={errors.totalLimit?.message}><Input type="number" min="0" {...register('totalLimit', { valueAsNumber: true })} /></Field>
      <Field label="Starts (optional)"><Input type="datetime-local" {...register('start')} /></Field>
      <Field label="Ends (optional)" error={errors.end?.message}><Input type="datetime-local" {...register('end')} /></Field>
      <Field className="md:col-span-2" label="Details (optional)" error={errors.description?.message}><Input maxLength={200} {...register('description')} /></Field>
      <div className="space-y-4 md:col-span-2">{flag('firstOrderOnly', 'First order only')}{flag('isPublic', 'Show in the app', 'Turn off to give the code only to people you choose')}{flag('isActive', 'Active')}</div>
      <div className="flex justify-end gap-2 md:col-span-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending}>{c ? 'Save changes' : 'Add coupon'}</Button></div>
    </form>
  );
}

export default function CouponsPage() {
  const query = useCoupons(), [editing, setEditing] = useState<AdminCouponDto | 'new' | null>(null), [archiving, setArchiving] = useState<AdminCouponDto | null>(null);
  const status = useAction((v: { id: string; isActive: boolean }) => api.patch(`/admin/coupons/${v.id}/status`, { isActive: v.isActive }), { refresh: ['coupons'] });
  const archive = useAction((id: string) => api.delete(`/admin/coupons/${id}`), { success: 'Coupon archived', refresh: ['coupons'], onDone: () => setArchiving(null) });
  return (
    <>
      <PageHeader title="Coupons" description="Discount codes customers use at checkout"><Button onClick={() => setEditing('new')}><Plus />Add coupon</Button></PageHeader>
      <Loaded query={query} skeleton={<div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-56" /><Skeleton className="h-56" /></div>}>{(rows) => rows.length ? (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{rows.map((c) => (
          <li key={c.id}><Card className="flex h-full flex-col gap-3">
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-xl font-bold text-dark">{couponOffer(c)}</p><p className="break-words text-sm text-muted">{c.title}</p></div>{state(c)}</div>
            <p className="w-fit rounded-lg border-2 border-dashed border-primary bg-light px-3 py-1 font-semibold tracking-wider text-dark">{c.code}</p>
            <ul className="space-y-0.5 text-sm text-muted">{rules(c).map((r) => <li key={r}>{r}</li>)}</ul>
            <p className="mt-auto text-sm">Used <b>{c.usedCount}</b>{c.totalLimit ? ` of ${c.totalLimit}` : ''} times, <b>{formatPaise(c.discountGivenInPaise)}</b> given</p>
            <div className="flex items-center gap-1 border-t border-line pt-3"><Button asChild size="sm" variant="outline"><Link href={`/notifications?coupon=${c.id}`}><Megaphone />Tell customers</Link></Button>
              <div className="ml-auto flex items-center gap-1"><Toggle aria-label={`${c.code} is active`} checked={c.isActive} disabled={status.isPending && status.variables?.id === c.id} onCheckedChange={(isActive) => status.mutate({ id: c.id, isActive })} /><Button size="icon" variant="ghost" aria-label={`Edit ${c.code}`} onClick={() => setEditing(c)}><Pencil /></Button><Button size="icon" variant="ghost" aria-label={`Archive ${c.code}`} onClick={() => setArchiving(c)}><Archive /></Button></div></div>
          </Card></li>))}</ul>
      ) : <Card><Empty icon={TicketPercent} title="No coupons yet" text="Add a code such as WELCOME50 for first orders." /></Card>}</Loaded>
      <Dialog wide open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add coupon' : 'Edit coupon'}>{editing && <CouponForm coupon={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}</Dialog>
      <Confirm danger open={!!archiving} onClose={() => setArchiving(null)} loading={archive.isPending} onConfirm={() => archive.mutate(archiving!.id)} title={`Archive ${archiving?.code}?`} description="It stops working at once and its code cannot be used again. Orders already placed keep their discount. To stop it for a while, turn it off instead." action="Archive" />
    </>
  );
}
