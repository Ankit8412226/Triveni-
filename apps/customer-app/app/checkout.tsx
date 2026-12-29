import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Banknote, Clock, MapPin, ShoppingCart } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { ApiError } from '@apna-mart/api-client';
import type { CheckoutPreviewDto, OrderDto } from '@apna-mart/shared-types';
import { formatPaise, formatUnit } from '@apna-mart/shared-utils';
import { api, isOffline } from '@/api';
import { adoptCart, cartOrdered, syncCart, useCart } from '@/cart';
import { CouponPicker } from '@/coupon';
import { useAddress, useAddresses } from '@/data';
import { Bill, addressLines, items, minutes } from '@/order';
import { Photo } from '@/product';
import { useSession } from '@/session';
import { Button, C, Card, Failed, Header, Input, Link, Loading, NeedLogin, Notice, Page, Problem, T, Title } from '@/ui';

const newKey = () => `app-${Date.now().toString(36)}-${[0, 1].map(() => Math.random().toString(36).slice(2, 12).padEnd(10, '0')).join('')}`;
/** Codes after which the server sends fresh totals, or the cart must be read again. */
const REVIEW = ['PRICE_CHANGED', 'PRODUCT_UNAVAILABLE', 'MINIMUM_NOT_MET', 'STORE_CLOSED', 'EMPTY_CART', 'CART_CHANGED', 'COUPON_INVALID', 'ADDRESS_REQUIRED'];

export default function Checkout() {
  const router = useRouter(), client = useQueryClient(), { signedIn } = useSession(), addresses = useAddresses(), address = useAddress(), { note, repriced, coupon } = useCart(), [review, setReview] = useState(false);
  // One key for this visit: if a reply is lost, pressing the button again returns the same order instead of making a second one.
  const key = useRef(newKey()), queryKey = ['mine', 'preview', address?.id, coupon?.code];
  const q = useQuery({ queryKey, enabled: signedIn && !!addresses.data, staleTime: 0, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false, placeholderData: keepPreviousData, queryFn: async () => { await syncCart(); return api.post<CheckoutPreviewDto>('/checkout/preview', { addressId: address?.id, couponCode: coupon?.code }); } });
  const place = useMutation({
    mutationFn: (v: { addressId: string; expectedTotalInPaise: number; couponCode?: string }) => api.post<OrderDto>('/orders', { ...v, customerInstructions: note.trim() || undefined, paymentMethod: 'COD' }, { 'Idempotency-Key': key.current }),
    onSuccess: (o) => { cartOrdered(); client.setQueryData(['mine', 'order', o.id], o); void client.invalidateQueries({ queryKey: ['mine', 'orders'] }); void client.invalidateQueries({ queryKey: ['mine', 'coupons'] }); void client.invalidateQueries({ queryKey: ['mine', 'alerts'] }); router.dismissTo('/'); router.push(`/placed/${o.id}`); },
    onError: (e) => {
      if (!(e instanceof ApiError) || !REVIEW.includes(e.code)) return;
      setReview(true);
      const fresh = e.details as CheckoutPreviewDto | undefined;
      if (fresh?.items) { adoptCart(fresh); client.setQueryData(queryKey, fresh); } else void q.refetch();
    },
  });
  // A warning about the last coupon says nothing about the one just picked.
  const { reset } = place;
  useEffect(() => { setReview(false); reset(); }, [coupon?.code, reset]);
  const p = q.data, blocked = p?.issues.filter((i) => i.code !== 'ADDRESS_REQUIRED') ?? [], lost = isOffline(place.error);
  const choose = () => router.push(addresses.data?.length ? '/addresses?pick=1' : '/address?pick=1');
  if (!signedIn) return <View className="flex-1"><Header title="Checkout" /><NeedLogin icon={ShoppingCart} title="Log in to place your order" next="/checkout" /></View>;
  return (
    <View className="flex-1"><Header title="Checkout" />
      {!p ? (q.isError || addresses.isError ? <Failed error={q.error ?? addresses.error} retry={() => { void addresses.refetch(); void q.refetch(); }} /> : <Loading />) : (
        <Page footer={<><Problem error={review ? null : place.error} />{address ? <Button title={`Place order · ${formatPaise(p.totalAmountInPaise)}`} loading={place.isPending} disabled={!lost && (!p.canPlaceOrder || q.isFetching)} onPress={() => { setReview(false); place.mutate({ addressId: address.id, expectedTotalInPaise: p.totalAmountInPaise, couponCode: p.coupon?.code }); }} /> : <Button icon={MapPin} title="Add delivery address" onPress={choose} />}</>}>
          {review ? <Notice>{messageFor(place.error)}</Notice> : repriced.length > 0 && <Notice>Price changed: {repriced.join(', ')}. Please check the total.</Notice>}
          {blocked.length > 0 && <View accessibilityRole="alert" className="gap-2 rounded-2xl bg-red-50 p-4">{blocked.map((i) => <T key={i.code + (i.productId ?? '')} className="text-sm text-danger">{i.message}</T>)}<Link title="Go to cart" onPress={() => router.dismissTo('/cart')} /></View>}
          <Card className="gap-1"><View className="flex-row items-center justify-between"><Title>Deliver to</Title>{address && <Link title="Change" label="Change address" onPress={choose} />}</View>
            {address ? <View className="flex-row gap-3"><MapPin color={C.primary} size={21} /><View className="flex-1"><T w="semi">{address.fullName}, {address.phone}</T><T className="text-sm text-muted">{addressLines(address)}</T></View></View> : <T className="text-muted">Tell us where to bring your order.</T>}</Card>
          <Card className="gap-3"><Title>{items(p.itemCount)}</Title>{p.items.map((l) => <View key={l.productId} className={`flex-row items-center gap-3 ${l.available ? '' : 'opacity-50'}`}><Photo uri={l.imageUrl} className="size-12 rounded-xl" /><View className="flex-1"><T w="medium" className="text-sm">{l.name}</T><T className="text-xs text-muted">{l.quantity} × {formatUnit(l.unitValue, l.unit)} · {formatPaise(l.priceInPaise)}</T></View><T w="semi">{formatPaise(l.lineTotalInPaise)}</T></View>)}</Card>
          <CouponPicker subtotal={p.subtotalInPaise} delivery={p.deliveryChargeInPaise} refused={p.couponError} />
          <Input label="Message for the store" optional multiline maxLength={500} value={note} onChangeText={(v) => useCart.setState({ note: v })} />
          <Card className="gap-3"><Title>Bill</Title><Bill subtotal={p.subtotalInPaise} delivery={p.deliveryChargeInPaise} discount={p.discountInPaise} coupon={p.coupon?.code} total={p.totalAmountInPaise} /></Card>
          <Card className="flex-row items-center gap-3"><Banknote color={C.primary} size={26} /><View className="flex-1"><T w="semi">Cash on delivery</T><T className="text-sm text-muted">Pay the delivery person when your order arrives.</T></View></Card>
          {!!p.estimatedDeliveryMinutes && <View className="flex-row items-center justify-center gap-2"><Clock color={C.muted} size={17} /><T className="text-sm text-muted">Usually arrives in about {minutes(p.estimatedDeliveryMinutes)}</T></View>}
        </Page>)}
    </View>
  );
}
const messageFor = (e: unknown) => (e instanceof ApiError ? e.message : 'Please check your order again.');
