import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChevronRight, RotateCcw } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { AddressFields, OrderDto, ReorderResultDto } from '@apna-mart/shared-types';
import { formatDateTime, formatPaise } from '@apna-mart/shared-utils';
import { api } from './api';
import { adoptCart, syncCart } from './cart';
import { Photo } from './product';
import { Button, C, Card, Problem, Sheet, Status, T } from './ui';

export const items = (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`;
export const addressLines = (a: AddressFields) => [[a.houseNumber, a.street, a.locality, a.village].filter(Boolean).join(', '), a.landmark && `Near ${a.landmark}`, `${a.city}, ${a.state} ${a.pincode}`].filter(Boolean).join('\n');
export function minutes(n: number) { if (n < 60) return `${n} minutes`; const h = Math.floor(n / 60), m = n % 60; return `${h} ${h === 1 ? 'hour' : 'hours'}${m ? ` ${m} minutes` : ''}`; }

export const Bill = ({ subtotal, delivery, total, label = 'To pay' }: { subtotal: number; delivery: number; total: number; label?: string }) => (
  <View className="gap-2">
    <View className="flex-row justify-between"><T className="text-muted">Items</T><T>{formatPaise(subtotal)}</T></View>
    <View className="flex-row justify-between"><T className="text-muted">Delivery</T>{delivery ? <T>{formatPaise(delivery)}</T> : <T w="semi" className="text-primary">Free</T>}</View>
    <View className="flex-row justify-between border-t border-line pt-2"><T w="bold" className="text-lg">{label}</T><T w="bold" className="text-lg">{formatPaise(total)}</T></View>
  </View>
);

/** Puts an old order back in the cart at today's prices, and says what could not be added. */
export function Reorder({ order: o, kind = 'outline' }: { order: OrderDto; kind?: 'primary' | 'outline' }) {
  const router = useRouter(), client = useQueryClient(), [result, setResult] = useState<ReorderResultDto | null>(null);
  const again = useMutation({ mutationFn: async () => { await syncCart(); return api.post<ReorderResultDto>(`/orders/${o.id}/reorder`); }, onSuccess: (r) => { adoptCart(r.cart); void client.invalidateQueries({ queryKey: ['mine', 'preview'] }); if (r.unavailable.length || r.priceChanged.length) setResult(r); else router.navigate('/cart'); } });
  const added = !!result && result.unavailable.length < o.items.length;
  return (
    <View className="gap-2">
      <Button kind={kind} icon={RotateCcw} title="Order again" loading={again.isPending} onPress={() => again.mutate()} /><Problem error={again.error} />
      <Sheet open={!!result} onClose={() => setResult(null)} title={added ? 'Added to your cart' : 'Nothing could be added'}>
        {!!result?.unavailable.length && <T>Not available now: {result.unavailable.join(', ')}</T>}{!!result?.priceChanged.length && <T>New price: {result.priceChanged.join(', ')}</T>}
        <Button title={added ? 'View cart' : 'OK'} onPress={() => { setResult(null); if (added) router.navigate('/cart'); }} />
      </Sheet>
    </View>
  );
}
export function OrderCard({ order: o }: { order: OrderDto }) {
  const router = useRouter();
  return (
    <Card className="gap-3">
      <Pressable accessibilityRole="button" accessibilityLabel={`View order ${o.orderNumber}`} onPress={() => router.push(`/order/${o.id}`)} className="gap-3 active:opacity-70">
        <View className="flex-row items-center justify-between"><Status status={o.status} /><View className="flex-row items-center"><T w="semi" className="text-sm text-primary">View details</T><ChevronRight color={C.primary} size={18} /></View></View>
        <View className="flex-row items-center gap-3"><View className="flex-1"><T w="semi">{o.orderNumber}</T><T className="text-sm text-muted">{formatDateTime(o.createdAt)}</T></View><View className="flex-row gap-1.5">{o.items.slice(0, 3).map((i) => <Photo key={i.productId} uri={i.imageUrl} className="size-11 rounded-lg" />)}</View></View>
        <View className="flex-row justify-between border-t border-line pt-3"><T className="text-sm text-muted">{items(o.itemCount)} · {o.paymentStatus === 'COLLECTED' ? 'Paid in cash' : 'Cash on delivery'}</T><T w="bold">{formatPaise(o.totalAmountInPaise)}</T></View>
      </Pressable>
      {(o.status === 'DELIVERED' || o.status === 'CANCELLED' || o.status === 'REJECTED') && <Reorder order={o} />}
    </Card>
  );
}
