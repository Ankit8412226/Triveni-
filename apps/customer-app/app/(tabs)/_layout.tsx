import { Tabs } from 'expo-router';
import { ClipboardList, House, LayoutGrid, ShoppingCart, UserRound } from 'lucide-react-native';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { countOf, useCart } from '@/cart';
import { C } from '@/ui';

export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets(), n = useCart((s) => countOf(s.lines)), small = useWindowDimensions().width < 360;
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: C.primary, tabBarInactiveTintColor: C.muted, tabBarStyle: { height: 64 + bottom, paddingTop: 6 }, tabBarLabelStyle: { fontFamily: 'Poppins_500Medium', fontSize: small ? 9.5 : 11, lineHeight: 18 }, tabBarItemStyle: { paddingHorizontal: 0 }, tabBarBadgeStyle: { backgroundColor: C.accent, color: C.ink }, sceneStyle: { backgroundColor: '#F8FAFC' } }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color }) => <House color={color} size={23} /> }} />
      <Tabs.Screen name="categories" options={{ title: 'Categories', tabBarIcon: ({ color }) => <LayoutGrid color={color} size={23} /> }} />
      <Tabs.Screen name="cart" options={{ title: 'Cart', tabBarBadge: n || undefined, tabBarIcon: ({ color }) => <ShoppingCart color={color} size={23} /> }} />
      <Tabs.Screen name="orders" options={{ title: 'My Orders', tabBarIcon: ({ color }) => <ClipboardList color={color} size={23} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color }) => <UserRound color={color} size={23} /> }} />
    </Tabs>
  );
}
