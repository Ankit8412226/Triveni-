import { useRouter } from 'expo-router';
import { ChevronRight, MapPin, Phone } from 'lucide-react-native';
import { Alert, Pressable, View } from 'react-native';
import type { OrderDto } from '@apna-mart/shared-types';
import { formatDateTime, formatPaise, istDateKey } from '@apna-mart/shared-utils';
import { call } from './data';
import { useText } from './text';
import { Button, C, Card, Status, T, clock } from './ui';

const when = (iso: string) => (istDateKey(new Date(iso)) === istDateKey() ? clock(iso) : formatDateTime(iso));
export function useCall() { const { t } = useText(); return (phone: string) => call(phone, () => Alert.alert(t('call'), `${t('noDial')} ${phone}`)); }

export function OrderCard({ order: o }: { order: OrderDto }) {
  const { t } = useText(), router = useRouter(), dial = useCall(), a = o.deliveryAddress;
  const open = o.status === 'ASSIGNED' || o.status === 'OUT_FOR_DELIVERY', time = o.deliveredAt ?? o.failedAt ?? o.assignedAt;
  return (
    <Card className="p-0">
      <Pressable accessibilityRole="button" accessibilityLabel={`${t('open')} ${o.orderNumber}`} onPress={() => router.push(`/order/${o.id}`)} className="gap-3 rounded-2xl p-4 active:bg-light">
        <View className="flex-row items-center justify-between"><Status status={o.status} /><T className="text-sm text-muted">{open && time ? `${t('givenAt')} ` : ''}{time && when(time)}</T></View>
        <View className="flex-row items-start gap-3"><View className="flex-1"><T w="semi" className="text-lg">{a.fullName}</T><T className="text-sm text-muted">{o.orderNumber}</T></View><ChevronRight color={C.muted} size={22} /></View>
        <View className="flex-row gap-2"><View className="pt-0.5"><MapPin color={C.primary} size={18} /></View><View className="flex-1"><T>{[a.houseNumber, a.street, a.locality, a.village].filter(Boolean).join(', ')}</T>{a.landmark && <T className="text-muted">{t('near')}: {a.landmark}</T>}</View></View>
        {o.failureReason && <T w="medium" className="text-danger">{o.failureReason}</T>}
      </Pressable>
      <View className="flex-row items-center gap-3 border-t border-line p-4">
        <View className="flex-1"><T className="text-xs text-muted">{o.paymentStatus === 'COLLECTED' ? t('collected') : open ? t('collect') : t('noCash')}</T><T w="bold" className="text-xl">{formatPaise(o.totalAmountInPaise)}</T></View>
        {open && <Button kind="outline" icon={Phone} title={t('call')} onPress={() => dial(a.phone)} />}
      </View>
    </Card>
  );
}
