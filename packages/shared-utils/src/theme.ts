import type { OrderStatus } from '@apna-mart/shared-types';

export const BRAND = { name: 'Apna Mart', company: 'Triveni Enterprises', byline: 'By Triveni Enterprises', tagline: 'Ghar Ka Har Saman, Ab Ghar Tak.' } as const;
export const COLORS = {
  primary: '#15803D', dark: '#14532D', light: '#DCFCE7', accent: '#FFB703', background: '#F8FAFC',
  white: '#FFFFFF', text: '#17251B', muted: '#64748B', error: '#DC2626', border: '#E2E8F0',
} as const;

export const STATUS_COLORS: Record<OrderStatus, { bg: string; fg: string }> = {
  PLACED: { bg: '#FEF3C7', fg: '#92400E' }, ACCEPTED: { bg: '#DBEAFE', fg: '#1E40AF' }, PREPARING: { bg: '#E0E7FF', fg: '#3730A3' },
  READY_FOR_DELIVERY: { bg: '#CFFAFE', fg: '#155E75' }, ASSIGNED: { bg: '#F3E8FF', fg: '#6B21A8' }, OUT_FOR_DELIVERY: { bg: '#FFEDD5', fg: '#9A3412' },
  DELIVERED: { bg: '#DCFCE7', fg: '#14532D' }, CANCELLED: { bg: '#F1F5F9', fg: '#475569' }, REJECTED: { bg: '#FEE2E2', fg: '#991B1B' },
  DELIVERY_FAILED: { bg: '#FEE2E2', fg: '#991B1B' },
};
