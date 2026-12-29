'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { Megaphone, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { BANNER_LINK_TYPES, type CampaignDto } from '@apna-mart/shared-types';
import { couponOffer, formatDateTime, formatPaise } from '@apna-mart/shared-utils';
import { ImageUpload } from '@/components/image-upload';
import { CustomerPicker, LinkPicker } from '@/components/link-picker';
import { Button, Field, Input, Tabs, Textarea } from '@/components/ui/controls';
import { Confirm } from '@/components/ui/dialog';
import { Badge, Card, DataTable, Empty, Loaded, PageHeader, Pager } from '@/components/ui/display';
import { api } from '@/lib/api';
import { useAction, useCoupons, useFilters, usePage } from '@/lib/hooks';

const schema = z.object({
  audience: z.enum(['ALL_OPTED_IN', 'CUSTOMER']), customerId: z.string().optional(), title: z.string().trim().min(1, 'Title is required').max(60), body: z.string().trim().min(1, 'Message is required').max(180),
  imageKey: z.string().optional(), linkType: z.enum(BANNER_LINK_TYPES), linkId: z.string().optional(),
}).superRefine((v, c) => {
  if (v.audience === 'CUSTOMER' && !v.customerId) c.addIssue({ code: 'custom', path: ['customerId'], message: 'Choose a customer' });
  if (v.linkType !== 'NONE' && !v.linkId) c.addIssue({ code: 'custom', path: ['linkId'], message: 'Choose what to open' });
});
type Values = z.infer<typeof schema>;
const EMPTY: Values = { audience: 'ALL_OPTED_IN', customerId: undefined, title: '', body: '', imageKey: undefined, linkType: 'NONE', linkId: undefined };

export default function NotificationsPage() {
  const f = useFilters();
  const history = usePage<CampaignDto>('campaigns', '/admin/notifications/history', { page: f.page, limit: 10 }, { refetchInterval: 10_000 });
  const [url, setUrl] = useState<string>();
  const [ready, setReady] = useState<Values | null>(null);
  const { register, handleSubmit, setValue, watch, reset, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: EMPTY });
  const v = watch();
  // "Tell customers" on the Coupons page starts the message; the owner still reads and confirms it.
  const wanted = f.get('coupon'), coupon = useCoupons().data?.find((c) => c.id === wanted);
  useEffect(() => { if (coupon) reset({ ...EMPTY, title: `${couponOffer(coupon)} for you`.slice(0, 60), body: `Use code ${coupon.code}${coupon.minimumOrderInPaise ? ` on orders of ${formatPaise(coupon.minimumOrderInPaise)} or more` : ''}. ${coupon.title}`.slice(0, 180), linkType: 'COUPON', linkId: coupon.id }); }, [coupon, reset]);
  const send = useAction((x: Values) => api.post('/admin/notifications/send', { ...x, confirmBulk: x.audience === 'ALL_OPTED_IN' }), { success: 'Message is on its way', refresh: ['campaigns'], onDone: () => { setReady(null); setUrl(undefined); reset(EMPTY); } });
  return (
    <>
      <PageHeader title="Notifications" description="Send offers and messages to customers" />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card><form onSubmit={handleSubmit(setReady)} noValidate className="space-y-4">
          <Tabs label="Send to" value={v.audience} onChange={(a) => setValue('audience', a)} items={[{ value: 'ALL_OPTED_IN', label: 'Everyone who accepts offers' }, { value: 'CUSTOMER', label: 'One customer' }]} />
          {v.audience === 'CUSTOMER' && <CustomerPicker value={v.customerId} onChange={(id) => setValue('customerId', id, { shouldValidate: !!id })} />}{v.audience === 'CUSTOMER' && errors.customerId && <p role="alert" className="text-xs text-danger">{errors.customerId.message}</p>}
          <Field label="Title" error={errors.title?.message} hint={`${v.title.length}/60`}><Input maxLength={60} placeholder="Fresh mangoes are here" {...register('title')} /></Field>
          <Field label="Message" error={errors.body?.message} hint={`${v.body.length}/180`}><Textarea maxLength={180} {...register('body')} /></Field>
          <LinkPicker type={v.linkType} id={v.linkId} error={errors.linkId?.message} onChange={(t, id) => { setValue('linkType', t); setValue('linkId', id, { shouldValidate: !!id }); }} />
          <ImageUpload wide kind="notifications" label="Picture (optional)" url={url} onUploaded={(r) => { setUrl(r.url); setValue('imageKey', r.key); }} />
          <Button type="submit"><Send />Review and send</Button>
        </form></Card>
        <div><p className="mb-2 text-sm font-medium">Preview on a phone</p><div className="rounded-3xl bg-slate-800 p-4 pb-16"><div className="flex gap-3 rounded-2xl bg-white p-3 text-sm"><img src="/mark.svg" alt="" className="size-9" /><div className="min-w-0"><p className="break-words font-semibold">{v.title || 'Title'}</p><p className="break-words text-muted">{v.body || 'Your message'}</p>{url && <img src={url} alt="" className="mt-2 rounded-lg" />}</div></div></div></div>
      </div>
      <Card className="mt-6 p-0"><h2 className="p-5 pb-3 font-semibold">Sent messages</h2><Loaded query={history}>{(p) => p.data.length ? <><DataTable rows={p.data} columns={[
        { header: 'Message', lead: true, cell: (c) => <div className="max-w-md"><p className="font-medium">{c.title}</p><p className="text-xs text-muted">{c.body}</p></div> }, { header: 'Sent', cell: (c) => formatDateTime(c.createdAt) }, { header: 'To', cell: (c) => (c.audience === 'CUSTOMER' ? 'One customer' : `${c.recipients} customers`) },
        { header: 'Phone alerts', cell: (c) => `${c.pushSent} processed${c.pushPending ? `, ${c.pushPending} waiting` : ''}${c.pushFailed ? `, ${c.pushFailed} failed` : ''}` },
        { header: 'Status', cell: (c) => c.status === 'FAILED' ? <Badge tone="red">Failed</Badge> : c.status !== 'SENT' || c.pushPending ? <Badge tone="yellow">Sending</Badge> : <Badge tone="green">Done</Badge> },
      ]} /><Pager p={p.pagination} onPage={(n) => f.set({ page: String(n) })} /></> : <Empty icon={Megaphone} title="Nothing sent yet" />}</Loaded></Card>
      <Confirm open={!!ready} onClose={() => setReady(null)} loading={send.isPending} onConfirm={() => send.mutate(ready!)} title={ready?.audience === 'CUSTOMER' ? 'Send this message?' : 'Send to everyone who accepts offers?'} description="A sent message cannot be taken back." action="Send now"><div className="rounded-xl bg-slate-50 p-3 text-sm"><p className="font-semibold">{ready?.title}</p><p>{ready?.body}</p></div></Confirm>
    </>
  );
}
