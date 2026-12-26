import { ChevronLeft, ChevronRight, History as Icon } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, formatDateTime, formatPaise, istDateKey } from '@apna-mart/shared-utils';
import { useCollections, useHistory, type Range } from '@/data';
import { OrderCard } from '@/order-card';
import { useText } from '@/text';
import { Button, C, Choice, Empty, Failed, Loading, T } from '@/ui';

type Span = 'day' | 'week' | 'month' | 'ever';
export default function HistoryScreen() {
  const { t, count } = useText(), { top } = useSafeAreaInsets(), today = istDateKey();
  const [span, setSpan] = useState<Span>('day'), [day, setDay] = useState(today), [status, setStatus] = useState<'DELIVERED' | 'DELIVERY_FAILED'>('DELIVERED');
  const range: Range = span === 'day' ? { from: day, to: day } : span === 'ever' ? {} : { from: addDays(today, span === 'week' ? -6 : -29), to: today };
  const cash = useCollections(range), q = useHistory(status, range), rows = q.data?.pages.flatMap((p) => p.data);
  const name = (d: string) => (d === today ? t('today') : d === addDays(today, -1) ? t('yesterday') : formatDateTime(`${d}T06:30:00Z`).split(',')[0]);
  const arrow = 'size-12 items-center justify-center rounded-full bg-white active:bg-light';
  return (
    <View className="flex-1" style={{ paddingTop: top + 12 }}>
      {rows || q.isPending ? <FlatList data={rows ?? []} keyExtractor={(o) => o.id} contentContainerClassName="gap-4 px-5 pb-8" renderItem={({ item }) => <OrderCard order={item} />}
        ListHeaderComponent={<View className="gap-4">
          <T w="bold" accessibilityRole="header" className="text-2xl">{t('history')}</T>
          <Choice<Span> value={span} onChange={setSpan} items={[{ value: 'day', label: t('day') }, { value: 'week', label: t('week') }, { value: 'month', label: t('month') }, { value: 'ever', label: t('ever') }]} />
          {span === 'day' && <View className="flex-row items-center justify-between"><Pressable accessibilityRole="button" accessibilityLabel={t('prev')} onPress={() => setDay(addDays(day, -1))} className={arrow}><ChevronLeft color={C.ink} /></Pressable><T w="semi" className="text-lg">{name(day)}</T><Pressable accessibilityRole="button" accessibilityLabel={t('nextDay')} disabled={day >= today} onPress={() => setDay(addDays(day, 1))} className={`${arrow} ${day >= today ? 'opacity-30' : ''}`}><ChevronRight color={C.ink} /></Pressable></View>}
          <View className="rounded-2xl bg-dark p-5"><T className="text-white/80">{t('cashFor')}</T><T w="bold" className="text-4xl leading-[50px] text-white">{cash.data ? formatPaise(cash.data.totalInPaise) : cash.isError ? '--' : '...'}</T>{cash.data && <T className="text-white/80">{t('from')} {count(cash.data.totalOrders)}</T>}
            {span !== 'day' && !!cash.data?.days.length && <View className="mt-4 gap-2 border-t border-white/20 pt-4"><T w="medium" className="text-white">{t('byDay')}</T>{cash.data.days.slice(0, 30).map((d) => <View key={d.date} className="flex-row justify-between"><T className="text-white/80">{name(d.date)}</T><T w="medium" className="text-white">{formatPaise(d.amountInPaise)}</T></View>)}</View>}</View>
          <Choice value={status} onChange={setStatus} items={[{ value: 'DELIVERED', label: t('deliveredTab') }, { value: 'DELIVERY_FAILED', label: t('failedTab') }]} />
        </View>}
        ListEmptyComponent={q.isPending ? <Loading /> : <Empty icon={Icon} title={t('noHistory')} />} ListFooterComponent={q.hasNextPage ? <Button kind="outline" title={t('loadMore')} loading={q.isFetchingNextPage} onPress={() => void q.fetchNextPage()} /> : null} /> : <Failed error={q.error} retry={() => void q.refetch()} />}
    </View>
  );
}
