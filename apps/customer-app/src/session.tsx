import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { SessionDto, UserDto } from '@apna-mart/shared-types';
import { api, onExpired, tokens } from './api';
import { cartLogin, cartLogout, cartReady, syncCart } from './cart';
import { enablePush, forgetPush, pushToken } from './push';

export interface NewAccount { name: string; phone: string; password: string; promoOptIn: boolean }
interface Session {
  user: UserDto | null; ready: boolean;
  /** Logged in and past any forced password change. */
  signedIn: boolean;
  login(phone: string, password: string): Promise<UserDto>; register(a: NewAccount): Promise<UserDto>; start(s: SessionDto): Promise<UserDto>; keep(u: UserDto): void; logout(): Promise<void>;
}
const Ctx = createContext<Session | null>(null);
export const useSession = () => useContext(Ctx)!;
const KEY = 'customer';

export function SessionProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  const [user, setUser] = useState<UserDto | null>(null), [ready, setReady] = useState(false);
  const signedIn = !!user && !user.mustChangePassword;
  const keep = useCallback((u: UserDto) => { setUser(u); void AsyncStorage.setItem(KEY, JSON.stringify(u)); }, []);
  const wipe = useCallback(async () => { cartLogout(); setUser(null); client.removeQueries({ queryKey: ['mine'] }); await AsyncStorage.removeItem(KEY); }, [client]);

  useEffect(() => {
    onExpired(() => void wipe());
    void (async () => {
      try {
        await cartReady;
        if (!(await tokens.get())) return;
        const saved = await AsyncStorage.getItem(KEY);
        // The shop opens straight away, also without internet; the account is checked behind it.
        const check = api.get<UserDto>('/auth/me').then(async (u) => { if (await tokens.get()) keep(u); }, () => {});
        if (saved) setUser(JSON.parse(saved) as UserDto); else await check;
      } finally { setReady(true); }
    })();
  }, [keep, wipe]);
  useEffect(() => {
    if (!signedIn) return;
    cartLogin().catch(() => {});
    enablePush(false).catch((e: unknown) => console.warn('Push setup failed', e));
    const s = AppState.addEventListener('change', (v) => { if (v === 'active') syncCart().catch(() => {}); });
    return () => s.remove();
  }, [signedIn, user?.id]);

  const start = async (s: SessionDto) => { await tokens.set({ accessToken: s.accessToken, refreshToken: s.refreshToken }); keep(s.user); return s.user; };
  const login = async (phone: string, password: string) => start(await api.login<SessionDto>('/auth/login', { phone, password }));
  const register = async (a: NewAccount) => start(await api.login<SessionDto>('/auth/register', a));
  const logout = async () => {
    await syncCart().catch(() => {});
    const t = await tokens.get();
    await api.login('/auth/logout', { refreshToken: t?.refreshToken, pushToken: pushToken() }).catch(() => {});
    forgetPush(); await tokens.clear(); await wipe();
  };
  return <Ctx.Provider value={{ user, ready, signedIn, login, register, start, keep, logout }}>{children}</Ctx.Provider>;
}
