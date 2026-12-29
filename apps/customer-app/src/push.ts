import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { api } from './api';

export type PushData = Record<string, unknown>;
let token: string | undefined;
export const pushToken = () => token;
export const forgetPush = () => { token = undefined; };

/** Expo Go on Android and browsers have no push, and loading the module there fails. */
const available = Platform.OS !== 'web' && !(Platform.OS === 'android' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient);
const load = () => import('expo-notifications');

/** Registers this phone. Asks for permission only when told to. Returns false when alerts are off. */
export async function enablePush(ask: boolean): Promise<boolean> {
  if (!available || !Device.isDevice) return true;
  const N = await load();
  N.setNotificationHandler({ handleNotification: () => Promise.resolve({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
  // The server sends to the channel called "default".
  if (Platform.OS === 'android') await N.setNotificationChannelAsync('default', { name: 'Order updates', importance: N.AndroidImportance.HIGH, sound: 'default' });
  const now = await N.getPermissionsAsync();
  if (!(now.granted || (ask && now.canAskAgain && (await N.requestPermissionsAsync()).granted))) return false;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
  if (!projectId) { console.warn('Push is off: EXPO_PUBLIC_EAS_PROJECT_ID is not set'); return true; }
  token = (await N.getExpoPushTokenAsync({ projectId })).data;
  await api.post('/devices/register', { token, platform: Platform.OS, app: 'customer' });
  return true;
}
/** Calls back when an alert arrives, and when one is tapped (also when the tap started the app). */
export function listenPush(onArrive: () => void, onTap: (data: PushData) => void): () => void {
  if (!available) return () => {};
  let stop = () => {}, closed = false;
  void load().then((N) => {
    if (closed) return;
    const tapped = (r: { notification: { request: { content: { data?: PushData | null } } } }) => onTap(r.notification.request.content.data ?? {});
    const a = N.addNotificationReceivedListener(onArrive), b = N.addNotificationResponseReceivedListener(tapped);
    const first = N.getLastNotificationResponse();
    if (first) { tapped(first); N.clearLastNotificationResponse(); }
    stop = () => { a.remove(); b.remove(); };
  });
  return () => { closed = true; stop(); };
}
/** Where an alert or a banner leads, or null when it is only a message. */
export function linkTo(d: PushData): string | null {
  if (typeof d.orderId === 'string') return `/order/${d.orderId}`;
  if (typeof d.linkId !== 'string') return null;
  return d.linkType === 'PRODUCT' ? `/product/${d.linkId}` : d.linkType === 'CATEGORY' ? `/products?categoryId=${d.linkId}` : d.linkType === 'COUPON' ? `/offers?coupon=${d.linkId}` : null;
}
