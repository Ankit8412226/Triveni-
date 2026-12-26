import { useMutation } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { BellOff, BellRing, KeyRound, LogOut, Phone } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { AppState, Linking, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SessionDto } from '@apna-mart/shared-types';
import { api, tokens } from '@/api';
import { useStore } from '@/data';
import { useCall } from '@/order-card';
import { enablePush } from '@/push';
import { ring } from '@/ring';
import { useSession } from '@/session';
import { useText } from '@/text';
import { Button, Card, Choice, Problem, Sheet, T } from '@/ui';

function ChangePassword({ onDone }: { onDone: () => void }) {
  const { t } = useText(), [current, setCurrent] = useState(''), [fresh, setFresh] = useState('');
  const save = useMutation({ networkMode: 'always', mutationFn: () => api.post<SessionDto>('/auth/change-password', { currentPassword: current, newPassword: fresh }), onSuccess: async (s) => { await tokens.set({ accessToken: s.accessToken, refreshToken: s.refreshToken }); onDone(); } });
  const box = 'min-h-14 rounded-2xl border-2 border-line px-4 font-regular text-lg text-ink focus:border-primary';
  return <><View className="gap-1.5"><T w="medium">{t('currentPw')}</T><TextInput accessibilityLabel={t('currentPw')} className={box} secureTextEntry autoCapitalize="none" value={current} onChangeText={setCurrent} /></View><View className="gap-1.5"><T w="medium">{t('newPw')}</T><TextInput accessibilityLabel={t('newPw')} className={box} secureTextEntry autoCapitalize="none" autoComplete="new-password" value={fresh} onChangeText={setFresh} /><T className="text-sm text-muted">{t('pwRule')}</T></View><Problem error={save.error} /><Button title={t('save')} disabled={!current || !fresh} loading={save.isPending} onPress={() => save.mutate()} /></>;
}
export default function Profile() {
  const { t, lang, setLang } = useText(), { user, logout } = useSession(), { top } = useSafeAreaInsets(), store = useStore().data, dial = useCall();
  const [sheet, setSheet] = useState<'password' | 'logout' | null>(null), [saved, setSaved] = useState(false), [muted, setMuted] = useState(false);
  const leave = useMutation({ mutationFn: logout, networkMode: 'always' });
  useEffect(() => { const check = () => { enablePush().then((on) => setMuted(!on), () => {}); }; check(); const s = AppState.addEventListener('change', (v) => { if (v === 'active') check(); }); return () => s.remove(); }, []);
  return (
    <ScrollView contentContainerClassName="gap-4 px-5 pb-8" contentContainerStyle={{ paddingTop: top + 12 }}>
      <T w="bold" accessibilityRole="header" className="text-2xl">{t('profile')}</T>
      <Card className="flex-row items-center gap-4"><View className="size-16 items-center justify-center rounded-full bg-light"><T w="bold" className="text-2xl text-primary">{user?.name.charAt(0).toUpperCase()}</T></View><View className="flex-1"><T w="semi" className="text-lg">{user?.name}</T><T className="text-muted">{user?.phone}</T></View></Card>
      {muted && <Card className="gap-3 border-amber-300 bg-amber-50"><View className="flex-row items-center gap-3"><BellOff color="#92400E" size={22} /><T w="semi" className="flex-1">{t('pushOff')}</T></View><T className="text-sm">{t('pushOffText')}</T><Button kind="outline" title={t('settings')} onPress={() => void Linking.openSettings()} /></Card>}
      <Card className="gap-3"><T w="medium">{t('language')}</T><Choice value={lang} onChange={setLang} items={[{ value: 'en', label: 'English' }, { value: 'hi', label: 'हिंदी' }]} /></Card>
      {saved && <T accessibilityRole="alert" w="medium" className="text-primary">{t('saved')}</T>}
      {!!store?.contactNumber && <Button kind="outline" icon={Phone} title={t('callStore')} onPress={() => dial(store.contactNumber)} />}
      <Button kind="outline" icon={BellRing} title={t('testRing')} onPress={() => ring(2_300)} />
      <Button kind="outline" icon={KeyRound} title={t('changePw')} onPress={() => { setSaved(false); setSheet('password'); }} />
      <Button kind="quiet" icon={LogOut} title={t('logout')} onPress={() => setSheet('logout')} />
      <T className="text-center text-xs text-muted">Apna Mart Delivery {Constants.expoConfig?.version}</T>
      <Sheet open={sheet === 'password'} onClose={() => setSheet(null)} title={t('changePw')}><ChangePassword onDone={() => { setSheet(null); setSaved(true); }} /></Sheet>
      <Sheet open={sheet === 'logout'} onClose={() => setSheet(null)} title={t('logoutAsk')}><T className="text-muted">{t('logoutText')}</T><Button kind="danger" title={t('logout')} loading={leave.isPending} onPress={() => leave.mutate()} /><Button kind="outline" title={t('back')} onPress={() => setSheet(null)} /></Sheet>
    </ScrollView>
  );
}
