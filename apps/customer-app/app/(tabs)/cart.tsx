import { useFocusEffect, useRouter } from 'expo-router';
import { ShoppingCart, Trash2 } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { deliveryChargeFor, formatPaise, formatUnit, subtotalOf } from '@apna-mart/shared-utils';
import { refreshGuestCart, sellable, setQuantity, syncCart, useCart } from '@/cart';
import { useStore } from '@/data';
import { Bill } from '@/order';
import { Photo, Stepper } from '@/product';
import { useSession } from '@/session';
import { Button, C, Card, Empty, IconButton, Input, Notice, Page, Problem, T, Title } from '@/ui';

export default function Cart() {
  const router = useRouter(), { top } = useSafeAreaInsets(), { signedIn } = useSession(), { lines, repriced, note } = useCart(), store = useStore().data, [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null);
  const refresh = useCallback(async () => { setBusy(true); try { await (signedIn ? syncCart() : refreshGuestCart()); setError(null); } catch (e) { setError(e); } finally { setBusy(false); } }, [signedIn]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  const good = sellable(lines), gone = lines.filter((l) => !l.available), subtotal = subtotalOf(good), delivery = store ? deliveryChargeFor(subtotal, store) : 0;
  const short = store ? store.minimumOrderInPaise - subtotal : 0, toFree = store?.freeDeliveryThresholdInPaise && delivery ? store.freeDeliveryThresholdInPaise - subtotal : 0;
  const checkout = () => router.push(signedIn ? '/checkout' : { pathname: '/login', params: { next: '/checkout' } });
  return (
    <View className="flex-1" style={{ paddingTop: top + 8 }}>
      <T w="bold" accessibilityRole="header" className="w-full max-w-2xl self-center px-4 pb-1 text-2xl">Your cart</T>
      {!lines.length ? <Empty icon={ShoppingCart} title="Your cart is empty" text="Add what the house needs today."><Button title="Start shopping" onPress={() => router.navigate('/')} /></Empty> : (
        <Page refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refresh()} tintColor={C.primary} colors={[C.primary]} />} footer={<>
          {gone.length > 0 ? <T className="text-sm text-danger">Remove what is not available to continue.</T> : short > 0 && <T className="text-sm text-danger">Add {formatPaise(short)} more. The smallest order is {formatPaise(store!.minimumOrderInPaise)}.</T>}
          <Button title={`Checkout · ${formatPaise(subtotal + delivery)}`} disabled={!good.length || gone.length > 0 || short > 0} onPress={checkout} /></>}>
          <Problem error={error} />
          {repriced.length > 0 && <Notice>Price changed: {repriced.join(', ')}. The amounts below are today&apos;s prices.</Notice>}
          <Card className="p-0">
            {lines.map((l, i) => (
              <View key={l.productId} className={`flex-row items-center gap-3 p-3 ${i ? 'border-t border-line' : ''}`}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Open ${l.name}`} disabled={!l.available} onPress={() => router.push(`/product/${l.productId}`)}><Photo uri={l.imageUrl} className={`size-16 rounded-xl ${l.available ? '' : 'opacity-40'}`} /></Pressable>
                <View className="flex-1"><T w="medium" numberOfLines={2} className="text-sm">{l.name}</T><T className="text-xs text-muted">{formatUnit(l.unitValue, l.unit)} · {formatPaise(l.priceInPaise)}</T>{l.available ? <T w="bold">{formatPaise(l.priceInPaise * l.quantity)}</T> : <T w="semi" className="text-sm text-danger">Not available now</T>}</View>
                <View className="items-end">{l.available && <Stepper product={l} quantity={l.quantity} />}<IconButton icon={Trash2} label={`Remove ${l.name}`} color={C.muted} onPress={() => setQuantity(l, 0)} /></View>
              </View>
            ))}
          </Card>
          <Button kind="outline" title="Continue shopping" onPress={() => router.navigate('/')} />
          <Input label="Message for the store" optional placeholder="For example: ripe bananas please" multiline maxLength={500} value={note} onChangeText={(v) => useCart.setState({ note: v })} />
          <Card className="gap-3"><Title>Bill</Title>{toFree > 0 && <View className="rounded-xl bg-light p-3"><T className="text-sm text-dark">Add {formatPaise(toFree)} more for free delivery.</T></View>}<Bill subtotal={subtotal} delivery={delivery} total={subtotal + delivery} /></Card>
          {busy && <T accessibilityRole="progressbar" className="text-center text-xs text-muted">Checking prices…</T>}
        </Page>
      )}
    </View>
  );
}
