import { useLocalSearchParams, useRouter } from 'expo-router';
import { Banknote, Check, Clock, MapPin } from 'lucide-react-native';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { FadeInUp, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatPaise } from '@apna-mart/shared-utils';
import { useOrder } from '@/data';
import { addressLines, items, minutes } from '@/order';
import { enablePush } from '@/push';
import { Button, C, Card, Failed, Loading, Page, T } from '@/ui';

export default function Placed() {
  const { id } = useLocalSearchParams<{ id: string }>(), router = useRouter(), { top } = useSafeAreaInsets(), q = useOrder(id), o = q.data;
  // The moment when "tell me about my order" makes sense, so permission is asked here and not at first launch.
  useEffect(() => { const t = setTimeout(() => { enablePush(true).catch((e: unknown) => console.warn('Push setup failed', e)); }, 1_500); return () => clearTimeout(t); }, []);
  if (!o) return <View className="flex-1 justify-center">{q.isError ? <Failed error={q.error} retry={() => void q.refetch()} /> : <Loading />}</View>;
  return (
    <View className="flex-1"><View className="bg-dark" style={{ height: top }} />
      <Page footer={<><Button title="View order" onPress={() => router.replace(`/order/${o.id}`)} /><Button kind="outline" title="Continue shopping" onPress={() => router.dismissTo('/')} /></>}>
        <View className="items-center pt-10"><Animated.View entering={ZoomIn.springify().damping(12)} style={{ width: 104, height: 104, borderRadius: 52, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' }}><Check color="#fff" size={56} strokeWidth={3} /></Animated.View></View>
        <Animated.View entering={FadeInUp.delay(200)}><T w="bold" accessibilityRole="header" className="text-center text-2xl">Order placed</T><T className="text-center text-muted">The store will accept it shortly. We will keep you posted.</T></Animated.View>
        <Card className="items-center gap-1 border-primary bg-light"><T className="text-sm text-dark">Order number</T><T w="bold" selectable className="text-xl text-dark">{o.orderNumber}</T></Card>
        <Card className="gap-4">
          <View className="gap-1">{o.items.map((i) => <View key={i.productId} className="flex-row justify-between gap-3"><T className="flex-1 text-sm">{i.quantity} × {i.productName}</T><T className="text-sm">{formatPaise(i.totalPriceInPaise)}</T></View>)}</View>
          <View className="flex-row justify-between border-t border-line pt-3"><T w="semi">{items(o.itemCount)}{o.deliveryChargeInPaise ? `, with ${formatPaise(o.deliveryChargeInPaise)} delivery` : ', free delivery'}</T><T w="bold" className="text-lg">{formatPaise(o.totalAmountInPaise)}</T></View>
          {o.discountInPaise > 0 && <T w="medium" className="text-primary">You saved {formatPaise(o.discountInPaise)}{o.couponCode ? ` with ${o.couponCode}` : ''}</T>}
          <View className="flex-row gap-3"><Banknote color={C.primary} size={21} /><T className="flex-1">Cash on delivery</T></View>
          <View className="flex-row gap-3"><MapPin color={C.primary} size={21} /><T className="flex-1">{o.deliveryAddress.fullName}{'\n'}{addressLines(o.deliveryAddress)}</T></View>
          {!!o.estimatedDeliveryMinutes && <View className="flex-row gap-3"><Clock color={C.primary} size={21} /><T className="flex-1">Usually arrives in about {minutes(o.estimatedDeliveryMinutes)}</T></View>}
        </Card>
      </Page>
    </View>
  );
}
