import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Image, View } from 'react-native';
import type { UserDto } from '@apna-mart/shared-types';
import { phoneLoginBody, registerBody } from '@apna-mart/validation';
import mark from '../assets/mark.png';
import { useStore } from '@/data';
import { useSession } from '@/session';
import { Button, Choice, Field, Header, Link, Page, Problem, T, Tick } from '@/ui';

const PHONE = { label: 'Mobile number', keyboardType: 'phone-pad', autoComplete: 'tel', textContentType: 'telephoneNumber', maxLength: 16 } as const;
function LogIn({ done }: { done: (u: UserDto) => void }) {
  const { login } = useSession(), store = useStore().data, form = useForm({ resolver: zodResolver(phoneLoginBody), defaultValues: { phone: '', password: '' } });
  const go = useMutation({ mutationFn: (v: { phone: string; password: string }) => login(v.phone, v.password), onSuccess: done }), submit = form.handleSubmit((v) => go.mutate(v));
  return <><Field control={form.control} name="phone" {...PHONE} /><Field control={form.control} name="password" label="Password" password autoComplete="current-password" returnKeyType="go" onSubmitEditing={() => void submit()} /><Problem error={go.error} /><Button title="Log in" loading={go.isPending} onPress={() => void submit()} /><T className="text-center text-sm text-muted">Forgot your password? Call the store{store?.contactNumber ? ` on ${store.contactNumber}` : ''} from your number, and they will give you a new one.</T></>;
}
function Register({ done }: { done: (u: UserDto) => void }) {
  const { register } = useSession(), router = useRouter(), form = useForm({ resolver: zodResolver(registerBody), defaultValues: { name: '', phone: '', password: '', promoOptIn: false } }), offers = form.watch('promoOptIn');
  const go = useMutation({ mutationFn: register, onSuccess: done }), submit = form.handleSubmit((v) => go.mutate(v));
  return (
    <><Field control={form.control} name="name" label="Your name" autoComplete="name" autoCapitalize="words" maxLength={80} /><Field control={form.control} name="phone" {...PHONE} hint="The store calls this number about your order." /><Field control={form.control} name="password" label="Choose a password" password autoComplete="new-password" hint="At least 8 characters, with a letter and a number." />
      <Tick checked={!!offers} onChange={(v) => form.setValue('promoOptIn', v)}><T className="text-sm">Send me offers from the store. You can turn this off at any time.</T></Tick>
      <Problem error={go.error} /><Button title="Create account" loading={go.isPending} onPress={() => void submit()} />
      <View className="items-center"><T className="text-center text-sm text-muted">By creating an account you agree to the</T><View className="flex-row gap-3"><Link title="Terms" onPress={() => router.push('/info/terms')} /><Link title="Privacy policy" onPress={() => router.push('/info/privacy')} /></View></View></>
  );
}
export default function Login() {
  const { next } = useLocalSearchParams<{ next?: string }>(), router = useRouter(), [mode, setMode] = useState<'login' | 'register'>('login');
  // Only a page inside the app, never an address from a link. A temporary password leads to its own screen instead.
  const done = (u: UserDto) => { if (u.mustChangePassword) return; if (next?.startsWith('/') && !next.startsWith('//')) router.replace(next as '/'); else if (router.canGoBack()) router.back(); else router.replace('/'); };
  return (
    <View className="flex-1"><Header title={mode === 'login' ? 'Log in' : 'Create account'} />
      <Page><View className="items-center gap-2 py-3"><Image source={mark} style={{ width: 72, height: 72 }} accessibilityIgnoresInvertColors /><T w="bold" className="text-2xl text-dark">Apna Mart</T></View>
        <Choice value={mode} onChange={setMode} items={[{ value: 'login', label: 'I have an account' }, { value: 'register', label: 'I am new' }]} />
        {mode === 'login' ? <LogIn done={done} /> : <Register done={done} />}
      </Page></View>
  );
}
