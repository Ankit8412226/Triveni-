'use client';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import type { AdminCouponDto, CategoryDto, OrderStatus, UserDto } from '@apna-mart/shared-types';
import { api, messageOf } from './api';

export function useDebounced<T>(value: T, ms = 350): T {
  const [v, set] = useState(value);
  useEffect(() => { const t = setTimeout(() => set(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** Filters live in the address bar, so refresh, back and shared links keep them. Changing a filter returns to page 1. */
export function useFilters() {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const set = useCallback((changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(window.location.search);
    if (!('page' in changes)) next.delete('page');
    for (const [k, v] of Object.entries(changes)) if (v) next.set(k, v); else next.delete(k);
    const qs = next.toString();
    router.replace(qs ? `${path}?${qs}` : path, { scroll: false });
  }, [path, router]);
  return { get: (k: string) => params.get(k) ?? undefined, page: Math.max(1, Number(params.get('page')) || 1), set };
}

/** Search box state that writes to the filters once typing pauses. */
export function useSearchFilter(filters: ReturnType<typeof useFilters>, key = 'q') {
  const current = filters.get(key) ?? '';
  const [text, setText] = useState(current);
  const debounced = useDebounced(text);
  const { set } = filters;
  const last = useRef(current);
  useEffect(() => { if (debounced !== last.current) { last.current = debounced; set({ [key]: debounced || undefined }); } }, [debounced, key, set]);
  return [text, setText] as const;
}

export function usePage<T>(key: string, path: string, query: Record<string, string | number | undefined>, options: { enabled?: boolean; refetchInterval?: number } = {}) {
  return useQuery({ queryKey: [key, path, query], queryFn: () => api.page<T>(path, query), placeholderData: keepPreviousData, ...options });
}

/** A mutation that reports its outcome and refreshes whatever it affected. */
export function useAction<V = void, R = unknown>(fn: (v: V) => Promise<R>, opts: { success?: string; refresh?: string[]; onDone?: (r: R, v: V) => void } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (r, v) => {
      if (opts.success) toast.success(opts.success);
      opts.onDone?.(r, v);
      await Promise.all((opts.refresh ?? []).map((k) => qc.invalidateQueries({ queryKey: [k] })));
    },
    onError: async (e) => {
      toast.error(messageOf(e));
      // The screen may be out of date (someone else acted first), so refresh it too.
      await Promise.all((opts.refresh ?? []).map((k) => qc.invalidateQueries({ queryKey: [k] })));
    },
  });
}

export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => api.get<UserDto>('/auth/me'), staleTime: 60_000, retry: false });
export const useCategories = () => useQuery({ queryKey: ['categories'], queryFn: () => api.get<CategoryDto[]>('/admin/categories') });

export const useCoupons = () => useQuery({ queryKey: ['coupons'], queryFn: () => api.get<AdminCouponDto[]>('/admin/coupons') });

export interface OrderCounts { counts: Partial<Record<OrderStatus, number>>; latestNewOrderId: string | null; cancellationRequests: number }
/** Checked every 10 seconds, also in a background tab: this is what makes new orders ring. */
export const useOrderCounts = () => useQuery({ queryKey: ['order-counts'], queryFn: () => api.get<OrderCounts>('/admin/orders/counts'), refetchInterval: 10_000, refetchIntervalInBackground: true });
