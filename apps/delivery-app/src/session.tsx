import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { SessionDto, UserDto } from '@apna-mart/shared-types';
import { api, isOffline, onExpired, tokens } from './api';
import { forgetPush, pushToken } from './push';

interface Session { user: UserDto | null; ready: boolean; login(phone: string, password: string): Promise<void>; logout(): Promise<void> }
const Ctx = createContext<Session | null>(null);
export const useSession = () => useContext(Ctx)!;
const KEY = 'rider';

export function SessionProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [user, setUser] = useState<UserDto | null>(null);
  const [ready, setReady] = useState(false);
  const keep = useCallback((u: UserDto) => { setUser(u); void AsyncStorage.setItem(KEY, JSON.stringify(u)); }, []);
  /** Customer addresses must not stay on the phone after logout. */
  const wipe = useCallback(async () => { setUser(null); client.clear(); await AsyncStorage.multiRemove([KEY, 'saved-orders']); }, [client]);

  useEffect(() => {
    onExpired(() => void wipe());
    void (async () => {
      try {
        if (await tokens.get()) {
          const saved = await AsyncStorage.getItem(KEY);
          try { keep(await api.get<UserDto>('/auth/me')); }
          catch (e) { if (saved && (isOffline(e) || (await tokens.get()))) setUser(JSON.parse(saved) as UserDto); }
        }
      } finally { setReady(true); }
    })();
  }, [keep, wipe]);

  const login = async (phone: string, password: string) => {
    const s = await api.login<SessionDto>('/auth/delivery/login', { phone, password });
    await tokens.set({ accessToken: s.accessToken, refreshToken: s.refreshToken });
    keep(s.user);
  };
  const logout = async () => {
    const t = await tokens.get();
    await api.login('/auth/logout', { refreshToken: t?.refreshToken, pushToken: pushToken() }).catch(() => {});
    forgetPush(); await tokens.clear(); await wipe();
  };
  return <Ctx.Provider value={{ user, ready, login, logout }}>{children}</Ctx.Provider>;
}
