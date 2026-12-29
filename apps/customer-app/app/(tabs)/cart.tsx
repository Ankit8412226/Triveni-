import { useFocusEffect, useRouter } from 'expo-router';
import { Bike, ShoppingCart, Trash2 } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { couponDiscount, couponProblem, deliveryChargeFor, formatPaise, formatUnit, subtotalOf } from '@apna-mart/shared-utils';
import { countOf, refreshGuestCart, sellable, setQuantity, syncCart, useCart } from '@/cart';
import { CouponPicker } from '@/coupon';
import { useStore } from '@/data';
import { Bill, items } from '@/order';
import { Photo, Stepper } from '@/product';
import { useSession } from '@/session';
import { Button, C, Card, Empty, IconButton, Link, Notice, Page, Problem, T, TabHeader, Title } from '@/ui';

export default function Cart() {
  const router = useRouter(), { signedIn } = useSession(), { lines, repriced, coupon } = useCart(), store = useStore().data, [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null);
  const refresh = useCallback(async () => { setBusy(true); try { await (signedIn ? syncCart() : refreshGuestCart()); setError(null); } catch (e) { setError(e); } finally { setBusy(false); } }, [signedIn]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  const good = sellable(lines), gone = lines.filter((l) => !l.available), subtotal = subtotalOf(good), delivery = store ? deliveryChargeFor(subtotal, store) : 0, discount = coupon && !couponProblem(coupon, subtotal, delivery) ? couponDiscount(coupon, subtotal, delivery) : 0, total = subtotal + delivery - discount;
  const short = store ? store.minimumOrderInPaise - subtotal : 0, toFree = store?.freeDeliveryThresholdInPaise && delivery ? store.freeDeliveryThresholdInPaise - subtotal : 0;
  const checkout = () => router.push(signedIn ? '/checkout' : { pathname: '/login', params: { next: '/checkout' } });
  return (
    <View className="flex-1">
      <TabHeader title="Your cart" text={good.length ? `${items(countOf(good))} · Cash on delivery` : undefined} />
      {!lines.length ? <Empty icon={ShoppingCart} title="Your cart is empty" text="Add what the house needs today."><Button title="Start shopping" onPress={() => router.navigate('/')} /></Empty> : (
        <Page refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refresh()} tintColor={C.primary} colors={[C.primary]} />} footer={<>
          {gone.length > 0 ? <T className="text-sm text-danger">Remove what is not available to continue.</T> : short > 0 && <T className="text-sm text-danger">Add {formatPaise(short)} more. The smallest order is {formatPaise(store!.minimumOrderInPaise)}.</T>}
          <Button title={`Checkout · ${formatPaise(total)}`} disabled={!good.length || gone.length > 0 || short > 0} onPress={checkout} /></>}>
          <Problem error={error} />
          {repriced.length > 0 && <Notice>Price changed: {repriced.join(', ')}. The amounts below are today&apos;s prices.</Notice>}
          {toFree > 0 && <Card className="gap-2"><View className="flex-row items-center gap-3"><Bike color={C.primary} size={22} /><T w="medium" className="flex-1 text-sm">Add {formatPaise(toFree)} more for free delivery.</T></View><View className="h-2 overflow-hidden rounded-full bg-slate-200"><View className="h-2 rounded-full bg-accent" style={{ width: `${Math.min(100, (subtotal / store!.freeDeliveryThresholdInPaise) * 100)}%` }} /></View></Card>}
          <Card className="p-0">
            {lines.map((l, i) => (
              <View key={l.productId} className={`flex-row items-center gap-3 p-3 ${i ? 'border-t border-line' : ''}`}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Open ${l.name}`} disabled={!l.available} onPress={() => router.push(`/product/${l.productId}`)}><Photo uri={l.imageUrl} className={`size-16 rounded-xl ${l.available ? '' : 'opacity-40'}`} /></Pressable>
                <View className="flex-1"><T w="medium" numberOfLines={2} className="text-sm">{l.name}</T><T className="text-xs text-muted">{formatUnit(l.unitValue, l.unit)} · {formatPaise(l.priceInPaise)}</T>{l.available ? <T w="bold">{formatPaise(l.priceInPaise * l.quantity)}</T> : <T w="semi" className="text-sm text-danger">Not available now</T>}</View>
                <View className="items-end">{l.available && <Stepper product={l} quantity={l.quantity} />}<IconButton icon={Trash2} label={`Remove ${l.name}`} color={C.muted} onPress={() => setQuantity(l, 0)} /></View>
              </View>
            ))}
          </Card>
          <View className="items-center"><Link title="+ Add more items" label="Continue shopping" onPress={() => router.navigate('/')} /></View>
          <CouponPicker subtotal={subtotal} delivery={delivery} />
          <Card className="gap-3"><Title>Bill</Title><Bill subtotal={subtotal} delivery={delivery} discount={discount} coupon={coupon?.code} total={total} /></Card>
          {busy && <T accessibilityRole="progressbar" className="text-center text-xs text-muted">Checking prices…</T>}
        </Page>
      )}
    </View>
  );
}
