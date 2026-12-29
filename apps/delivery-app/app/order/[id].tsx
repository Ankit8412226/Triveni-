import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { ArrowLeft, Banknote, Bike, Check, CircleCheck, MapPin, MessageSquare, Phone, Store } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { OrderDto } from '@apna-mart/shared-types';
import { formatDateTime, formatPaise, formatUnit } from '@apna-mart/shared-utils';
import { api, picture } from '@/api';
import { useDeliveryAction, useOrder } from '@/data';
import { useCall } from '@/order-card';
import { useText } from '@/text';
import { Button, C, Card, Failed, Loading, Problem, Sheet, Status, T } from '@/ui';

const REASONS = ['r1', 'r2', 'r3', 'r4', 'r5'] as const;
const IN_ENGLISH = { r1: 'Customer did not answer', r2: 'Nobody at home', r3: 'Address not found', r4: 'Customer refused the order', r5: 'Customer did not have cash' };

function Actions({ order: o }: { order: OrderDto }) {
  const { t } = useText(), { bottom } = useSafeAreaInsets(), path = `/delivery/orders/${o.id}`;
  const [sheet, setSheet] = useState<'pickup' | 'deliver' | 'fail' | null>(null), [cash, setCash] = useState(false), [reason, setReason] = useState<(typeof REASONS)[number] | 'other' | null>(null), [text, setText] = useState('');
  const close = () => setSheet(null);
  const pickup = useDeliveryAction(() => api.patch(`${path}/pickup`), close), deliver = useDeliveryAction(() => api.patch(`${path}/delivered`, { codCollected: true, collectedAmountInPaise: o.totalAmountInPaise }), close), fail = useDeliveryAction((r: string) => api.patch(`${path}/failed`, { reason: r }), close);
  const show = (s: typeof sheet) => { setCash(false); setReason(null); setText(''); pickup.reset(); deliver.reset(); fail.reset(); setSheet(s); };
  // The store reads reasons in English whatever language the app is in.
  const why = reason === 'other' ? text.trim() : reason ? IN_ENGLISH[reason] : '';
  if (o.status !== 'ASSIGNED' && o.status !== 'OUT_FOR_DELIVERY') return null;
  return (
    <View className="gap-2 border-t border-line bg-white px-5 pt-3" style={{ paddingBottom: bottom + 12 }}>
      {o.status === 'ASSIGNED' ? <Button icon={Bike} title={t('pickup')} onPress={() => show('pickup')} /> : <><Button icon={CircleCheck} title={t('deliver')} onPress={() => show('deliver')} /><Button kind="quiet" title={t('cannot')} onPress={() => show('fail')} /></>}
      <Sheet open={sheet === 'pickup'} onClose={close} title={t('pickupAsk')}><T className="text-muted">{t('pickupText')}</T><Problem error={pickup.error} /><Button icon={Bike} title={t('yesPickup')} loading={pickup.isPending} onPress={() => pickup.mutate(undefined)} /></Sheet>
      <Sheet open={sheet === 'deliver'} onClose={close} title={t('deliverAsk')}>
        <View className="items-center rounded-2xl bg-light py-6"><T w="bold" className="text-5xl leading-[60px] text-dark">{formatPaise(o.totalAmountInPaise)}</T><T className="text-dark">{o.deliveryAddress.fullName}</T></View>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: cash }} onPress={() => setCash(!cash)} className="min-h-14 flex-row items-center gap-3 rounded-2xl border-2 border-line p-3 active:bg-light"><View className={`size-8 items-center justify-center rounded-lg border-2 ${cash ? 'border-primary bg-primary' : 'border-slate-400'}`}>{cash && <Check color="#fff" size={20} />}</View><T w="medium" className="flex-1">{t('tookCash')}</T></Pressable>
        <Problem error={deliver.error} /><Button icon={CircleCheck} title={t('confirmDeliver')} disabled={!cash} loading={deliver.isPending} onPress={() => deliver.mutate(undefined)} />
      </Sheet>
      <Sheet open={sheet === 'fail'} onClose={close} title={t('why')}>
        <View className="gap-2" accessibilityRole="radiogroup">{([...REASONS, 'other'] as const).map((r) => <Pressable key={r} accessibilityRole="radio" accessibilityState={{ checked: reason === r }} onPress={() => setReason(r)} className={`min-h-14 justify-center rounded-2xl border-2 px-4 ${reason === r ? 'border-primary bg-light' : 'border-line'}`}><T w={reason === r ? 'semi' : 'regular'}>{t(r)}</T></Pressable>)}</View>
        {reason === 'other' && <TextInput accessibilityLabel={t('writeWhy')} placeholder={t('writeWhy')} placeholderTextColor={C.muted} maxLength={200} multiline value={text} onChangeText={setText} className="min-h-24 rounded-2xl border-2 border-line p-4 font-regular text-base text-ink focus:border-primary" textAlignVertical="top" />}
        <Problem error={fail.error} /><Button kind="danger" title={t('send')} disabled={why.length < 3} loading={fail.isPending} onPress={() => fail.mutate(why)} />
      </Sheet>
    </View>
  );
}

const Note = ({ icon: Icon, title, text }: { icon: typeof Store; title: string; text: string }) => <View className="flex-row gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4"><Icon color="#92400E" size={22} /><View className="flex-1"><T w="semi">{title}</T><T>{text}</T></View></View>;

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), { t, status } = useText(), router = useRouter(), { top } = useSafeAreaInsets(), q = useOrder(id), dial = useCall(), o = q.data;
  const a = o?.deliveryAddress, paid = o?.paymentStatus === 'COLLECTED', open = o?.status === 'ASSIGNED' || o?.status === 'OUT_FOR_DELIVERY';
  const steps = o ? ([['ASSIGNED', o.assignedAt], ['OUT_FOR_DELIVERY', o.pickedUpAt], ['DELIVERED', o.deliveredAt], ['DELIVERY_FAILED', o.failedAt]] as const).filter(([, at]) => at) : [];
  return (
    <View className="flex-1" style={{ paddingTop: top + 4 }}>
      <View className="flex-row items-center gap-1 px-2 pb-2"><Pressable accessibilityRole="button" accessibilityLabel={t('back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} className="size-12 items-center justify-center rounded-full active:bg-light"><ArrowLeft color={C.ink} /></Pressable><T w="bold" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit className="flex-1 text-lg">{o?.orderNumber}</T>{o && <View className="pr-3"><Status status={o.status} /></View>}</View>
      {!o || !a ? (q.isError ? <Failed error={q.error} retry={() => void q.refetch()} /> : <Loading />) : <>
        <ScrollView contentContainerClassName="gap-4 px-5 pb-8 pt-1">
          <View className={`flex-row items-center gap-4 rounded-2xl p-5 ${open ? 'bg-accent' : paid ? 'bg-light' : 'bg-slate-200'}`}><Banknote color={C.ink} size={32} /><View className="flex-1"><T w="medium">{paid ? t('collected') : open ? t('collect') : t('noCash')}</T><T w="bold" className="text-3xl leading-10">{formatPaise(o.totalAmountInPaise)}</T></View></View>
          {o.failureReason && <T w="semi" className="text-danger">{o.failureReason}</T>}{o.status === 'CANCELLED' && o.cancellationReason && <T w="semi" className="text-danger">{o.cancellationReason}</T>}
          <Card className="gap-3"><View className="flex-row gap-3"><MapPin color={C.primary} size={22} /><View className="flex-1"><T className="text-sm text-muted">{t('address')}</T><T w="semi" className="text-lg">{a.fullName}</T><T selectable>{[a.houseNumber, a.street, a.locality, a.village].filter(Boolean).join(', ')}</T>{a.landmark && <T w="medium">{t('near')}: {a.landmark}</T>}<T className="text-muted">{a.city}, {a.state} {a.pincode}</T></View></View><Button kind={open ? 'primary' : 'outline'} icon={Phone} title={`${t('call')} ${a.phone}`} onPress={() => dial(a.phone)} /></Card>
          {o.deliveryNote && <Note icon={Store} title={t('storeSays')} text={o.deliveryNote} />}{(o.customerInstructions || a.instructions) && <Note icon={MessageSquare} title={t('customerSays')} text={[o.customerInstructions, a.instructions].filter(Boolean).join('\n')} />}
          <Card><T w="semi" className="mb-1 text-lg">{t('items')} ({o.itemCount})</T>{o.items.map((i) => <View key={i.productId} className="flex-row items-center gap-3 border-b border-line py-3"><Image source={picture(i.imageUrl)} style={{ width: 52, height: 52, borderRadius: 12, backgroundColor: '#F1F5F9' }} contentFit="cover" /><View className="flex-1"><T w="medium">{i.productName}</T><T className="text-sm text-muted">{formatUnit(i.unitValue, i.unit)}</T></View><View className="rounded-xl bg-light px-3 py-1"><T w="bold" className="text-lg text-dark">x {i.quantity}</T></View></View>)}
            <View className="gap-1 pt-3">{([[t('subtotal'), formatPaise(o.subtotalInPaise)], [t('delivery'), o.deliveryChargeInPaise ? formatPaise(o.deliveryChargeInPaise) : t('free')], ...(o.discountInPaise ? [[t('discount'), `- ${formatPaise(o.discountInPaise)}`] as const] : [])] as const).map(([k, v]) => <View key={k} className="flex-row justify-between"><T className="text-muted">{k}</T><T>{v}</T></View>)}<View className="flex-row justify-between"><T w="bold" className="text-lg">{t('total')}</T><T w="bold" className="text-lg">{formatPaise(o.totalAmountInPaise)}</T></View></View></Card>
          {steps.length > 0 && <Card className="gap-2"><T w="semi" className="text-lg">{t('progress')}</T>{steps.map(([s, at]) => <View key={s} className="flex-row justify-between gap-3"><T w="medium" className="flex-1">{status(s)}</T><T className="text-sm text-muted">{formatDateTime(at!)}</T></View>)}</Card>}
        </ScrollView>
        <Actions order={o} />
      </>}
    </View>
  );
}
