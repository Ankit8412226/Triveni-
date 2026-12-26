import { useRouter } from 'expo-router';
import { Bell, Bike, CircleCheck, CircleX, PackageOpen, Store } from 'lucide-react-native';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatPaise } from '@apna-mart/shared-utils';
import { useDashboard, useOpenOrders, useUnread } from '@/data';
import { OrderCard } from '@/order-card';
import { useSession } from '@/session';
import { useText } from '@/text';
import { C, Empty, Failed, Loading, T } from '@/ui';

export default function Home() {
  const { t, count } = useText(), { user } = useSession(), { top } = useSafeAreaInsets(), router = useRouter();
  const day = useDashboard(), open = useOpenOrders(), unread = useUnread().data ?? 0, d = day.data;
  // Finish what is already on the road before picking up more.
  const next = open.data?.find((o) => o.status === 'OUT_FOR_DELIVERY') ?? open.data?.[0];
  const refresh = () => { void day.refetch(); void open.refetch(); };
  const tiles = d && ([[PackageOpen, t('pickups'), d.pendingPickups, '/orders'], [Bike, t('onWay'), d.activeDeliveries, '/orders'], [CircleCheck, t('done'), d.completedToday, '/history'], [CircleX, t('failed'), d.failedToday, '/history']] as const);
  return (
    <ScrollView contentContainerClassName="pb-8" refreshControl={<RefreshControl refreshing={day.isRefetching && !d} onRefresh={refresh} tintColor={C.primary} colors={[C.primary]} />}>
      <View className="rounded-b-[32px] bg-dark px-5 pb-16" style={{ paddingTop: top + 12 }}>
        <View className="flex-row items-center justify-between"><View className="flex-1"><T className="text-white/80">{t('hello')}</T><T w="bold" numberOfLines={1} className="text-2xl text-white">{user?.name}</T></View>
          <Pressable accessibilityRole="button" accessibilityLabel={unread ? `${t('alerts')}, ${unread}` : t('alerts')} onPress={() => router.push('/alerts')} className="size-14 items-center justify-center rounded-full bg-white/15 active:bg-white/25"><Bell color="#fff" size={24} />{unread > 0 && <View className="absolute right-2 top-2 min-w-6 items-center rounded-full bg-accent px-1"><T w="bold" className="text-xs text-ink">{unread > 9 ? '9+' : unread}</T></View>}</Pressable></View>
        <T className="mt-7 text-white/80">{t('cashToday')}</T><T w="bold" className="text-5xl leading-[60px] text-white">{d ? formatPaise(d.codTodayInPaise) : '₹0'}</T>
        {d && <T className="text-white/80">{t('from')} {count(d.completedToday)}. {t('assigned')}: {d.assignedToday}</T>}
      </View>
      <View className="-mt-10 px-5">
        {tiles ? <View className="flex-row flex-wrap gap-3">{tiles.map(([Icon, label, n, to]) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={`${label}: ${n}`} onPress={() => router.navigate(to)} className="min-w-[45%] flex-1 rounded-2xl border border-line bg-white p-4 active:bg-light"><View className="flex-row items-center justify-between"><T w="bold" className="text-3xl leading-10">{n}</T><Icon color={label === t('failed') && n ? C.danger : C.primary} size={24} /></View><T className="text-sm text-muted">{label}</T></Pressable>)}</View> : day.isError ? <View className="rounded-2xl bg-white"><Failed error={day.error} retry={refresh} /></View> : <Loading />}
        {open.data && (next ? <><T w="bold" accessibilityRole="header" className="mb-3 mt-7 text-xl">{t('next')}</T><OrderCard order={next} /></> : <Empty icon={Store} title={t('allDone')} text={t('allDoneText')} />)}
      </View>
    </ScrollView>
  );
}
