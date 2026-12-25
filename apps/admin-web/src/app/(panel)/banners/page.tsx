'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Archive, Image as ImageIcon, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { BANNER_LINK_TYPES, type BannerDto } from '@apna-mart/shared-types';
import { formatDateTime } from '@apna-mart/shared-utils';
import { ImageUpload } from '@/components/image-upload';
import { LinkPicker } from '@/components/link-picker';
import { Button, Field, Input, Switch, Toggle } from '@/components/ui/controls';
import { Confirm, Dialog } from '@/components/ui/dialog';
import { Badge, Card, Empty, Loaded, PageHeader, Skeleton } from '@/components/ui/display';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';
import { fromInputDateTime, toInputDateTime } from '@/lib/utils';

const schema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(80), subtitle: z.string().trim().max(140), buttonText: z.string().trim().max(24), imageKey: z.string().min(1, 'Add a picture'),
  linkType: z.enum(BANNER_LINK_TYPES), linkId: z.string().optional(), displayOrder: z.number('Enter a number').int().min(0).max(9999), isActive: z.boolean(), start: z.string(), end: z.string(),
}).superRefine((v, c) => {
  if (v.linkType !== 'NONE' && !v.linkId) c.addIssue({ code: 'custom', path: ['linkId'], message: 'Choose what to open' });
  if (v.start && v.end && v.start >= v.end) c.addIssue({ code: 'custom', path: ['end'], message: 'Must be after the start' });
});
type Values = z.infer<typeof schema>;
const toBody = ({ start, end, linkId, ...v }: Values) => ({ ...v, linkId: v.linkType === 'NONE' ? null : linkId, startDate: fromInputDateTime(start), endDate: fromInputDateTime(end) });

const Preview = ({ b }: { b: { title: string; subtitle?: string; buttonText?: string; imageUrl?: string } }) => (
  <div className="relative aspect-[2/1] w-full overflow-hidden rounded-2xl bg-dark">{b.imageUrl && <img src={b.imageUrl} alt="" className="absolute inset-0 size-full object-cover" />}<div className="absolute inset-0 bg-gradient-to-r from-black/45 to-transparent to-60%" /><div className="relative flex h-full w-[58%] flex-col justify-center gap-1.5 p-4 text-white"><p className="line-clamp-3 text-lg font-bold leading-tight">{b.title || 'Banner title'}</p>{b.subtitle && <p className="line-clamp-2 text-xs">{b.subtitle}</p>}{b.buttonText && <span className="mt-1 w-fit rounded-full bg-accent px-3 py-1 text-xs font-semibold text-ink">{b.buttonText}</span>}</div></div>
);
function schedule(b: BannerDto) {
  const now = Date.now();
  if (!b.isActive) return <Badge>Off</Badge>;
  if (b.endDate && Date.parse(b.endDate) <= now) return <Badge tone="red">Ended</Badge>;
  if (b.startDate && Date.parse(b.startDate) > now) return <Badge tone="yellow">Starts {formatDateTime(b.startDate)}</Badge>;
  return <Badge tone="green">Showing now</Badge>;
}

function BannerForm({ banner, next, onClose }: { banner?: BannerDto; next: number; onClose: () => void }) {
  const [url, setUrl] = useState(banner?.imageUrl);
  const { register, control, handleSubmit, setValue, watch, formState: { errors } } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { title: banner?.title ?? '', subtitle: banner?.subtitle ?? '', buttonText: banner?.buttonText ?? '', imageKey: banner?.imageKey ?? '', linkType: banner?.linkType ?? 'NONE', linkId: banner?.linkId, displayOrder: banner?.displayOrder ?? next, isActive: banner?.isActive ?? true, start: toInputDateTime(banner?.startDate), end: toInputDateTime(banner?.endDate) } });
  const v = watch();
  const save = useAction((x: Values) => (banner ? api.patch(`/admin/banners/${banner.id}`, toBody(x)) : api.post('/admin/banners', toBody(x))), { success: banner ? 'Banner updated' : 'Banner added', refresh: ['banners'], onDone: onClose });
  return (
    <form onSubmit={handleSubmit((x) => save.mutate(x))} noValidate className="grid gap-6 md:grid-cols-2">
      <div className="space-y-4">
        <Field label="Title" error={errors.title?.message}><Input placeholder="Fresh Fruits and Vegetables" {...register('title')} /></Field>
        <Field label="Subtitle (optional)" error={errors.subtitle?.message}><Input {...register('subtitle')} /></Field>
        <Field label="Button text (optional)" error={errors.buttonText?.message}><Input placeholder="Shop now" {...register('buttonText')} /></Field>
        <LinkPicker type={v.linkType} id={v.linkId} error={errors.linkId?.message} onChange={(t, id) => { setValue('linkType', t); setValue('linkId', id, { shouldValidate: !!id }); }} />
        <div className="grid grid-cols-2 gap-3"><Field label="Show from (optional)"><Input type="datetime-local" {...register('start')} /></Field><Field label="Show until (optional)" error={errors.end?.message}><Input type="datetime-local" {...register('end')} /></Field></div>
        <Field label="Display order" error={errors.displayOrder?.message}><Input type="number" min="0" className="w-28" {...register('displayOrder', { valueAsNumber: true })} /></Field>
        <Controller control={control} name="isActive" render={({ field }) => <Switch label="Active" checked={field.value} onCheckedChange={field.onChange} />} />
      </div>
      <div className="space-y-5"><ImageUpload wide kind="banners" entityId={banner?.id} label="Picture" url={url} error={errors.imageKey?.message} hint="1400 x 700 works best. Keep the left side plain for the words." onUploaded={(r) => { setUrl(r.url); setValue('imageKey', r.key, { shouldValidate: true }); }} /><div><p className="mb-1.5 text-sm font-medium">Preview in the app</p><Preview b={{ ...v, imageUrl: url }} /></div></div>
      <div className="flex justify-end gap-2 md:col-span-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending}>{banner ? 'Save changes' : 'Add banner'}</Button></div>
    </form>
  );
}

export default function BannersPage() {
  const query = useQuery({ queryKey: ['banners'], queryFn: () => api.get<BannerDto[]>('/admin/banners') });
  const [editing, setEditing] = useState<BannerDto | 'new' | null>(null);
  const [archiving, setArchiving] = useState<BannerDto | null>(null);
  const status = useAction((v: { id: string; isActive: boolean }) => api.patch(`/admin/banners/${v.id}/status`, { isActive: v.isActive }), { refresh: ['banners'] });
  const archive = useAction((id: string) => api.delete(`/admin/banners/${id}`), { success: 'Banner archived', refresh: ['banners'], onDone: () => setArchiving(null) });
  const next = Math.max(0, ...(query.data ?? []).map((b) => b.displayOrder)) + 1;
  return (
    <>
      <PageHeader title="Banners" description="The sliding pictures at the top of the customer app"><Button disabled={!query.data} onClick={() => setEditing('new')}><Plus />Add banner</Button></PageHeader>
      <Loaded query={query} skeleton={<div className="grid gap-4 md:grid-cols-2"><Skeleton className="h-64" /><Skeleton className="h-64" /></div>}>{(rows) => rows.length ? (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{rows.map((b) => <li key={b.id}><Card className="p-3"><Preview b={b} /><div className="mt-3 flex items-center gap-2">{schedule(b)}<div className="ml-auto flex items-center gap-1"><Toggle aria-label={`${b.title} is active`} checked={b.isActive} disabled={status.isPending && status.variables?.id === b.id} onCheckedChange={(isActive) => status.mutate({ id: b.id, isActive })} /><Button size="icon" variant="ghost" aria-label={`Edit ${b.title}`} onClick={() => setEditing(b)}><Pencil /></Button><Button size="icon" variant="ghost" aria-label={`Archive ${b.title}`} onClick={() => setArchiving(b)}><Archive /></Button></div></div></Card></li>)}</ul>
      ) : <Card><Empty icon={ImageIcon} title="No banners yet" text="Five ready-made pictures are in the project's assets/banners folder." /></Card>}</Loaded>
      <Dialog wide open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add banner' : 'Edit banner'}>{editing && <BannerForm banner={editing === 'new' ? undefined : editing} next={next} onClose={() => setEditing(null)} />}</Dialog>
      <Confirm danger open={!!archiving} onClose={() => setArchiving(null)} loading={archive.isPending} onConfirm={() => archive.mutate(archiving!.id)} title="Archive this banner?" description="It is removed for good. To hide it for a while, turn off Active instead." action="Archive" />
    </>
  );
}
