import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NotificationDto } from '@apna-mart/shared-types';
import { useNewest } from './data';
import { AlertIcon } from './order';
import { Photo } from './product';
import { linkTo, pushToken } from './push';
import { C, IconButton, T } from './ui';

/** News that arrives while the app is open drops in at the top. Phones registered for push show the system's own alert instead. */
export function AlertPopup() {
  const newest = useNewest().data, client = useQueryClient(), router = useRouter(), { top } = useSafeAreaInsets(), seen = useRef<string | null>(null), [shown, setShown] = useState<NotificationDto | null>(null);
  useEffect(() => {
    if (newest === undefined) return;
    const at = newest?.createdAt ?? '', first = seen.current === null;
    if (!first && at <= seen.current!) return;
    seen.current = at;
    if (first || !newest) return;
    for (const k of ['alerts', 'orders', 'order', 'coupons']) void client.invalidateQueries({ queryKey: ['mine', k] });
    // The customer has just placed the order and is looking at it.
    if (newest.readAt || newest.type === 'ORDER_PLACED' || pushToken()) return;
    setShown(newest);
  }, [newest, client]);
  useEffect(() => { if (!shown) return; const t = setTimeout(() => setShown(null), 7_000); return () => clearTimeout(t); }, [shown]);
  if (!shown) return null;
  return (
    <Animated.View key={shown.id} entering={FadeInUp.duration(250)} exiting={FadeOutUp.duration(150)} pointerEvents="box-none" style={{ position: 'absolute', top: top + 8, left: 12, right: 12, alignItems: 'center' }}>
      <View accessibilityRole="alert" className="w-full max-w-lg flex-row items-center rounded-2xl bg-white pr-1" style={{ shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 10 }}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Open: ${shown.title}. ${shown.body}`} onPress={() => { setShown(null); router.push((linkTo(shown.data) ?? '/notifications') as '/'); }} className="flex-1 flex-row items-center gap-3 p-3 active:opacity-60">{shown.imageUrl ? <Photo uri={shown.imageUrl} className="size-12 rounded-xl" /> : <AlertIcon type={shown.type} />}<View className="flex-1"><T w="semi" numberOfLines={1}>{shown.title}</T><T numberOfLines={2} className="text-sm text-muted">{shown.body}</T></View></Pressable>
        <IconButton icon={X} label="Dismiss" color={C.muted} onPress={() => setShown(null)} />
      </View>
    </Animated.View>
  );
}
