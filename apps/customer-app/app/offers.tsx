import { useLocalSearchParams, useRouter } from 'expo-router';
import { TicketPercent } from 'lucide-react-native';
import { View } from 'react-native';
import { useCart } from '@/cart';
import { CodeBox, Ticket, chooseCoupon } from '@/coupon';
import { useCoupons } from '@/data';
import { Button, Empty, Failed, Header, Loading, Notice, Page } from '@/ui';

/** Every running coupon. A banner or message about one coupon opens here with that one first. */
export default function Offers() {
  const { coupon: linked } = useLocalSearchParams<{ coupon?: string }>(), router = useRouter(), q = useCoupons(linked), chosen = useCart((s) => s.coupon), filled = useCart((s) => s.lines.length > 0);
  const list = [...(q.data ?? [])].sort((a, b) => Number(b.id === linked) - Number(a.id === linked));
  return (
    <View className="flex-1"><Header title="Offers and coupons" />
      <Page footer={chosen ? <Button title={filled ? 'Go to cart' : 'Start shopping'} onPress={() => router.navigate(filled ? '/cart' : '/')} /> : undefined}>
        <CodeBox onDone={() => {}} />
        {chosen && <Notice>{chosen.code} is chosen. It comes off your bill in the cart.</Notice>}
        {!q.data ? (q.isError ? <Failed error={q.error} retry={() => void q.refetch()} /> : <Loading />) : list.length ? list.map((c) => <Ticket key={c.id} coupon={c} highlight={c.id === linked} chosen={c.id === chosen?.id} onUse={() => chooseCoupon(c)} />) : <Empty icon={TicketPercent} title="No offers right now" text="New offers from the store will appear here." />}
      </Page>
    </View>
  );
}
