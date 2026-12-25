'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import type { SettingsDto } from '@apna-mart/shared-types';
import { rupeesToPaise } from '@apna-mart/shared-utils';
import { settingsPatch } from '@apna-mart/validation';
import { ImageUpload } from '@/components/image-upload';
import { Button, Field, Input, Switch, Textarea } from '@/components/ui/controls';
import { Card, Loaded, PageHeader } from '@/components/ui/display';
import { api } from '@/lib/api';
import { useAction } from '@/lib/hooks';

const rupees = z.number('Enter an amount').min(0, 'Cannot be negative').max(100_000);
const schema = settingsPatch.required().omit({ minimumOrderInPaise: true, deliveryChargeInPaise: true, freeDeliveryThresholdInPaise: true }).extend({ minimum: rupees, charge: rupees, freeAbove: rupees, estimatedDeliveryMinutes: z.number('Enter minutes').int().min(0).max(10_080) });
type In = z.input<typeof schema>;
type Out = z.output<typeof schema>;
const fromDto = (s: SettingsDto): In => ({ ...s, logoKey: s.logoKey ?? null, minimum: s.minimumOrderInPaise / 100, charge: s.deliveryChargeInPaise / 100, freeAbove: s.freeDeliveryThresholdInPaise / 100 });
const toBody = ({ minimum, charge, freeAbove, ...v }: Out) => ({ ...v, minimumOrderInPaise: rupeesToPaise(minimum), deliveryChargeInPaise: rupeesToPaise(charge), freeDeliveryThresholdInPaise: rupeesToPaise(freeAbove) });
const Section = ({ title, text, children }: { title: string; text: string; children: ReactNode }) => <Card className="grid gap-5 lg:grid-cols-[260px_1fr]"><div><h2 className="font-semibold">{title}</h2><p className="mt-1 text-sm text-muted">{text}</p></div><div className="grid gap-4 sm:grid-cols-2">{children}</div></Card>;

function SettingsForm({ settings }: { settings: SettingsDto }) {
  const [logo, setLogo] = useState(settings.logoUrl);
  const { register, control, handleSubmit, reset, setValue, formState: { errors, isDirty } } = useForm<In, unknown, Out>({ resolver: zodResolver(schema), defaultValues: fromDto(settings) });
  const save = useAction((v: Out) => api.patch<SettingsDto>('/admin/settings', toBody(v)), { success: 'Settings saved. The apps use them from now on.', refresh: ['settings-public'], onDone: (s) => reset(fromDto(s)) });
  useEffect(() => { const warn = (e: BeforeUnloadEvent) => { if (isDirty) e.preventDefault(); }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [isDirty]);
  const toggle = (name: 'acceptingOrders' | 'enforceStoreHours', label: string, hint: string) => <div className="sm:col-span-2"><Controller control={control} name={name} render={({ field }) => <Switch label={label} hint={hint} checked={field.value} onCheckedChange={field.onChange} />} /></div>;
  const money = (name: 'minimum' | 'charge' | 'freeAbove', label: string, hint: string) => <Field label={label} hint={hint} error={errors[name]?.message}><Input type="number" inputMode="decimal" step="0.01" min="0" {...register(name, { valueAsNumber: true })} /></Field>;
  return (
    <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate className="space-y-4 pb-24">
      <Section title="Taking orders" text="Switch orders off when the store is closed or too busy. Customers can still browse.">
        {toggle('acceptingOrders', 'Accept orders', 'Off means no one can place a new order')}{toggle('enforceStoreHours', 'Only during opening hours', 'Automatically stops orders outside the times below')}
        <Field label="Opens at" error={errors.openingTime?.message}><Input type="time" {...register('openingTime')} /></Field><Field label="Closes at" error={errors.closingTime?.message}><Input type="time" {...register('closingTime')} /></Field>
      </Section>
      <Section title="Delivery and charges" text="Amounts are in rupees. Changes apply to new orders only.">
        {money('minimum', 'Minimum order', '0 means no minimum')}{money('charge', 'Delivery charge', 'Added to every order')}{money('freeAbove', 'Free delivery from', '0 means delivery is never free')}
        <Field label="Estimated delivery time (minutes)" hint="0 hides it from customers" error={errors.estimatedDeliveryMinutes?.message}><Input type="number" min="0" {...register('estimatedDeliveryMinutes', { valueAsNumber: true })} /></Field>
      </Section>
      <Section title="Store details" text="Shown in the app and on receipts.">
        <Field label="Store name" error={errors.storeName?.message}><Input {...register('storeName')} /></Field><Field label="Company name" error={errors.companyName?.message}><Input {...register('companyName')} /></Field>
        <Field className="sm:col-span-2" label="Address" error={errors.storeAddress?.message}><Textarea className="min-h-20" {...register('storeAddress')} /></Field>
        <Field label="Contact number" error={errors.contactNumber?.message}><Input type="tel" {...register('contactNumber')} /></Field><Field label="WhatsApp number" error={errors.whatsappNumber?.message}><Input type="tel" {...register('whatsappNumber')} /></Field><Field label="Support email" error={errors.supportEmail?.message}><Input type="email" {...register('supportEmail')} /></Field>
        <div className="sm:col-span-2"><ImageUpload kind="branding" label="Store logo" url={logo} hint="Leave empty to use the Apna Mart logo" onUploaded={(r) => { setLogo(r.url); setValue('logoKey', r.key, { shouldDirty: true }); }} />{logo && <Button size="sm" variant="ghost" onClick={() => { setLogo(undefined); setValue('logoKey', null, { shouldDirty: true }); }}>Remove logo</Button>}</div>
      </Section>
      <Section title="Policies" text="Customers read these in the app. The app stores require a privacy policy.">{([['cancellationPolicy', 'Cancellation policy'], ['privacyPolicy', 'Privacy policy'], ['termsAndConditions', 'Terms and conditions']] as const).map(([k, l]) => <Field key={k} className="sm:col-span-2" label={l} error={errors[k]?.message}><Textarea className="min-h-36" {...register(k)} /></Field>)}</Section>
      {isDirty && <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-end gap-2 border-t border-line bg-white p-3 lg:left-60"><span className="mr-auto pl-2 text-sm text-muted">You have unsaved changes</span><Button variant="outline" onClick={() => { reset(); setLogo(settings.logoUrl); }}>Discard</Button><Button type="submit" loading={save.isPending}>Save settings</Button></div>}
    </form>
  );
}

export default function SettingsPage() {
  // Not refreshed in the background: that would overwrite what is being typed.
  const query = useQuery({ queryKey: ['settings'], queryFn: () => api.get<SettingsDto>('/admin/settings'), staleTime: Infinity, gcTime: 0 });
  return <><PageHeader title="Store settings" description="Everything here changes without touching the code" /><Loaded query={query}>{(s) => <SettingsForm settings={s} />}</Loaded></>;
}
