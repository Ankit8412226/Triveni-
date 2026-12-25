'use client';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Eye, EyeOff, LoaderCircle, Search } from 'lucide-react';
import { Children, cloneElement, isValidElement, useId, useState, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

const button = cva('inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0', {
  variants: {
    variant: {
      primary: 'bg-primary text-white hover:bg-dark', outline: 'border border-line bg-white hover:bg-slate-50', ghost: 'hover:bg-slate-100',
      danger: 'bg-danger text-white hover:bg-red-700', dangerOutline: 'border border-red-200 bg-white text-danger hover:bg-red-50',
    },
    size: { md: 'h-11 px-4 text-sm', sm: 'h-9 px-3 text-sm', icon: 'size-10' },
  },
  defaultVariants: { variant: 'primary', size: 'md' },
});
type ButtonProps = ComponentProps<'button'> & VariantProps<typeof button> & { loading?: boolean; asChild?: boolean };
export function Button({ className, variant, size, loading, asChild, children, disabled, type = 'button', ...p }: ButtonProps) {
  const cls = cn(button({ variant, size }), className);
  if (asChild) return <Slot className={cls} {...p}>{children}</Slot>;
  return <button type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...p}>{loading && <LoaderCircle className="animate-spin" />}{children}</button>;
}

const box = 'w-full rounded-xl border border-line bg-white px-3 text-sm placeholder:text-slate-400 focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-offset-0 disabled:bg-slate-50 aria-[invalid=true]:border-danger';
export const Input = ({ className, ...p }: ComponentProps<'input'>) => <input className={cn(box, 'h-11', className)} {...p} />;
/** Password box with an eye button to check what was typed. */
export function PasswordInput({ className, ...p }: Omit<ComponentProps<'input'>, 'type'>) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <Input {...p} type={shown ? 'text' : 'password'} autoCapitalize="none" spellCheck={false} className={cn('pr-12', className)} />
      <button type="button" aria-label={shown ? 'Hide password' : 'Show password'} onClick={() => setShown(!shown)} className="absolute right-0.5 top-0.5 flex size-10 items-center justify-center rounded-xl text-muted hover:text-ink">{shown ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</button>
    </div>
  );
}
export const Textarea = ({ className, ...p }: ComponentProps<'textarea'>) => <textarea className={cn(box, 'min-h-24 py-2.5', className)} {...p} />;
export const Select = ({ className, ...p }: ComponentProps<'select'>) => <select className={cn(box, 'h-11 pr-8', className)} {...p} />;
export const SearchInput = ({ className, ...p }: ComponentProps<'input'>) => (
  <div className={cn('relative', className)}><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" /><Input type="search" className="pl-9" aria-label={p.placeholder} {...p} /></div>
);

/** Label, hint and error, wired to the control for screen readers. */
export function Field({ label, error, hint, children, className }: { label: string; error?: string; hint?: string; children: ReactNode; className?: string }) {
  const id = useId();
  const child = Children.only(children) as ReactElement<Record<string, unknown>>;
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      {isValidElement(child) && cloneElement(child, { id, 'aria-invalid': !!error, 'aria-describedby': error || hint ? `${id}-d` : undefined })}
      {(error || hint) && <p id={`${id}-d`} className={cn('text-xs', error ? 'text-danger' : 'text-muted')} role={error ? 'alert' : undefined}>{error ?? hint}</p>}
    </div>
  );
}

export function Switch({ label, hint, ...p }: ComponentProps<typeof SwitchPrimitive.Root> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-4">
      <label htmlFor={id} className="text-sm font-medium">{label}{hint && <span className="block text-xs font-normal text-muted">{hint}</span>}</label>
      <Toggle id={id} {...p} />
    </div>
  );
}
export const Toggle = (p: ComponentProps<typeof SwitchPrimitive.Root>) => (
  <SwitchPrimitive.Root {...p} className="relative h-7 w-12 shrink-0 rounded-full bg-slate-300 transition-colors data-[state=checked]:bg-primary disabled:opacity-50">
    <SwitchPrimitive.Thumb className="block size-5 translate-x-1 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-6" />
  </SwitchPrimitive.Root>
);

export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; label: string; items: { value: T; label: string; count?: number; alert?: boolean }[] }) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
      {items.map((t) => (
        <button key={t.value} type="button" aria-pressed={t.value === value} onClick={() => onChange(t.value)} className={cn('flex h-9 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-medium text-muted hover:text-ink', t.value === value && 'bg-white text-dark shadow-sm')}>
          {t.label}{!!t.count && <span className={cn('min-w-5 rounded-full px-1.5 text-center text-xs leading-5', t.alert ? 'bg-accent text-ink' : 'bg-slate-200 text-ink')}>{t.count}</span>}
        </button>
      ))}
    </div>
  );
}
