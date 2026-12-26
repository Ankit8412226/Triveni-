import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ArrowLeft, Bell } from 'lucide-react-native';
import { useEffect } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formatDateTime } from '@apna-mart/shared-utils';
import { api } from '@/api';
import { useAlerts } from '@/data';
import { useText } from '@/text';
import { C, Empty, Failed, Loading, T } from '@/ui';

export default function Alerts() {
  const { t } = useText(), q = useAlerts(), client = useQueryClient(), router = useRouter(), { top } = useSafeAreaInsets(), loaded = !!q.data;
  useEffect(() => { if (loaded) api.patch('/notifications/read-all').then(() => client.setQueryData(['alerts', 'unread'], 0), () => {}); }, [loaded, client]);
  return (
    <View className="flex-1" style={{ paddingTop: top + 4 }}>
      <View className="flex-row items-center gap-1 px-2 pb-2"><Pressable accessibilityRole="button" accessibilityLabel={t('back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} className="size-12 items-center justify-center rounded-full active:bg-light"><ArrowLeft color={C.ink} /></Pressable><T w="bold" accessibilityRole="header" className="text-xl">{t('alerts')}</T></View>
      {q.data ? <FlatList data={q.data} keyExtractor={(n) => n.id} contentContainerClassName="gap-3 px-5 pb-8" ListEmptyComponent={<Empty icon={Bell} title={t('noAlerts')} />} renderItem={({ item: n }) => <Pressable accessibilityRole="button" disabled={!n.data.orderId} onPress={() => router.push(`/order/${n.data.orderId}`)} className={`rounded-2xl border p-4 active:bg-light ${n.readAt ? 'border-line bg-white' : 'border-primary bg-light'}`}><T w="semi">{n.title}</T><T>{n.body}</T><T className="mt-1 text-xs text-muted">{formatDateTime(n.createdAt)}</T></Pressable>} /> : q.isError ? <Failed error={q.error} retry={() => void q.refetch()} /> : <Loading />}
    </View>
  );
}
