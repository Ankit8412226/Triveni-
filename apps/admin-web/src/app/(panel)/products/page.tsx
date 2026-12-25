'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { Archive, Package, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { PRODUCT_UNITS, type CategoryDto, type ProductDto } from '@apna-mart/shared-types';
import { formatPaise, formatUnit, rupeesToPaise } from '@apna-mart/shared-utils';
import { productBody } from '@apna-mart/validation';
import { ImageUpload } from '@/components/image-upload';
import { Button, Field, Input, SearchInput, Select, Switch, Textarea, Toggle } from '@/components/ui/controls';
import { Confirm, Dialog } from '@/components/ui/dialog';
import { Badge, Card, DataTable, Empty, Loaded, PageHeader, Pager, Thumb } from '@/components/ui/display';
import { api } from '@/lib/api';
import { useAction, useCategories, useFilters, usePage, useSearchFilter } from '@/lib/hooks';

const KEYS = ['products', 'categories', 'summary'];
const schema = productBody.omit({ priceInPaise: true, searchKeywords: true }).extend({
  categoryId: z.string().min(1, 'Choose a category'), imageKey: z.string().min(1, 'Add a picture'), description: z.string().max(1000),
  price: z.number('Enter the price').positive('Price must be above zero').max(100_000), unitValue: z.number('Enter the amount').positive('Must be above zero').max(10_000), displayOrder: z.number('Enter a number').int().min(0).max(9999), keywords: z.string().max(400),
});
const toBody = ({ price, keywords, ...v }: z.output<typeof schema>) => ({ ...v, priceInPaise: rupeesToPaise(price), searchKeywords: [...new Set(keywords.split(',').map((k) => k.trim()).filter(Boolean))] });

function ProductForm({ product, categories, onClose }: { product?: ProductDto; categories: CategoryDto[]; onClose: () => void }) {
  const [imageUrl, setImageUrl] = useState(product?.imageUrl);
  const { register, control, handleSubmit, watch, setValue, formState: { errors } } = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: product ? { name: product.name, categoryId: product.categoryId, imageKey: product.imageKey, description: product.description ?? '', price: product.priceInPaise / 100, unit: product.unit, unitValue: product.unitValue, isActive: product.isActive, isFeatured: product.isFeatured, isPopular: product.isPopular, displayOrder: product.displayOrder, keywords: product.searchKeywords.join(', ') }
      : { name: '', categoryId: '', imageKey: '', description: '', unit: 'kg', unitValue: 1, isActive: true, isFeatured: false, isPopular: false, displayOrder: 0, keywords: '' },
  });
  const save = useAction((v: z.output<typeof schema>) => (product ? api.patch(`/admin/products/${product.id}`, toBody(v)) : api.post('/admin/products', toBody(v))), { success: product ? 'Product updated' : 'Product added', refresh: KEYS, onDone: onClose });
  const v = watch();
  const toggle = (name: 'isActive' | 'isFeatured' | 'isPopular', label: string, hint: string) => <Controller control={control} name={name} render={({ field }) => <Switch label={label} hint={hint} checked={field.value} onCheckedChange={field.onChange} />} />;
  return (
    <form onSubmit={handleSubmit((x) => save.mutate(x))} noValidate className="grid gap-6 md:grid-cols-[1fr_200px]">
      <div className="space-y-4">
        <Field label="Product name" error={errors.name?.message}><Input placeholder="Aata" {...register('name')} /></Field>
        <Field label="Category" error={errors.categoryId?.message}><Select {...register('categoryId')}><option value="">Choose a category</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Price (₹)" error={errors.price?.message}><Input type="number" inputMode="decimal" step="0.01" min="0" placeholder="40" {...register('price', { valueAsNumber: true })} /></Field>
          <Field label="Amount" error={errors.unitValue?.message}><Input type="number" inputMode="decimal" step="any" min="0" {...register('unitValue', { valueAsNumber: true })} /></Field>
          <Field label="Unit"><Select {...register('unit')}>{PRODUCT_UNITS.map((u) => <option key={u}>{u}</option>)}</Select></Field>
        </div>
        <Field label="Other names for search" hint="Separate with commas, for example: atta, आटा, wheat flour" error={errors.keywords?.message}><Input {...register('keywords')} /></Field>
        <Field label="Description (optional)" error={errors.description?.message}><Textarea className="min-h-20" {...register('description')} /></Field>
        <div className="space-y-3 rounded-2xl bg-slate-50 p-4">{toggle('isActive', 'Active', 'Customers can see and order it')}{toggle('isFeatured', 'Featured', 'Shown under Featured on the home screen')}{toggle('isPopular', 'Popular', 'Shown under Popular on the home screen')}</div>
        <Field label="Display order" hint="Lower numbers come first" error={errors.displayOrder?.message}><Input type="number" min="0" className="w-28" {...register('displayOrder', { valueAsNumber: true })} /></Field>
      </div>
      <div className="space-y-5">
        <ImageUpload kind="products" entityId={product?.id} label="Picture" url={imageUrl} error={errors.imageKey?.message} hint="A square picture looks best" onUploaded={(r) => { setImageUrl(r.url); setValue('imageKey', r.key, { shouldValidate: true, shouldDirty: true }); }} />
        <div><p className="mb-1.5 text-sm font-medium">Preview in the app</p><div className="w-40 rounded-2xl border border-line bg-white p-2.5 shadow-card">{imageUrl ? <img src={imageUrl} alt="" className="aspect-square w-full rounded-xl object-cover" /> : <div className="aspect-square rounded-xl bg-slate-100" />}<p className="mt-2 truncate text-sm font-medium">{v.name || 'Product name'}</p><p className="text-xs text-muted">{v.unitValue > 0 ? formatUnit(v.unitValue, v.unit) : ''}</p><div className="mt-1.5 flex items-center justify-between"><span className="text-sm font-semibold">{v.price > 0 ? formatPaise(rupeesToPaise(v.price)) : '₹0'}</span><span className="rounded-lg border border-primary px-2.5 py-0.5 text-xs font-semibold text-primary">ADD</span></div></div></div>
      </div>
      <div className="flex justify-end gap-2 md:col-span-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending}>{product ? 'Save changes' : 'Add product'}</Button></div>
    </form>
  );
}

export default function ProductsPage() {
  const f = useFilters();
  const [q, setQ] = useSearchFilter(f);
  const categories = useCategories();
  const [editing, setEditing] = useState<ProductDto | 'new' | null>(null);
  const [archiving, setArchiving] = useState<ProductDto | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const show = f.get('show');
  const archived = show === 'archived';
  const products = usePage<ProductDto>('products', '/admin/products', { q: f.get('q'), categoryId: f.get('category'), isActive: show === 'active' ? 'true' : show === 'inactive' ? 'false' : undefined, archived: archived ? 'true' : undefined, sort: f.get('sort'), page: f.page, limit: 20 });
  const status = useAction((v: { id: string; isActive: boolean }) => api.patch(`/admin/products/${v.id}/status`, { isActive: v.isActive }), { refresh: KEYS });
  const bulk = useAction((isActive: boolean) => api.patch('/admin/products/bulk-status', { ids: [...selected], isActive }), { success: 'Products updated', refresh: KEYS, onDone: () => setSelected(new Set()) });
  const archive = useAction((id: string) => api.delete(`/admin/products/${id}`), { success: 'Product archived', refresh: KEYS, onDone: () => setArchiving(null) });
  const change = (values: Record<string, string | undefined>) => { setSelected(new Set()); f.set(values); };
  const pick = (id: string) => setSelected((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const rows = products.data?.data ?? [];
  const allOnPage = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const noCategories = categories.data?.length === 0;
  return (
    <>
      <PageHeader title="Products" description="What customers can order, with today's prices"><Button disabled={!categories.data || noCategories} onClick={() => setEditing('new')}><Plus />Add product</Button></PageHeader>
      <Card className="p-0">
        <div className="flex flex-wrap gap-2 border-b border-line p-4">
          <SearchInput className="min-w-56 flex-1" placeholder="Search products" value={q} onChange={(e) => { setSelected(new Set()); setQ(e.target.value); }} />
          <Select aria-label="Category" className="w-auto" value={f.get('category') ?? ''} onChange={(e) => change({ category: e.target.value })}><option value="">All categories</option>{categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          <Select aria-label="Status" className="w-auto" value={show ?? ''} onChange={(e) => change({ show: e.target.value })}><option value="">Active and inactive</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="archived">Archived</option></Select>
          <Select aria-label="Sort" className="w-auto" value={f.get('sort') ?? ''} onChange={(e) => change({ sort: e.target.value })}><option value="">Display order</option><option value="name">Name A to Z</option><option value="-name">Name Z to A</option><option value="priceInPaise">Price, low to high</option><option value="-priceInPaise">Price, high to low</option><option value="-createdAt">Newest first</option><option value="createdAt">Oldest first</option></Select>
        </div>
        {!archived && rows.length > 0 && <div className="flex min-h-14 flex-wrap items-center gap-3 border-b border-line bg-slate-50/70 px-4 py-2 text-sm"><label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-primary" checked={allOnPage} onChange={() => setSelected(allOnPage ? new Set() : new Set(rows.map((r) => r.id)))} />{selected.size ? `${selected.size} selected` : 'Select all on this page'}</label>{selected.size > 0 && <><Button size="sm" variant="outline" disabled={bulk.isPending} onClick={() => bulk.mutate(true)}>Activate</Button><Button size="sm" variant="outline" disabled={bulk.isPending} onClick={() => bulk.mutate(false)}>Deactivate</Button></>}</div>}
        <Loaded query={products}>{(p) => p.data.length ? <>
          <DataTable stale={products.isPlaceholderData} rows={p.data} columns={[
            { header: 'Product', lead: true, cell: (r) => <div className="flex items-center gap-3">{!archived && <input type="checkbox" className="size-4 accent-primary" aria-label={`Select ${r.name}`} checked={selected.has(r.id)} onChange={() => pick(r.id)} />}<Thumb src={r.imageUrl} /><div><p className="font-medium">{r.name}</p><p className="text-xs text-muted">{formatUnit(r.unitValue, r.unit)}</p></div></div> },
            { header: 'Category', cell: (r) => r.categoryName }, { header: 'Price', cell: (r) => <span className="font-medium">{formatPaise(r.priceInPaise)}</span> },
            { header: 'Highlights', cell: (r) => <span className="flex gap-1">{r.isFeatured && <Badge tone="green">Featured</Badge>}{r.isPopular && <Badge tone="yellow">Popular</Badge>}{!r.isFeatured && !r.isPopular && <span className="text-muted">None</span>}</span> },
            { header: 'Active', cell: (r) => archived ? <Badge>Archived</Badge> : <Toggle aria-label={`${r.name} is active`} checked={r.isActive} disabled={status.isPending && status.variables?.id === r.id} onCheckedChange={(isActive) => status.mutate({ id: r.id, isActive })} /> },
            { header: '', cell: (r) => archived ? null : <div className="flex justify-end gap-1"><Button size="sm" variant="outline" onClick={() => setEditing(r)}><Pencil />Edit</Button><Button size="icon" variant="ghost" aria-label={`Archive ${r.name}`} onClick={() => setArchiving(r)}><Archive /></Button></div> },
          ]} /><Pager p={p.pagination} onPage={(n) => change({ page: String(n) })} /></>
          : <Empty icon={Package} title={noCategories ? 'Add a category first' : 'No products found'} text={noCategories ? 'Every product belongs to a category.' : 'Add your first product, or clear the filters.'} />}</Loaded>
      </Card>
      <Dialog wide open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add product' : 'Edit product'}>{editing && categories.data && <ProductForm product={editing === 'new' ? undefined : editing} categories={categories.data} onClose={() => setEditing(null)} />}</Dialog>
      <Confirm danger open={!!archiving} onClose={() => setArchiving(null)} onConfirm={() => archive.mutate(archiving!.id)} loading={archive.isPending} title={`Archive ${archiving?.name}?`} description="It is removed from the app for good; past orders keep it. To hide it for a while, turn off Active instead." action="Archive" />
    </>
  );
}
