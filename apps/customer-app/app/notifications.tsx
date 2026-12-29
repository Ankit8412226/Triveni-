import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import type { NotificationDto } from '@apna-mart/shared-types';
import { formatDateTime } from '@apna-mart/shared-utils';
import { api } from '@/api';
import { rows, useNotifications, useUnread } from '@/data';
import { Photo } from '@/product';
import { linkTo } from '@/push';
import { useSession } from '@/session';
import { C, Empty, Failed, Header, Link, Loading, NeedLogin, Problem, T } from '@/ui';

export default function Notifications() {
  const { signedIn } = useSession(), router = useRouter(), client = useQueryClient(), q = useNotifications(), unread = useUnread();
  const again = () => client.invalidateQueries({ queryKey: ['mine', 'alerts'] }), all = useMutation({ mutationFn: () => api.patch('/notifications/read-all'), onSettled: again }), one = useMutation({ mutationFn: (id: string) => api.patch(`/notifications/${id}/read`), onSettled: again });
  const tap = (n: NotificationDto) => { if (!n.readAt) one.mutate(n.id); const to = linkTo(n.data); if (to) router.push(to as '/'); };
  return (
    <View className="flex-1"><Header title="Notifications">{unread > 0 && <View className="pr-2"><Link title="Mark all as read" onPress={() => all.mutate()} /></View>}</Header>
      {!signedIn ? <NeedLogin icon={Bell} title="Log in to see your notifications" next="/notifications" /> : !q.data ? (q.isError ? <Failed error={q.error} retry={() => void q.refetch()} /> : <Loading />) : (
        <FlatList data={rows(q.data)} keyExtractor={(n) => n.id} contentContainerClassName="gap-3 p-4 w-full max-w-2xl self-center" refreshControl={<RefreshControl refreshing={false} onRefresh={() => void q.refetch()} tintColor={C.primary} colors={[C.primary]} />} onEndReached={() => { if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage(); }} ListHeaderComponent={<Problem error={all.error} />}
          ListEmptyComponent={<Empty icon={Bell} title="Nothing here yet" text="News about your orders will appear here." />} renderItem={({ item: n }) => (
            <Pressable accessibilityRole="button" accessibilityLabel={`${n.readAt ? '' : 'New: '}${n.title}. ${n.body}`} onPress={() => tap(n)} className={`gap-1 rounded-2xl border p-4 active:opacity-70 ${n.readAt ? 'border-line bg-white' : 'border-primary bg-light'}`}>{!!n.imageUrl && <Photo uri={n.imageUrl} className="mb-2 aspect-[2/1] w-full rounded-xl" />}<View className="flex-row items-center gap-2">{!n.readAt && <View className="size-2.5 rounded-full bg-primary" />}<T w="semi" className="flex-1">{n.title}</T></View><T className="text-sm">{n.body}</T><T className="text-xs text-muted">{formatDateTime(n.createdAt)}</T></Pressable>)} />)}
    </View>
  );
}
