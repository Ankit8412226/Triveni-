import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { ApiError, createApiClient, type TokenStore } from '@apna-mart/api-client';

/** While developing, the backend runs on the same computer as Expo, so its address is already known. */
function backendUrl(): string {
  const set = process.env.EXPO_PUBLIC_API_URL;
  if (set) return set.replace(/\/$/, '');
  if (!__DEV__) throw new Error('EXPO_PUBLIC_API_URL is missing from this build');
  return `http://${Constants.expoConfig?.hostUri?.split(':')[0] ?? 'localhost'}:8000`;
}
export const BACKEND = backendUrl();
/** Development pictures are served from "localhost", which on a phone means the phone itself. */
export const picture = (url: string) => (__DEV__ ? url.replace(/^http:\/\/(localhost|127\.0\.0\.1):8000/, BACKEND) : url);

const KEY = 'apna-mart-customer';
// The web build exists for testing only; phones keep the session in the system keychain.
const vault = Platform.OS === 'web' ? { get: () => AsyncStorage.getItem(KEY), set: (v: string) => AsyncStorage.setItem(KEY, v), clear: () => AsyncStorage.removeItem(KEY) }
  : { get: () => SecureStore.getItemAsync(KEY), set: (v: string) => SecureStore.setItemAsync(KEY, v), clear: () => SecureStore.deleteItemAsync(KEY) };
let cached: Awaited<ReturnType<TokenStore['get']>> | undefined;
export const tokens: TokenStore = {
  async get() {
    if (cached === undefined) { const v = await vault.get().catch(() => null); cached = v ? JSON.parse(v) as NonNullable<typeof cached> : null; }
    return cached;
  },
  async set(t) { cached = t; await vault.set(JSON.stringify(t)); },
  async clear() { cached = null; await vault.clear(); },
};

let expired = () => {};
export const onExpired = (f: () => void) => { expired = f; };
export const api = createApiClient({ baseUrl: `${BACKEND}/api/v1`, tokens, onSessionExpired: () => expired() });
export const isOffline = (e: unknown) => e instanceof ApiError && e.isNetwork;
export const messageOf = (e: unknown) => (e instanceof ApiError ? e.errors[0]?.message ?? e.message : 'Something went wrong. Please try again.');
