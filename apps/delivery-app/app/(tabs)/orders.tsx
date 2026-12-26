import { Bike } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOpenOrders } from '@/data';
import { OrderCard } from '@/order-card';
import { useText } from '@/text';
import { C, Choice, Empty, Failed, Loading, T } from '@/ui';

export default function Orders() {
  const { t } = useText(), { top } = useSafeAreaInsets(), q = useOpenOrders(), [tab, setTab] = useState<'all' | 'ASSIGNED' | 'OUT_FOR_DELIVERY'>('all'), [pulled, setPulled] = useState(false);
  const n = (s: string) => q.data?.filter((o) => o.status === s).length ?? 0, rows = q.data?.filter((o) => tab === 'all' || o.status === tab);
  const refresh = () => { setPulled(true); void q.refetch().finally(() => setPulled(false)); };
  return (
    <View className="flex-1" style={{ paddingTop: top + 12 }}>
      <View className="gap-4 px-5 pb-4"><T w="bold" accessibilityRole="header" className="text-2xl">{t('orders')}</T><Choice value={tab} onChange={setTab} items={[{ value: 'all', label: t('all') }, { value: 'ASSIGNED', label: `${t('pickups')} ${n('ASSIGNED')}` }, { value: 'OUT_FOR_DELIVERY', label: `${t('onWay')} ${n('OUT_FOR_DELIVERY')}` }]} /></View>
      {rows ? <FlatList data={rows} keyExtractor={(o) => o.id} contentContainerClassName="gap-4 px-5 pb-8" renderItem={({ item }) => <OrderCard order={item} />} ListEmptyComponent={<Empty icon={Bike} title={t('allDone')} text={t('allDoneText')} />} refreshControl={<RefreshControl refreshing={pulled} onRefresh={refresh} tintColor={C.primary} colors={[C.primary]} />} /> : q.isError ? <Failed error={q.error} retry={refresh} /> : <Loading />}
    </View>
  );
}
