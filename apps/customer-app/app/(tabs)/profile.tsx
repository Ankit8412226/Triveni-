import { useMutation } from '@tanstack/react-query';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Bell, BellOff, ClipboardList, FileText, KeyRound, LogIn, LogOut, Mail, MapPin, MessageCircle, Pencil, Phone, ShieldCheck, TicketPercent, Undo2, UserX } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, AppState, Linking, Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { UserDto } from '@apna-mart/shared-types';
import { api } from '@/api';
import { open, useStore } from '@/data';
import { ChangePassword } from '@/password';
import { enablePush } from '@/push';
import { useSession } from '@/session';
import { Button, C, Card, IconButton, Input, Notice, Problem, Row, Sheet, T } from '@/ui';

const Line = () => <View className="ml-[72px] h-px bg-line" />;
const clock = (t: string) => { const [h, m] = t.split(':').map(Number) as [number, number]; return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`; };
export default function Profile() {
  const { user, signedIn, keep, logout } = useSession(), router = useRouter(), { top } = useSafeAreaInsets(), s = useStore().data;
  const [sheet, setSheet] = useState<'name' | 'password' | 'logout' | 'delete' | null>(null), [name, setName] = useState(''), [said, setSaid] = useState(''), [muted, setMuted] = useState(false), close = () => setSheet(null);
  const edit = useMutation({ mutationFn: (v: { name?: string; promoOptIn?: boolean }) => api.patch<UserDto>('/users/me', v), onSuccess: (u) => { keep(u); close(); } }), leave = useMutation({ mutationFn: logout, onSuccess: close });
  const erase = useMutation({ mutationFn: (undo: boolean) => (undo ? api.delete<UserDto>('/users/me/deletion-request') : api.post<UserDto>('/users/me/deletion-request')), onSuccess: (u) => { keep(u); close(); } });
  useEffect(() => { if (!signedIn) return; const check = () => { enablePush(false).then((on) => setMuted(!on), () => {}); }; check(); const l = AppState.addEventListener('change', (v) => { if (v === 'active') check(); }); return () => l.remove(); }, [signedIn]);
  const show = (v: typeof sheet) => { setSaid(''); edit.reset(); erase.reset(); setName(user?.name ?? ''); setSheet(v); }, reach = (url: string, what: string) => open(url, () => Alert.alert('Contact the store', what));
  const contact = s && [s.contactNumber && ([Phone, 'Call the store', s.contactNumber, `tel:+91${s.contactNumber}`] as const), s.whatsappNumber && ([MessageCircle, 'WhatsApp the store', s.whatsappNumber, `https://wa.me/91${s.whatsappNumber}`] as const), s.supportEmail && ([Mail, 'Email the store', s.supportEmail, `mailto:${s.supportEmail}`] as const)].filter((x) => !!x);
  return (
    <ScrollView contentContainerClassName="pb-10">
      <View className="rounded-b-3xl bg-dark pb-12" style={{ paddingTop: top + 12 }}><View className="w-full max-w-2xl gap-4 self-center px-5"><T w="bold" accessibilityRole="header" className="text-2xl text-white">Profile</T>
        {user && signedIn ? <View className="flex-row items-center gap-4"><View className="size-16 items-center justify-center rounded-full bg-accent"><T w="bold" className="text-3xl leading-10">{user.name.charAt(0).toUpperCase()}</T></View><View className="flex-1"><T w="semi" className="text-xl text-white">{user.name}</T><T className="text-white/80">{user.phone}</T></View><IconButton onDark icon={Pencil} label="Edit profile" onPress={() => show('name')} /></View>
          : <View className="gap-1 pb-2"><T w="semi" className="text-lg text-white">Welcome to Apna Mart</T><T className="text-white/80">Log in to order, follow your deliveries and save your address.</T></View>}</View></View>
      <View className="-mt-8 w-full max-w-2xl gap-4 self-center px-4">
      {signedIn ? <Card className="flex-row p-2">{([[ClipboardList, 'Orders', 'My orders', '/orders'], [MapPin, 'Addresses', 'Saved addresses', '/addresses'], [TicketPercent, 'Offers', 'Offers and coupons', '/offers'], [Bell, 'Alerts', 'Notifications', '/notifications']] as const).map(([Icon, title, label, to]) => <Pressable key={to} accessibilityRole="button" accessibilityLabel={label} onPress={() => router.navigate(to)} className="min-h-20 flex-1 items-center justify-center gap-1.5 rounded-xl py-2 active:bg-light"><View className="size-11 items-center justify-center rounded-full bg-light"><Icon color={C.primary} size={21} /></View><T w="medium" className="text-xs">{title}</T></Pressable>)}</Card>
        : <Card className="gap-3"><Button icon={LogIn} title="Log in or create account" onPress={() => router.push('/login')} /><Button kind="outline" icon={TicketPercent} title="See offers" onPress={() => router.push('/offers')} /></Card>}
      {!!said && <T accessibilityRole="alert" w="medium" className="text-primary">{said}</T>}
      {user?.deletionRequestedAt && <View className="gap-2"><Notice>You asked us to delete your account. The store will do this within 30 days, once any open orders are finished.</Notice><Problem error={erase.error} /><Button kind="outline" icon={Undo2} title="Keep my account" loading={erase.isPending} onPress={() => erase.mutate(true)} /></View>}
      {signedIn && muted && <Card className="gap-3 border-amber-300 bg-amber-50"><View className="flex-row items-center gap-3"><BellOff color="#92400E" size={22} /><T w="semi" className="flex-1">Order alerts are off on this phone</T></View><Button kind="outline" title="Turn on alerts" onPress={() => { enablePush(true).then((on) => (on ? setMuted(false) : Linking.openSettings()), () => {}); }} /></Card>}
      {signedIn && <>
        <Card className="flex-row items-center gap-3"><View className="flex-1"><T w="medium">Offers from the store</T><T className="text-sm text-muted">Messages about your orders always come.</T></View><Switch accessibilityLabel="Offers from the store" value={user!.promoOptIn} disabled={edit.isPending} onValueChange={(v) => edit.mutate({ promoOptIn: v })} trackColor={{ true: C.primary, false: '#CBD5E1' }} thumbColor="#fff" /></Card>{!sheet && <Problem error={edit.error} />}
      </>}
      {!!contact?.length && <Card className="p-0">{contact.map(([Icon, title, value, url], i) => <View key={title}>{i > 0 && <Line />}<Row icon={Icon} title={title} text={value} onPress={() => reach(url, value)} /></View>)}</Card>}
      <Card className="p-0"><Row icon={ShieldCheck} title="Privacy policy" onPress={() => router.push('/info/privacy')} /><Line /><Row icon={FileText} title="Terms and conditions" onPress={() => router.push('/info/terms')} /><Line /><Row icon={FileText} title="Cancellation policy" onPress={() => router.push('/info/cancellation')} /></Card>
      {signedIn && <Card className="p-0"><Row icon={KeyRound} title="Change password" onPress={() => show('password')} /><Line /><Row icon={LogOut} title="Log out" onPress={() => show('logout')} />{!user!.deletionRequestedAt && <><Line /><Row danger icon={UserX} title="Delete account" onPress={() => show('delete')} /></>}</Card>}
      <View className="items-center">{s && <T className="text-center text-sm text-muted">{[s.storeAddress, `Open ${clock(s.openingTime)} to ${clock(s.closingTime)}`].filter(Boolean).join('\n')}</T>}<T className="mt-2 text-xs text-muted">Apna Mart by Triveni Enterprises · {Constants.expoConfig?.version}</T></View>
      </View>
      <Sheet open={sheet === 'name'} onClose={close} title="Edit profile"><Input label="Your name" maxLength={80} value={name} onChangeText={setName} /><T className="text-sm text-muted">Your mobile number is your login. Ask the store if it has to change.</T><Problem error={edit.error} /><Button title="Save" disabled={!name.trim()} loading={edit.isPending} onPress={() => edit.mutate({ name: name.trim() })} /></Sheet>
      <Sheet open={sheet === 'password'} onClose={close} title="Change password"><ChangePassword onDone={() => { close(); setSaid('Password changed'); }} /></Sheet>
      <Sheet open={sheet === 'logout'} onClose={close} title="Log out?"><T className="text-muted">Your cart and orders are waiting when you log in again.</T><Button kind="danger" title="Log out" loading={leave.isPending} onPress={() => leave.mutate()} /><Button kind="outline" title="Stay logged in" onPress={close} /></Sheet>
      <Sheet open={sheet === 'delete'} onClose={close} title="Delete your account?"><T>Within 30 days we erase your name, number, password, saved addresses, cart and notifications. Records of past orders are kept for accounts and tax, with the name, number and address used for each delivery.</T><T className="text-muted">Until then you can change your mind here.</T><Problem error={erase.error} /><Button kind="danger" title="Delete my account" loading={erase.isPending} onPress={() => erase.mutate(false)} /><Button kind="outline" title="Keep my account" onPress={close} /></Sheet>
    </ScrollView>
  );
}
