import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { Linking } from 'react-native';
import type { AddressDto, ApiPage, BannerDto, CategoryDto, CouponDto, NotificationDto, OrderDto, ProductDto, PublicSettingsDto, TimelineEntryDto } from '@apna-mart/shared-types';
import { ACTIVE_STATUSES } from '@apna-mart/shared-utils';
import { api } from './api';
import { useCart } from './cart';
import { useSession } from './session';

const MINUTE = 60_000, LIVE = 15_000;
const next = (p: ApiPage<unknown>) => (p.pagination.page < p.pagination.totalPages ? p.pagination.page + 1 : undefined);
export type Sort = 'default' | 'price_asc' | 'price_desc' | 'name';
export interface Filter { q?: string; categoryId?: string; featured?: boolean; popular?: boolean; sort?: Sort }

/* The shop: everyone sees it, and it is kept on the phone for a quick start. */
export const useStore = () => useQuery({ queryKey: ['shop', 'store'], queryFn: () => api.get<PublicSettingsDto>('/settings/public'), staleTime: MINUTE });
export const useBanners = () => useQuery({ queryKey: ['shop', 'banners'], queryFn: () => api.get<BannerDto[]>('/banners'), staleTime: MINUTE });
export const useCategories = () => useQuery({ queryKey: ['shop', 'categories'], queryFn: () => api.get<CategoryDto[]>('/categories'), staleTime: MINUTE });
export const useShelf = (name: string, filter: Filter) => useQuery({ queryKey: ['shop', 'shelf', name], queryFn: async () => (await api.page<ProductDto>('/products', { ...filter, limit: 10 })).data, staleTime: MINUTE });
export const useProducts = (filter: Filter, enabled = true) => useInfiniteQuery({ queryKey: ['products', 'list', filter], enabled, initialPageParam: 1, staleTime: MINUTE, placeholderData: keepPreviousData, queryFn: ({ pageParam }) => api.page<ProductDto>('/products', { ...filter, page: pageParam, limit: 20 }), getNextPageParam: next });
export function useProduct(id: string) {
  const client = useQueryClient();
  return useQuery({ queryKey: ['products', 'one', id], queryFn: () => api.get<ProductDto>(`/products/${id}`), initialDataUpdatedAt: 0, initialData: () => {
    const shelves = client.getQueriesData<ProductDto[]>({ queryKey: ['shop', 'shelf'] }).flatMap(([, d]) => d ?? []);
    const lists = client.getQueriesData<InfiniteData<ApiPage<ProductDto>>>({ queryKey: ['products', 'list'] }).flatMap(([, d]) => d?.pages.flatMap((p) => p.data) ?? []);
    return [...shelves, ...lists].find((p) => p.id === id);
  } });
}
export const useSuggestions = (q: string) => useQuery({ queryKey: ['products', 'suggest', q], enabled: q.length > 0, staleTime: MINUTE, queryFn: () => api.get<{ id: string; name: string }[]>('/products/suggestions', { q }) });

/* The customer's own data: never written to the phone, and dropped at logout. */
const useMine = () => ({ enabled: useSession().signedIn });
export const useAddresses = () => useQuery({ queryKey: ['mine', 'addresses'], ...useMine(), queryFn: () => api.get<AddressDto[]>('/addresses') });
/** Running offers. With an account, without those already used up. `linked` also brings a hidden one that a message pointed to. */
export function useCoupons(linked?: string) {
  const { signedIn } = useSession();
  return useQuery({ queryKey: signedIn ? ['mine', 'coupons', linked] : ['shop', 'coupons', linked], staleTime: MINUTE, queryFn: () => api.get<CouponDto[]>(signedIn ? '/coupons/mine' : '/coupons', { id: linked }) });
}
/** The address picked by the customer, or else the default one. */
export function useAddress() { const list = useAddresses().data, picked = useCart((s) => s.addressId); return list?.find((a) => a.id === picked) ?? list?.find((a) => a.isDefault) ?? list?.[0]; }
export type OrderFilter = 'active' | 'delivered' | 'cancelled';
export const useOrders = (filter: OrderFilter) => useInfiniteQuery({ queryKey: ['mine', 'orders', filter], ...useMine(), initialPageParam: 1, refetchInterval: filter === 'active' ? LIVE : false, queryFn: ({ pageParam }) => api.page<OrderDto>('/orders', { filter, page: pageParam, limit: 10 }), getNextPageParam: next });
export const isActive = (o?: OrderDto) => !!o && ACTIVE_STATUSES.includes(o.status);
export const useOrder = (id: string) => useQuery({ queryKey: ['mine', 'order', id], ...useMine(), queryFn: () => api.get<OrderDto>(`/orders/${id}`), refetchInterval: (q) => (isActive(q.state.data) ? LIVE : false) });
/** Asked again whenever the order itself has changed. */
export const useTimeline = (o?: OrderDto) => useQuery({ queryKey: ['mine', 'timeline', o?.id, o?.updatedAt], enabled: !!o, placeholderData: keepPreviousData, queryFn: () => api.get<TimelineEntryDto[]>(`/orders/${o!.id}/timeline`) });
export const useNotifications = () => useInfiniteQuery({ queryKey: ['mine', 'alerts', 'list'], ...useMine(), initialPageParam: 1, queryFn: ({ pageParam }) => api.page<NotificationDto>('/notifications', { page: pageParam, limit: 20 }), getNextPageParam: next });
/** Null when there are none yet, so the first one still counts as new. */
export const useNewest = () => useQuery({ queryKey: ['mine', 'newest'], ...useMine(), refetchInterval: LIVE, queryFn: async () => (await api.page<NotificationDto>('/notifications', { limit: 1 })).data[0] ?? null });
export const useUnread = () => useQuery({ queryKey: ['mine', 'alerts', 'unread'], ...useMine(), refetchInterval: 30_000, queryFn: async () => (await api.get<{ count: number }>('/notifications/unread-count')).count }).data ?? 0;

export const rows = <X,>(d?: InfiniteData<ApiPage<X>>) => d?.pages.flatMap((p) => p.data) ?? [];
export const open = (url: string, cannot: () => void) => { Linking.openURL(url).catch(cannot); };
