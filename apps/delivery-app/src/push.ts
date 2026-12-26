import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { api } from './api';

let token: string | undefined;
export const pushToken = () => token;
export const forgetPush = () => { token = undefined; };

/** Expo Go on Android and browsers have no push, and loading the module there fails. */
const available = Platform.OS !== 'web' && !(Platform.OS === 'android' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient);
const load = () => import('expo-notifications');

/** Returns false only when the person has switched alerts off. */
export async function enablePush(): Promise<boolean> {
  if (!available || !Device.isDevice) return true;
  const N = await load();
  N.setNotificationHandler({ handleNotification: () => Promise.resolve({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
  if (Platform.OS === 'android') await N.setNotificationChannelAsync('deliveries', { name: 'Deliveries', importance: N.AndroidImportance.MAX, vibrationPattern: [0, 400, 200, 400], sound: 'default' });
  const now = await N.getPermissionsAsync();
  if (!(now.granted || (now.canAskAgain && (await N.requestPermissionsAsync()).granted))) return false;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (!projectId) { console.warn('Push is off: EXPO_PUBLIC_EAS_PROJECT_ID is not set'); return true; }
  token = (await N.getExpoPushTokenAsync({ projectId })).data;
  await api.post('/devices/register', { token, platform: Platform.OS, app: 'delivery' });
  return true;
}
/** Calls back when an alert arrives, and when one is tapped (also when the tap started the app). */
export function listenPush(onArrive: () => void, onTap: (orderId: string) => void): () => void {
  if (!available) return () => {};
  let stop = () => {}, closed = false;
  void load().then((N) => {
    if (closed) return;
    const tapped = (r: { notification: { request: { content: { data?: Record<string, unknown> | null } } } } | null) => { const id = r?.notification.request.content.data?.orderId; if (typeof id === 'string') onTap(id); };
    const a = N.addNotificationReceivedListener(onArrive), b = N.addNotificationResponseReceivedListener(tapped);
    const first = N.getLastNotificationResponse();
    if (first) { tapped(first); N.clearLastNotificationResponse(); }
    stop = () => { a.remove(); b.remove(); };
  });
  return () => { closed = true; stop(); };
}
