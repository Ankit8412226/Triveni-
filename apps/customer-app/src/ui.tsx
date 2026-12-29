import { ArrowLeft, ChevronRight, Eye, EyeOff, LogIn, X, type LucideIcon } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useState, type ReactNode, type Ref } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View, type TextInputProps, type TextProps } from 'react-native';
import { useController, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { OrderStatus } from '@apna-mart/shared-types';
import { STATUS_COLORS } from '@apna-mart/shared-utils';
import { messageOf } from './api';

export const C = { primary: '#15803D', dark: '#14532D', ink: '#17251B', muted: '#526157', danger: '#DC2626', accent: '#FFB703' };
export const SHADOW = { shadowColor: '#14532D', shadowOpacity: 0.07, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 };
type W = 'regular' | 'medium' | 'semi' | 'bold';
const FONT = { regular: 'font-regular', medium: 'font-medium', semi: 'font-semi', bold: 'font-bold' };
/** Android needs one font family per weight, so weight is a prop and not a style. */
export const T = ({ w = 'regular', className = '', ...p }: TextProps & { w?: W }) => <Text {...p} className={`${FONT[w]} ${/\btext-(xs|sm|base|lg|xl|\dxl)\b/.test(className) ? '' : 'text-base'} ${/\btext-(white|muted|primary|danger|dark|ink|green|amber)/.test(className) ? '' : 'text-ink'} ${className}`} />;
export const Title = ({ children }: { children: ReactNode }) => <T w="bold" accessibilityRole="header" className="text-lg">{children}</T>;

const KIND = { primary: ['bg-primary active:bg-dark', 'text-white', '#fff'], outline: ['border-2 border-line bg-white active:bg-light', 'text-ink', C.ink], danger: ['bg-danger active:opacity-80', 'text-white', '#fff'], quiet: ['active:bg-light', 'text-danger', C.danger] } as const;
export function Button({ title, icon: Icon, onPress, kind = 'primary', loading, disabled, className = '' }: { title: string; icon?: LucideIcon; onPress: () => void; kind?: keyof typeof KIND; loading?: boolean; disabled?: boolean; className?: string }) {
  const [box, text, color] = KIND[kind], off = !!(disabled || loading);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy: loading }} disabled={off} onPress={onPress} className={`min-h-14 flex-row items-center justify-center gap-2 rounded-2xl px-5 ${box} ${off ? 'opacity-50' : ''} ${className}`}>
      {loading ? <ActivityIndicator color={color} /> : Icon && <Icon color={color} size={21} />}<T w="semi" className={text}>{title}</T>
    </Pressable>
  );
}
export const IconButton = ({ icon: Icon, label, onPress, color = C.ink, children, onDark }: { icon: LucideIcon; label: string; onPress: () => void; color?: string; children?: ReactNode; onDark?: boolean }) => <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} className={`size-12 items-center justify-center rounded-full ${onDark ? 'active:bg-white/20' : 'active:bg-light'}`}><Icon color={onDark ? '#fff' : color} size={23} />{children}</Pressable>;
export const Link = ({ title, onPress, label, onDark }: { title: string; onPress: () => void; label?: string; onDark?: boolean }) => <Pressable accessibilityRole="button" accessibilityLabel={label ?? title} onPress={onPress} hitSlop={6} className="min-h-11 justify-center px-1 active:opacity-60"><T w="semi" className={`text-sm ${onDark ? 'text-white' : 'text-primary'}`}>{title}</T></Pressable>;
/** Two classes for the same property do not override each other reliably, so a default is dropped when one is given. */
export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => <View style={SHADOW} className={`rounded-2xl ${/\bborder-/.test(className) ? 'border' : ''} ${/\bbg-/.test(className) ? '' : 'bg-white'} ${/\bp-\d/.test(className) ? '' : 'p-4'} ${className}`}>{children}</View>;
export const Row = ({ icon: Icon, title, text, onPress, danger }: { icon: LucideIcon; title: string; text?: string; onPress: () => void; danger?: boolean }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress} className="min-h-16 flex-row items-center gap-4 px-4 py-3 active:bg-light"><View className={`size-10 items-center justify-center rounded-full ${danger ? 'bg-red-50' : 'bg-light'}`}><Icon color={danger ? C.danger : C.primary} size={20} /></View><View className="flex-1"><T w="medium" className={danger ? 'text-danger' : ''}>{title}</T>{!!text && <T className="text-sm text-muted">{text}</T>}</View><ChevronRight color={C.muted} size={20} /></Pressable>
);

/** The customer's words for each step; packing and handing over are the store's business. */
export const STATUS_TEXT: Record<OrderStatus, string> = { PLACED: 'Waiting for the store', ACCEPTED: 'Accepted', PREPARING: 'Being packed', READY_FOR_DELIVERY: 'Packed', ASSIGNED: 'Packed', OUT_FOR_DELIVERY: 'On the way', DELIVERED: 'Delivered', CANCELLED: 'Cancelled', REJECTED: 'Not accepted', DELIVERY_FAILED: 'Not delivered' };
export const Status = ({ status }: { status: OrderStatus }) => <View className="self-start rounded-full px-3 py-1" style={{ backgroundColor: STATUS_COLORS[status].bg }}><Text className="font-semi text-xs" style={{ color: STATUS_COLORS[status].fg }}>{STATUS_TEXT[status]}</Text></View>;

export function Choice<V extends string>({ items, value, onChange }: { items: { value: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  return (
    <View className="flex-row rounded-2xl bg-slate-200/70 p-1" accessibilityRole="tablist">
      {items.map((i) => <Pressable key={i.value} accessibilityRole="tab" accessibilityState={{ selected: i.value === value }} onPress={() => onChange(i.value)} className={`min-h-11 flex-1 items-center justify-center rounded-xl px-1 ${i.value === value ? 'bg-white' : ''}`}><T w={i.value === value ? 'semi' : 'medium'} numberOfLines={1} className={`text-sm ${i.value === value ? 'text-primary' : 'text-muted'}`}>{i.label}</T></Pressable>)}
    </View>
  );
}
export const Chip = ({ label, selected, onPress, icon: Icon }: { label: string; selected?: boolean; onPress: () => void; icon?: LucideIcon }) => <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} className={`min-h-11 flex-row items-center gap-2 rounded-full border px-4 ${selected ? 'border-primary bg-primary' : 'border-line bg-white active:bg-light'}`}>{Icon && <Icon size={17} color={selected ? '#fff' : C.ink} />}<T w="medium" className={`text-sm ${selected ? 'text-white' : 'text-ink'}`}>{label}</T></Pressable>;
export const Tick = ({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) => <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => onChange(!checked)} className="min-h-12 flex-row items-center gap-3 rounded-xl py-1 active:bg-light"><View className={`size-7 items-center justify-center rounded-lg border-2 ${checked ? 'border-primary bg-primary' : 'border-slate-400 bg-white'}`}>{checked && <T w="bold" className="text-sm text-white">✓</T>}</View><View className="flex-1">{children}</View></Pressable>;

export function Empty({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text?: string; children?: ReactNode }) {
  return <View className="items-center px-6 py-14"><View className="mb-4 rounded-full bg-light p-5"><Icon color={C.primary} size={32} /></View><T w="semi" className="text-center text-lg">{title}</T>{!!text && <T className="mt-1 text-center text-muted">{text}</T>}{children && <View className="mt-5 self-stretch">{children}</View>}</View>;
}
export const Loading = () => <View accessibilityLabel="Loading" className="items-center py-16"><ActivityIndicator size="large" color={C.primary} /></View>;
export const Bone = ({ className = '' }: { className?: string }) => <View className={`animate-pulse rounded-2xl bg-slate-200 ${className}`} />;
export const Failed = ({ error, retry }: { error: unknown; retry: () => void }) => <View accessibilityRole="alert" className="items-center px-6 py-12"><T w="semi" className="text-lg">This did not load</T><T className="mb-5 mt-1 text-center text-muted">{messageOf(error)}</T><Button kind="outline" title="Try again" onPress={retry} /></View>;
export const Problem = ({ error }: { error: unknown }) => (error ? <View accessibilityRole="alert" className="rounded-xl bg-red-50 p-3"><T className="text-sm text-danger">{messageOf(error)}</T></View> : null);
export const Notice = ({ children }: { children: ReactNode }) => <View accessibilityRole="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-4"><T className="text-sm">{children}</T></View>;

export function useBack() { const router = useRouter(); return () => (router.canGoBack() ? router.back() : router.replace('/')); }
export function Header({ title, children }: { title: string; children?: ReactNode }) {
  const back = useBack(), { top } = useSafeAreaInsets();
  return <View className="z-10 flex-row items-center gap-1 rounded-b-3xl bg-dark px-2 pb-2.5" style={{ paddingTop: top + 6 }}><IconButton onDark icon={ArrowLeft} label="Go back" onPress={back} /><T w="bold" accessibilityRole="header" numberOfLines={1} className="flex-1 text-lg text-white">{title}</T>{children}</View>;
}
/** Top of the main tabs. */
export function TabHeader({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  const { top } = useSafeAreaInsets();
  return <View className="z-10 rounded-b-3xl bg-dark pb-4" style={{ paddingTop: top + 12 }}><View className="min-h-12 w-full max-w-[1100px] flex-row items-center gap-2 self-center pl-5 pr-3"><View className="flex-1"><T w="bold" accessibilityRole="header" className="text-2xl text-white">{title}</T>{!!text && <T className="text-sm text-white/80">{text}</T>}</View>{children}</View></View>;
}
/** Scrolling page that keeps the focused field above the keyboard, with an optional bar fixed at the bottom. */
export function Page({ children, footer, refreshControl }: { children: ReactNode; footer?: ReactNode; refreshControl?: React.ComponentProps<typeof ScrollView>['refreshControl'] }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1">
      <ScrollView keyboardShouldPersistTaps="handled" refreshControl={refreshControl} contentContainerClassName="gap-4 px-4 pt-4 w-full max-w-2xl self-center" contentContainerStyle={{ paddingBottom: footer ? 24 : bottom + 24 }}>{children}</ScrollView>
      {footer && <View className="border-t border-line bg-white px-4 pt-3" style={{ paddingBottom: bottom + 12 }}><View className="w-full max-w-2xl gap-2 self-center">{footer}</View></View>}
    </KeyboardAvoidingView>
  );
}
export function NeedLogin({ icon, title, next }: { icon: LucideIcon; title: string; next: string }) {
  const router = useRouter();
  return <Empty icon={icon} title={title} text="Log in with your mobile number. It takes a moment."><Button icon={LogIn} title="Log in or create account" onPress={() => router.push({ pathname: '/login', params: { next } })} /></Empty>;
}

export const inputBox = 'min-h-14 rounded-2xl border-2 bg-white px-4 font-regular text-base text-ink focus:border-primary';
export function Input({ label, error, hint, optional, password, className = '', ref, ...p }: TextInputProps & { label: string; error?: string; hint?: string; optional?: boolean; password?: boolean; ref?: Ref<TextInput> }) {
  const [shown, setShown] = useState(false);
  return (
    <View className={`gap-1.5 ${className}`}>
      <T w="medium" className="text-sm">{label}{optional && <T className="text-sm text-muted"> (optional)</T>}</T>
      <View><TextInput ref={ref} accessibilityLabel={label} placeholderTextColor="#64748B" {...p} {...(password && { secureTextEntry: !shown, autoCapitalize: 'none' as const, autoCorrect: false })} className={`${inputBox} ${error ? 'border-danger' : 'border-line'} ${password ? 'pr-14' : ''} ${p.multiline ? 'min-h-24 py-3' : ''}`} textAlignVertical={p.multiline ? 'top' : undefined} />
        {password && <Pressable accessibilityRole="button" accessibilityLabel={shown ? 'Hide password' : 'Show password'} onPress={() => setShown(!shown)} className="absolute right-1 top-1 size-12 items-center justify-center">{shown ? <EyeOff color={C.muted} size={22} /> : <Eye color={C.muted} size={22} />}</Pressable>}</View>
      {error ? <T accessibilityRole="alert" className="text-sm text-danger">{error}</T> : !!hint && <T className="text-sm text-muted">{hint}</T>}
    </View>
  );
}
export function Field<F extends FieldValues, O>({ control, name, ...p }: { control: Control<F, unknown, O>; name: FieldPath<F> } & Omit<React.ComponentProps<typeof Input>, 'value' | 'onChangeText' | 'error' | 'ref'>) {
  const { field, fieldState } = useController({ control, name });
  return <Input {...p} ref={field.ref} value={(field.value as string | undefined) ?? ''} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} />;
}

/** Bottom sheet for choices and every confirmation. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1 justify-end">
        <Pressable accessibilityLabel="Close" onPress={onClose} className="absolute inset-0 bg-black/50" />
        <View accessibilityViewIsModal className="max-h-[88%] w-full max-w-2xl self-center rounded-t-3xl bg-white" style={{ paddingBottom: bottom + 16 }}>
          <View className="flex-row items-center justify-between pl-5 pr-3 pt-4"><T w="bold" accessibilityRole="header" className="flex-1 text-xl">{title}</T><IconButton icon={X} label="Close" onPress={onClose} /></View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-4 px-5 pt-2">{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
