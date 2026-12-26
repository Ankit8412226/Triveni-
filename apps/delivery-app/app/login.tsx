import { Eye, EyeOff } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMutation } from '@tanstack/react-query';
import mark from '../assets/mark.png';
import { useSession } from '@/session';
import { useText } from '@/text';
import { Button, C, Problem, T } from '@/ui';

export default function Login() {
  const { t, lang, setLang } = useText(), { login } = useSession(), { top, bottom } = useSafeAreaInsets();
  const [phone, setPhone] = useState(''), [password, setPassword] = useState(''), [shown, setShown] = useState(false), [empty, setEmpty] = useState(false);
  const next = useRef<TextInput>(null);
  const go = useMutation({ mutationFn: () => login(phone.trim(), password), networkMode: 'always' });
  const submit = () => { const missing = !phone.trim() || !password; setEmpty(missing); if (!missing) go.mutate(); };
  const box = 'min-h-14 rounded-2xl border-2 border-line bg-white px-4 font-regular text-lg text-ink focus:border-primary';
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1 bg-dark">
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="grow justify-between" contentContainerStyle={{ paddingTop: top + 16 }}>
        <View className="px-6">
          <Pressable accessibilityRole="button" onPress={() => setLang(lang === 'hi' ? 'en' : 'hi')} className="min-h-12 justify-center self-end rounded-full bg-white/15 px-5 active:bg-white/25"><T w="medium" className="text-white">{lang === 'hi' ? 'English' : 'हिंदी'}</T></Pressable>
          <View className="items-center py-10"><View className="rounded-3xl bg-white p-3"><Image source={mark} style={{ width: 84, height: 84 }} accessibilityIgnoresInvertColors /></View><T w="bold" className="mt-5 text-3xl text-white">Apna Mart</T><T className="text-white/80">By Triveni Enterprises</T></View>
        </View>
        <View className="gap-4 rounded-t-[32px] bg-canvas px-6 pt-8" style={{ paddingBottom: bottom + 24 }}>
          <View><T w="bold" accessibilityRole="header" className="text-2xl">{t('welcome')}</T><T className="text-muted">{t('loginHint')}</T></View>
          <View className="gap-1.5"><T w="medium">{t('phone')}</T><TextInput accessibilityLabel={t('phone')} className={box} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={16} returnKeyType="next" onSubmitEditing={() => next.current?.focus()} /></View>
          <View className="gap-1.5"><T w="medium">{t('password')}</T><View><TextInput ref={next} accessibilityLabel={t('password')} className={`${box} pr-14`} value={password} onChangeText={setPassword} secureTextEntry={!shown} autoCapitalize="none" autoCorrect={false} autoComplete="current-password" returnKeyType="go" onSubmitEditing={submit} /><Pressable accessibilityRole="button" accessibilityLabel={shown ? t('hide') : t('show')} onPress={() => setShown(!shown)} className="absolute right-1 top-1 size-12 items-center justify-center">{shown ? <EyeOff color={C.muted} size={22} /> : <Eye color={C.muted} size={22} />}</Pressable></View></View>
          {empty && <T accessibilityRole="alert" className="text-sm text-danger">{t('needBoth')}</T>}<Problem error={go.error} />
          <Button title={t('login')} loading={go.isPending} onPress={submit} />
          <T className="text-center text-sm text-muted">{t('noAccount')} {t('forgot')}</T>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
