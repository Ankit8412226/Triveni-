import { useRouter } from 'expo-router';
import { ClipboardList } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { rows, useOrders, type OrderFilter } from '@/data';
import { OrderCard } from '@/order';
import { useSession } from '@/session';
import { Bone, Button, C, Choice, Empty, Failed, NeedLogin, T } from '@/ui';

const NONE: Record<OrderFilter, string> = { active: 'No orders on the way', delivered: 'No delivered orders yet', cancelled: 'No cancelled orders' };
export default function Orders() {
  const { signedIn } = useSession(), router = useRouter(), { top } = useSafeAreaInsets(), [filter, setFilter] = useState<OrderFilter>('active'), q = useOrders(filter), [pulling, setPulling] = useState(false);
  return (
    <View className="flex-1" style={{ paddingTop: top + 8 }}>
      <T w="bold" accessibilityRole="header" className="w-full max-w-2xl self-center px-4 pb-2 text-2xl">My orders</T>
      {!signedIn ? <NeedLogin icon={ClipboardList} title="Log in to see your orders" next="/orders" /> : <>
        <View className="w-full max-w-2xl self-center px-4 pb-1"><Choice value={filter} onChange={setFilter} items={[{ value: 'active', label: 'Active' }, { value: 'delivered', label: 'Delivered' }, { value: 'cancelled', label: 'Cancelled' }]} /></View>
        <FlatList data={rows(q.data)} keyExtractor={(o) => o.id} contentContainerClassName="gap-3 px-4 pb-8 pt-3 w-full max-w-2xl self-center" renderItem={({ item }) => <OrderCard order={item} />} onEndReachedThreshold={0.5} onEndReached={() => { if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage(); }}
          refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => { setPulling(true); void q.refetch().finally(() => setPulling(false)); }} tintColor={C.primary} colors={[C.primary]} />} ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator className="py-4" color={C.primary} /> : null}
          ListEmptyComponent={q.data ? <Empty icon={ClipboardList} title={NONE[filter]} text={filter === 'active' ? 'Your next order will show here, step by step.' : undefined}>{filter === 'active' && <Button title="Start shopping" onPress={() => router.navigate('/')} />}</Empty> : q.isError ? <Failed error={q.error} retry={() => void q.refetch()} /> : <View className="gap-3"><Bone className="h-44" /><Bone className="h-44" /></View>} />
      </>}
    </View>
  );
}
