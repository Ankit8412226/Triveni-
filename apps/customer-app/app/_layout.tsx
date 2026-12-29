import '../global.css';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNetInfo } from '@react-native-community/netinfo';
import { Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold, useFonts } from '@expo-google-fonts/poppins';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { QueryClient, focusManager, useQueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '@apna-mart/api-client';
import { AlertPopup } from '@/alert';
import { syncCart, useCart } from '@/cart';
import { linkTo, listenPush } from '@/push';
import { SessionProvider, useSession } from '@/session';
import { T } from '@/ui';
import { Welcome } from '@/welcome';

void SplashScreen.preventAutoHideAsync();
const DAY = 86_400_000;
const client = new QueryClient({ defaultOptions: { queries: { gcTime: DAY, staleTime: 5_000, networkMode: 'always', retry: (n, e) => n < 1 && !(e instanceof ApiError && e.status >= 400 && e.status < 500) }, mutations: { networkMode: 'always' } } });
const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: 'saved-shop' });

function Offline() {
  const { isConnected } = useNetInfo(), { bottom } = useSafeAreaInsets(), queries = useQueryClient();
  useEffect(() => { if (isConnected) { syncCart().catch(() => {}); void queries.invalidateQueries(); } }, [isConnected, queries]);
  return isConnected === false ? <View accessibilityRole="alert" className="bg-ink px-4 pt-2" style={{ paddingBottom: bottom + 8 }}><T w="medium" className="text-center text-sm text-white">No internet. You can look around and fill your cart.</T></View> : null;
}
function Screens() {
  const { user, ready, signedIn } = useSession(), [fonts, fontError] = useFonts({ Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold }), router = useRouter(), queries = useQueryClient(), welcomed = useCart((s) => s.welcomed);
  const shown = ready && (fonts || !!fontError), locked = !!user && !signedIn;
  useEffect(() => { if (shown) void SplashScreen.hideAsync(); }, [shown]);
  useEffect(() => { const s = AppState.addEventListener('change', (v) => focusManager.setFocused(v === 'active')); return () => s.remove(); }, []);
  useEffect(() => (signedIn && shown ? listenPush(() => { void queries.invalidateQueries({ queryKey: ['mine'] }); }, (d) => router.push((linkTo(d) ?? '/notifications') as '/')) : undefined), [signedIn, shown, queries, router]);
  if (!shown) return null;
  return (
    <View className="flex-1 bg-canvas">
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F8FAFC' } }}>
        <Stack.Protected guard={!locked}>{['(tabs)', 'products', 'search', 'product/[id]', 'login', 'checkout', 'placed/[id]', 'order/[id]', 'addresses', 'address', 'notifications', 'info/[page]', 'offers'].map((name) => <Stack.Screen key={name} name={name} />)}</Stack.Protected>
        <Stack.Protected guard={locked}><Stack.Screen name="new-password" /></Stack.Protected>
      </Stack>
      <Offline />
      {signedIn && <AlertPopup />}
      {!welcomed && <Welcome />}
    </View>
  );
}
export default function Root() {
  return (
    <SafeAreaProvider><PersistQueryClientProvider client={client} onSuccess={() => client.invalidateQueries({ queryKey: ['shop'] })} persistOptions={{ persister, maxAge: DAY, dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === 'success' && q.queryKey[0] === 'shop' } }}>
      <SessionProvider><Screens /></SessionProvider>
    </PersistQueryClientProvider></SafeAreaProvider>
  );
}
