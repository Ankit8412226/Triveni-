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
import { listenPush } from '@/push';
import { SessionProvider, useSession } from '@/session';
import { TextProvider, useText } from '@/text';
import { T } from '@/ui';

void SplashScreen.preventAutoHideAsync();
const DAY = 86_400_000;
const client = new QueryClient({ defaultOptions: { queries: { gcTime: DAY, staleTime: 5_000, networkMode: 'always', retry: (n, e) => n < 1 && !(e instanceof ApiError && e.status >= 400 && e.status < 500) }, mutations: { networkMode: 'always' } } });
const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: 'saved-orders' });

function Offline() {
  const { t } = useText(), { isConnected } = useNetInfo(), { bottom } = useSafeAreaInsets();
  return isConnected === false ? <View accessibilityRole="alert" className="bg-ink px-4 pt-2" style={{ paddingBottom: bottom + 8 }}><T w="medium" className="text-center text-sm text-white">{t('offline')}</T></View> : null;
}
function Screens() {
  const { user, ready } = useSession(), [fonts, fontError] = useFonts({ Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold }), router = useRouter(), queries = useQueryClient();
  const shown = ready && (fonts || !!fontError), id = user?.id;
  useEffect(() => { if (shown) void SplashScreen.hideAsync(); }, [shown]);
  useEffect(() => { const s = AppState.addEventListener('change', (v) => focusManager.setFocused(v === 'active')); return () => s.remove(); }, []);
  useEffect(() => (id && shown ? listenPush(() => { void queries.invalidateQueries(); }, (order) => router.push(`/order/${order}`)) : undefined), [id, shown, queries, router]);
  if (!shown) return null;
  return (
    <View className="flex-1 bg-canvas">
      <StatusBar style={user ? 'dark' : 'light'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F8FAFC' } }}>
        <Stack.Protected guard={!!user}><Stack.Screen name="(tabs)" /><Stack.Screen name="order/[id]" /><Stack.Screen name="alerts" /></Stack.Protected>
        <Stack.Protected guard={!user}><Stack.Screen name="login" /></Stack.Protected>
      </Stack>
      <Offline />
    </View>
  );
}
export default function Root() {
  return (
    <SafeAreaProvider><PersistQueryClientProvider client={client} onSuccess={() => client.invalidateQueries()} persistOptions={{ persister, maxAge: DAY, dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === 'success' && ['open', 'order', 'dashboard'].includes(String(q.queryKey[1])) } }}>
      <TextProvider><SessionProvider><Screens /></SessionProvider></TextProvider>
    </PersistQueryClientProvider></SafeAreaProvider>
  );
}
