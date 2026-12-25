'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { Archive, Pencil, Plus, Tags } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import type { CategoryDto } from '@apna-mart/shared-types';
import { categoryBody } from '@apna-mart/validation';
import { ImageUpload } from '@/components/image-upload';
import { Button, Field, Input, Select, Switch, Textarea, Toggle } from '@/components/ui/controls';
import { Dialog } from '@/components/ui/dialog';
import { Card, Empty, Loaded, PageHeader, Skeleton } from '@/components/ui/display';
import { api } from '@/lib/api';
import { useAction, useCategories } from '@/lib/hooks';

const KEYS = ['categories', 'products', 'summary'];
const schema = categoryBody.extend({ imageKey: z.string().min(1, 'Add a picture'), description: z.string().max(500), displayOrder: z.number('Enter a number').int().min(0).max(9999) });
type Values = z.output<typeof schema>;

function CategoryForm({ category, next, onClose }: { category?: CategoryDto; next: number; onClose: () => void }) {
  const [url, setUrl] = useState(category?.imageUrl);
  const { register, control, handleSubmit, setValue, formState: { errors } } = useForm<z.input<typeof schema>, unknown, Values>({ resolver: zodResolver(schema), defaultValues: { name: category?.name ?? '', imageKey: category?.imageKey ?? '', description: category?.description ?? '', displayOrder: category?.displayOrder ?? next, isActive: category?.isActive ?? true } });
  const save = useAction((v: Values) => (category ? api.patch(`/admin/categories/${category.id}`, v) : api.post('/admin/categories', v)), { success: category ? 'Category updated' : 'Category added', refresh: KEYS, onDone: onClose });
  return (
    <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate className="space-y-4">
      <ImageUpload kind="categories" entityId={category?.id} label="Picture" url={url} error={errors.imageKey?.message} onUploaded={(r) => { setUrl(r.url); setValue('imageKey', r.key, { shouldValidate: true }); }} />
      <Field label="Name" error={errors.name?.message}><Input placeholder="Vegetables" {...register('name')} /></Field>
      <Field label="Description (optional)" error={errors.description?.message}><Textarea className="min-h-20" {...register('description')} /></Field>
      <Field label="Display order" hint="Lower numbers come first" error={errors.displayOrder?.message}><Input type="number" min="0" className="w-28" {...register('displayOrder', { valueAsNumber: true })} /></Field>
      <Controller control={control} name="isActive" render={({ field }) => <Switch label="Active" hint="Turning this off also hides its products" checked={field.value} onCheckedChange={field.onChange} />} />
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending}>{category ? 'Save changes' : 'Add category'}</Button></div>
    </form>
  );
}

export default function CategoriesPage() {
  const query = useCategories();
  const [editing, setEditing] = useState<CategoryDto | 'new' | null>(null);
  const [archiving, setArchiving] = useState<CategoryDto | null>(null);
  const [moveTo, setMoveTo] = useState('');
  const status = useAction((v: { id: string; isActive: boolean }) => api.patch(`/admin/categories/${v.id}/status`, { isActive: v.isActive }), { refresh: KEYS });
  const archive = useAction((id: string) => api.delete(`/admin/categories/${id}`, { moveTo }), { success: 'Category archived', refresh: KEYS, onDone: () => setArchiving(null) });
  const next = Math.max(0, ...(query.data ?? []).map((c) => c.displayOrder)) + 1;
  const mustMove = !!archiving?.productCount;
  return (
    <>
      <PageHeader title="Categories" description="How products are grouped in the app"><Button disabled={!query.data} onClick={() => setEditing('new')}><Plus />Add category</Button></PageHeader>
      <Loaded query={query} skeleton={<div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-64" />)}</div>}>{(rows) => rows.length ? (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">{rows.map((c) => (
          <li key={c.id}><Card className="flex h-full flex-col overflow-hidden p-0">
            <img src={c.imageUrl} alt="" className={`aspect-[4/3] w-full object-cover ${c.isActive ? '' : 'opacity-40 grayscale'}`} />
            <div className="flex flex-1 flex-col p-4"><div className="flex items-start justify-between gap-2"><h2 className="font-medium leading-tight">{c.name}</h2><Toggle aria-label={`${c.name} is active`} checked={c.isActive} disabled={status.isPending && status.variables?.id === c.id} onCheckedChange={(isActive) => status.mutate({ id: c.id, isActive })} /></div>
              <Link href={`/products?category=${c.id}`} className="mt-1 text-sm text-primary hover:underline">{c.productCount} product{c.productCount === 1 ? '' : 's'}</Link>
              <div className="mt-auto flex gap-1 pt-3"><Button size="sm" variant="outline" className="flex-1" onClick={() => setEditing(c)}><Pencil />Edit</Button><Button size="icon" className="size-9" variant="ghost" aria-label={`Archive ${c.name}`} onClick={() => { setMoveTo(''); setArchiving(c); }}><Archive /></Button></div></div>
          </Card></li>
        ))}</ul>
      ) : <Card><Empty icon={Tags} title="No categories yet" text="Start with groups like Fruits, Vegetables or Dairy. Ready-made pictures are in the project's assets/categories folder." /></Card>}</Loaded>
      <Dialog open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add category' : 'Edit category'}>{editing && <CategoryForm category={editing === 'new' ? undefined : editing} next={next} onClose={() => setEditing(null)} />}</Dialog>
      <Dialog open={!!archiving} onClose={() => setArchiving(null)} title={`Archive ${archiving?.name}?`} description={mustMove ? `Its ${archiving?.productCount} products must move to another category first.` : 'It is removed from the app for good. To hide it for a while, turn off Active instead.'}>
        {mustMove && <Field label="Move products to"><Select value={moveTo} onChange={(e) => setMoveTo(e.target.value)}><option value="">Choose a category</option>{query.data?.filter((c) => c.id !== archiving?.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>}
        <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={() => setArchiving(null)}>Go back</Button><Button variant="danger" disabled={mustMove && !moveTo} loading={archive.isPending} onClick={() => archive.mutate(archiving!.id)}>{mustMove ? 'Move and archive' : 'Archive'}</Button></div>
      </Dialog>
    </>
  );
}
