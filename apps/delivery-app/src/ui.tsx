import { X, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View, type TextProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { OrderStatus } from '@apna-mart/shared-types';
import { STATUS_COLORS, istTimeOfDay } from '@apna-mart/shared-utils';
import { messageOf } from './api';
import { useText } from './text';

export const C = { primary: '#15803D', dark: '#14532D', ink: '#17251B', muted: '#526157', danger: '#DC2626', accent: '#FFB703' };
type W = 'regular' | 'medium' | 'semi' | 'bold';
const FONT = { regular: 'font-regular', medium: 'font-medium', semi: 'font-semi', bold: 'font-bold' };
/** Android needs one font family per weight, so weight is a prop and not a style. */
export const T = ({ w = 'regular', className = '', ...p }: TextProps & { w?: W }) => <Text {...p} className={`${FONT[w]} ${/\btext-(xs|sm|base|lg|xl|\dxl)\b/.test(className) ? '' : 'text-base'} ${/\btext-(white|muted|primary|danger|dark|ink|green|amber)/.test(className) ? '' : 'text-ink'} ${className}`} />;

const KIND = { primary: ['bg-primary active:bg-dark', 'text-white', '#fff'], outline: ['border-2 border-line bg-white active:bg-light', 'text-ink', C.ink], danger: ['bg-danger active:opacity-80', 'text-white', '#fff'], quiet: ['active:bg-light', 'text-danger', C.danger] } as const;
export function Button({ title, icon: Icon, onPress, kind = 'primary', loading, disabled, className = '' }: { title: string; icon?: LucideIcon; onPress: () => void; kind?: keyof typeof KIND; loading?: boolean; disabled?: boolean; className?: string }) {
  const [box, text, color] = KIND[kind], off = !!(disabled || loading);
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: off, busy: loading }} disabled={off} onPress={onPress} className={`min-h-14 flex-row items-center justify-center gap-2 rounded-2xl px-5 ${box} ${off ? 'opacity-50' : ''} ${className}`}>
      {loading ? <ActivityIndicator color={color} /> : Icon && <Icon color={color} size={21} />}<T w="semi" className={text}>{title}</T>
    </Pressable>
  );
}
/** Two classes for the same property do not override each other reliably, so a default is dropped when one is given. */
export const Card = ({ children, className = '' }: { children: ReactNode; className?: string }) => <View className={`rounded-2xl border ${/\bborder-/.test(className) ? '' : 'border-line'} ${/\bbg-/.test(className) ? '' : 'bg-white'} ${/\bp-\d/.test(className) ? '' : 'p-4'} ${className}`}>{children}</View>;
export function Status({ status }: { status: OrderStatus }) {
  const t = useText(), c = STATUS_COLORS[status];
  return <View className="self-start rounded-full px-3 py-1" style={{ backgroundColor: c.bg }}><Text className="font-semi text-xs" style={{ color: c.fg }}>{t.status(status)}</Text></View>;
}
export function Choice<V extends string>({ items, value, onChange }: { items: { value: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  return (
    <View className="flex-row rounded-2xl bg-slate-200/70 p-1" accessibilityRole="tablist">
      {items.map((i) => <Pressable key={i.value} accessibilityRole="tab" accessibilityState={{ selected: i.value === value }} onPress={() => onChange(i.value)} className={`min-h-11 flex-1 items-center justify-center rounded-xl px-1 ${i.value === value ? 'bg-white' : ''}`}><T w={i.value === value ? 'semi' : 'medium'} numberOfLines={1} className={`text-sm ${i.value === value ? 'text-primary' : 'text-muted'}`}>{i.label}</T></Pressable>)}
    </View>
  );
}
export function Empty({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text?: string }) {
  return <View className="items-center px-6 py-14"><View className="mb-4 rounded-full bg-light p-5"><Icon color={C.primary} size={32} /></View><T w="semi" className="text-center text-lg">{title}</T>{text && <T className="mt-1 text-center text-muted">{text}</T>}</View>;
}
export function Loading() { return <View className="items-center py-16"><ActivityIndicator size="large" color={C.primary} /></View>; }
export function Failed({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useText();
  return <View accessibilityRole="alert" className="items-center px-6 py-12"><T w="semi" className="text-lg">{t('loadFail')}</T><T className="mb-5 mt-1 text-center text-muted">{messageOf(error)}</T><Button kind="outline" title={t('retry')} onPress={retry} /></View>;
}
export const Problem = ({ error }: { error: unknown }) => (error ? <View accessibilityRole="alert" className="rounded-xl bg-red-50 p-3"><T className="text-sm text-danger">{messageOf(error)}</T></View> : null);

/** Bottom sheet for every confirmation. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const { t } = useText(), { bottom } = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} className="flex-1 justify-end">
        <Pressable accessibilityLabel={t('back')} onPress={onClose} className="absolute inset-0 bg-black/50" />
        <View accessibilityViewIsModal className="max-h-[88%] rounded-t-3xl bg-white" style={{ paddingBottom: bottom + 16 }}>
          <View className="flex-row items-center justify-between pl-5 pr-3 pt-4"><T w="bold" accessibilityRole="header" className="flex-1 text-xl">{title}</T><Pressable accessibilityRole="button" accessibilityLabel={t('back')} onPress={onClose} className="size-12 items-center justify-center rounded-full active:bg-light"><X color={C.ink} size={22} /></Pressable></View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-4 px-5 pt-2">{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
export function clock(iso: string) { const [h, m] = istTimeOfDay(new Date(iso)).split(':').map(Number) as [number, number]; return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; }
