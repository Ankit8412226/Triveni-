'use client';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { BannerLinkType, CustomerSummaryDto, ProductDto } from '@apna-mart/shared-types';
import { couponOffer, formatPaise, formatUnit } from '@apna-mart/shared-utils';
import { api } from '@/lib/api';
import { useCategories, useCoupons, useDebounced, usePage } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { Button, Field, SearchInput, Select } from './ui/controls';

/** Type to search, tap to choose. Used wherever one record must be picked from many. */
function Picker<T extends { id: string }>({ label, path, value, onChange, describe, error }: { label: string; path: string; value?: string; onChange: (id?: string) => void; describe: (t: T) => string; error?: string }) {
  const [q, setQ] = useState('');
  const search = useDebounced(q);
  const list = usePage<T>('picker', path, { q: search || undefined, isActive: 'true', limit: 6 }, { enabled: !value });
  const chosen = useQuery({ queryKey: ['picker-item', path, value], queryFn: () => api.get<T>(`${path}/${value}`), enabled: !!value });
  if (value) return (
    <div className="space-y-1.5"><span className="block text-sm font-medium">{label}</span><div className="flex items-center justify-between gap-2 rounded-xl border border-primary bg-light px-3 py-1.5 text-sm"><span>{chosen.data ? describe(chosen.data) : 'Loading...'}</span><Button size="sm" variant="ghost" onClick={() => onChange(undefined)}>Change</Button></div></div>
  );
  return (
    <div className="space-y-1.5">
      <span className="block text-sm font-medium">{label}</span>
      <SearchInput placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="max-h-52 divide-y divide-line overflow-y-auto rounded-xl border border-line">
        {list.data?.data.map((t) => <li key={t.id}><button type="button" className="w-full px-3 py-2.5 text-left text-sm hover:bg-light" onClick={() => onChange(t.id)}>{describe(t)}</button></li>)}
        {list.data?.data.length === 0 && <li className="px-3 py-3 text-sm text-muted">Nothing found</li>}
      </ul>
      {error && <p role="alert" className={cn('text-xs text-danger')}>{error}</p>}
    </div>
  );
}
export const CustomerPicker = (p: { value?: string; onChange: (id?: string) => void }) => <Picker<CustomerSummaryDto> label="Customer" path="/admin/customers" describe={(c) => `${c.name}, ${c.phone}`} {...p} />;

export function LinkPicker({ type, id, onChange, error }: { type: BannerLinkType; id?: string; onChange: (type: BannerLinkType, id?: string) => void; error?: string }) {
  const categories = useCategories(), coupons = useCoupons();
  return (
    <div className="space-y-4">
      <Field label="When tapped, open"><Select value={type} onChange={(e) => onChange(e.target.value as BannerLinkType)}><option value="NONE">Nothing</option><option value="CATEGORY">A category</option><option value="PRODUCT">A product</option><option value="COUPON">A coupon</option></Select></Field>
      {type === 'CATEGORY' && <Field label="Category" error={error}><Select value={id ?? ''} onChange={(e) => onChange(type, e.target.value || undefined)}><option value="">Choose a category</option>{categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>}
      {type === 'COUPON' && <Field label="Coupon" error={error} hint={coupons.data?.length === 0 ? 'Make one on the Coupons page first' : undefined}><Select value={id ?? ''} onChange={(e) => onChange(type, e.target.value || undefined)}><option value="">Choose a coupon</option>{coupons.data?.map((c) => <option key={c.id} value={c.id}>{c.code}, {couponOffer(c)}</option>)}</Select></Field>}
      {type === 'PRODUCT' && <Picker<ProductDto> label="Product" path="/admin/products" value={id} onChange={(v) => onChange(type, v)} error={error} describe={(p) => `${p.name}, ${formatUnit(p.unitValue, p.unit)}, ${formatPaise(p.priceInPaise)}`} />}
    </div>
  );
}
