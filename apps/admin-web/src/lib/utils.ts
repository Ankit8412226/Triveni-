import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { istDateKey, istTimeOfDay } from '@apna-mart/shared-utils';

export const cn = (...v: ClassValue[]) => twMerge(clsx(v));
/** Date-time inputs always mean India time, even if the owner is travelling. */
export const toInputDateTime = (iso?: string | null) => (iso ? `${istDateKey(new Date(iso))}T${istTimeOfDay(new Date(iso))}` : '');
export const fromInputDateTime = (v?: string) => (v ? new Date(`${v}:00+05:30`).toISOString() : null);
export const compact = (n: number) => new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
