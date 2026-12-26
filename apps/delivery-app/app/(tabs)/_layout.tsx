import { Tabs } from 'expo-router';
import { Bike, ClipboardList, History, House, UserRound } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Vibration } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useOpenOrders } from '@/data';
import { enablePush } from '@/push';
import { ring, stopRing } from '@/ring';
import { useText } from '@/text';
import { Button, C, Sheet, T } from '@/ui';

export default function TabsLayout() {
  const { t } = useText(), { bottom } = useSafeAreaInsets(), open = useOpenOrders(), seen = useRef<Set<string> | null>(null), [fresh, setFresh] = useState(false);
  useEffect(() => { enablePush().catch((e: unknown) => console.warn('Push setup failed', e)); }, []);
  // Ring and buzz for an order that arrives while the app is open, even where push is not available.
  useEffect(() => {
    if (!open.data || !open.isFetchedAfterMount) return;
    const ids = open.data.filter((o) => o.status === 'ASSIGNED').map((o) => `${o.id}:${o.assignedAt}`); // a retried order counts as new
    if (seen.current && ids.some((id) => !seen.current!.has(id))) { Vibration.vibrate([0, 400, 200, 400]); ring(); setFresh(true); }
    seen.current = new Set([...(seen.current ?? []), ...ids]);
  }, [open.data, open.isFetchedAfterMount]);
  useEffect(() => stopRing, []);
  const heard = () => { stopRing(); setFresh(false); };
  const count = open.data?.length;
  return (
    <>
      <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: C.primary, tabBarInactiveTintColor: C.muted, tabBarStyle: { height: 66 + bottom, paddingTop: 6 }, tabBarLabelStyle: { fontFamily: 'Poppins_500Medium', fontSize: 12, lineHeight: 20 }, tabBarBadgeStyle: { backgroundColor: C.accent, color: C.ink }, sceneStyle: { backgroundColor: '#F8FAFC' } }}>
        <Tabs.Screen name="index" options={{ title: t('home'), tabBarIcon: ({ color }) => <House color={color} size={24} /> }} />
        <Tabs.Screen name="orders" options={{ title: t('orders'), tabBarBadge: count || undefined, tabBarIcon: ({ color }) => <ClipboardList color={color} size={24} /> }} />
        <Tabs.Screen name="history" options={{ title: t('history'), tabBarIcon: ({ color }) => <History color={color} size={24} /> }} />
        <Tabs.Screen name="profile" options={{ title: t('profile'), tabBarIcon: ({ color }) => <UserRound color={color} size={24} /> }} />
      </Tabs>
      <Sheet open={fresh} onClose={heard} title={t('newOrder')}><T className="text-muted">{t('newOrderText')}</T><Button icon={Bike} title="OK" onPress={heard} /></Sheet>
    </>
  );
}
