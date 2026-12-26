import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Linking } from 'react-native';
import type { CollectionsDto, DeliveryDashboardDto, NotificationDto, OrderDto, PublicSettingsDto } from '@apna-mart/shared-types';
import { api } from './api';

export type Range = { from?: string; to?: string };
const LIVE = 15_000;
export const useDashboard = () => useQuery({ queryKey: ['deliveries', 'dashboard'], queryFn: () => api.get<DeliveryDashboardDto>('/delivery/dashboard'), refetchInterval: LIVE });
export const useOpenOrders = () => useQuery({ queryKey: ['deliveries', 'open'], queryFn: async () => (await api.page<OrderDto>('/delivery/orders', { scope: 'open', limit: 100 })).data, refetchInterval: LIVE, refetchIntervalInBackground: true });
export function useOrder(id: string) {
  const client = useQueryClient();
  return useQuery({ queryKey: ['deliveries', 'order', id], queryFn: () => api.get<OrderDto>(`/delivery/orders/${id}`), refetchInterval: LIVE, 
    // Real data, not a placeholder: a placeholder vanishes when the request fails, and the address is needed most without a signal.
    initialData: () => client.getQueryData<OrderDto[]>(['deliveries', 'open'])?.find((o) => o.id === id), initialDataUpdatedAt: 0 });
}
export const useHistory = (status: 'DELIVERED' | 'DELIVERY_FAILED', range: Range) => useInfiniteQuery({
  queryKey: ['deliveries', 'history', status, range], initialPageParam: 1, placeholderData: keepPreviousData,
  queryFn: ({ pageParam }) => api.page<OrderDto>('/delivery/orders/history', { status, ...range, page: pageParam, limit: 20 }),
  getNextPageParam: (p) => (p.pagination.page < p.pagination.totalPages ? p.pagination.page + 1 : undefined),
});
export const useCollections = (range: Range) => useQuery({ queryKey: ['deliveries', 'cash', range], queryFn: () => api.get<CollectionsDto>('/delivery/collections', range), placeholderData: keepPreviousData });
export const useAlerts = () => useQuery({ queryKey: ['alerts'], queryFn: async () => (await api.page<NotificationDto>('/notifications', { limit: 50 })).data });
export const useUnread = () => useQuery({ queryKey: ['alerts', 'unread'], queryFn: async () => (await api.get<{ count: number }>('/notifications/unread-count')).count, refetchInterval: LIVE });
export const useStore = () => useQuery({ queryKey: ['store'], queryFn: () => api.get<PublicSettingsDto>('/settings/public'), staleTime: 3_600_000 });

/** After any attempt, even a failed one, the server is asked again: a lost reply may still have been saved. */
export function useDeliveryAction<V>(run: (v: V) => Promise<unknown>, onDone: () => void) {
  const client = useQueryClient();
  return useMutation({ mutationFn: run, onSuccess: onDone, onSettled: () => client.invalidateQueries({ queryKey: ['deliveries'] }) });
}
export const call = (phone: string, cannot: () => void) => { Linking.openURL(`tel:+91${phone}`).catch(cannot); };
