import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Banknote, Check, ClipboardList, MapPin, MessageSquare, Phone, X } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, RefreshControl, View } from 'react-native';
import type { OrderDto, OrderStatus, TimelineEntryDto } from '@apna-mart/shared-types';
import { CANCEL_REQUEST_STATUSES, formatDateTime, formatPaise, formatUnit } from '@apna-mart/shared-utils';
import { api } from '@/api';
import { isActive, open, useOrder, useStore, useTimeline } from '@/data';
import { Bill, Reorder, addressLines } from '@/order';
import { Photo } from '@/product';
import { useSession } from '@/session';
import { Button, C, Card, Failed, Header, Input, Loading, NeedLogin, Notice, Page, Problem, Sheet, Status, T, Title } from '@/ui';

const STEPS: [OrderStatus, string][] = [['PLACED', 'Order placed'], ['ACCEPTED', 'Accepted by the store'], ['PREPARING', 'Being packed'], ['READY_FOR_DELIVERY', 'Packed'], ['OUT_FOR_DELIVERY', 'On the way'], ['DELIVERED', 'Delivered']];
const ENDED: Partial<Record<OrderStatus, string>> = { CANCELLED: 'Order cancelled', REJECTED: 'Not accepted by the store', DELIVERY_FAILED: 'Could not be delivered' };
function Progress({ order: o, entries }: { order: OrderDto; entries: TimelineEntryDto[] }) {
  const at = (s: OrderStatus) => entries.findLast((e) => e.newStatus === s)?.createdAt ?? (s === 'PLACED' ? o.createdAt : undefined);
  const now = STEPS.findIndex(([s]) => s === (o.status === 'ASSIGNED' ? 'READY_FOR_DELIVERY' : o.status)), ended = ENDED[o.status];
  // An order that stopped shows what really happened; a running one also shows what comes next.
  const list = ended ? [...STEPS.filter(([s]) => at(s)).map(([s, label]) => ({ label, time: at(s), done: true, bad: false })), { label: ended, time: at(o.status), done: true, bad: true }] : STEPS.map(([s, label], i) => ({ label, time: i <= now ? at(s) : undefined, done: i <= now, bad: false }));
  return (
    <View>{list.map((s, i) => (
      <View key={s.label} accessible accessibilityLabel={`${s.label}${s.time ? `, ${formatDateTime(s.time)}` : s.done ? '' : ', not yet'}`} className="flex-row gap-3">
        <View className="items-center"><View className={`size-7 items-center justify-center rounded-full ${s.bad ? 'bg-danger' : s.done ? 'bg-primary' : 'border-2 border-slate-300 bg-white'}`}>{s.bad ? <X color="#fff" size={16} /> : s.done && <Check color="#fff" size={16} />}</View>{i < list.length - 1 && <View className={`w-0.5 flex-1 ${list[i + 1]!.done ? 'bg-primary' : 'bg-slate-300'}`} />}</View>
        <View className={i < list.length - 1 ? 'min-h-14 flex-1' : 'flex-1'}><T w={s.done ? 'semi' : 'regular'} className={s.bad ? 'text-danger' : s.done ? 'text-ink' : 'text-muted'}>{s.label}</T>{s.time && <T className="text-xs text-muted">{formatDateTime(s.time)}</T>}</View>
      </View>))}
    </View>
  );
}

function Cancel({ order: o }: { order: OrderDto }) {
  const client = useQueryClient(), [show, setShow] = useState(false), [reason, setReason] = useState(''), direct = o.status === 'PLACED', why = reason.trim();
  const go = useMutation({ mutationFn: () => api.post<OrderDto>(`/orders/${o.id}/${direct ? 'cancel' : 'cancel-request'}`, why ? { reason: why } : {}), onSuccess: () => setShow(false), onSettled: () => client.invalidateQueries({ queryKey: ['mine'] }) });
  if (o.cancellationRequest?.status === 'PENDING') return <Notice>You asked to cancel this order. The store will answer soon.</Notice>;
  if (!direct && !CANCEL_REQUEST_STATUSES.includes(o.status)) return null;
  return (
    <><Button kind="quiet" title={direct ? 'Cancel order' : 'Ask to cancel'} onPress={() => { go.reset(); setReason(''); setShow(true); }} />
      <Sheet open={show} onClose={() => setShow(false)} title={direct ? 'Cancel this order?' : 'Ask the store to cancel?'}>
        <T className="text-muted">{direct ? 'The store has not started on it, so it is cancelled at once.' : 'The store has already started on this order, so they decide whether it can still be cancelled.'}</T>
        <Input label="Reason" optional={direct} maxLength={300} value={reason} onChangeText={setReason} placeholder="For example: ordered by mistake" /><Problem error={go.error} />
        <Button kind="danger" title={direct ? 'Yes, cancel it' : 'Send request'} disabled={direct ? why.length > 0 && why.length < 3 : why.length < 3} loading={go.isPending} onPress={() => go.mutate()} /><Button kind="outline" title="Keep my order" onPress={() => setShow(false)} />
      </Sheet></>
  );
}

export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), { signedIn } = useSession(), q = useOrder(id), o = q.data, entries = useTimeline(o).data ?? [], phone = useStore().data?.contactNumber, [pulling, setPulling] = useState(false);
  const reason = o?.cancellationReason && o.status === 'CANCELLED' ? o.cancellationReason : o?.status === 'REJECTED' ? o.rejectionReason : o?.status === 'DELIVERY_FAILED' ? o.failureReason : undefined, closed = o?.status === 'CANCELLED' || o?.status === 'REJECTED';
  return (
    <View className="flex-1"><Header title={o?.orderNumber ?? 'Order'}>{o && <View className="pr-2"><Status status={o.status} /></View>}</Header>
      {!signedIn ? <NeedLogin icon={ClipboardList} title="Log in to see this order" next={`/order/${id}`} /> : !o ? (q.isError ? <Failed error={q.error} retry={() => void q.refetch()} /> : <Loading />) : (
        <Page refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => { setPulling(true); void q.refetch().finally(() => setPulling(false)); }} tintColor={C.primary} colors={[C.primary]} />}>
          {o.cancellationRequest?.status === 'DECLINED' && isActive(o) && <Notice>The store could not cancel this order.{o.cancellationRequest.note ? ` ${o.cancellationRequest.note}` : ''}</Notice>}
          <Card className="gap-4"><Progress order={o} entries={entries} />{!!reason && <View className="rounded-xl bg-red-50 p-3"><T className="text-sm text-danger">Reason: {reason}</T></View>}{o.status === 'DELIVERY_FAILED' && <T className="text-sm text-muted">The store will contact you about trying again.</T>}</Card>
          <Card className="gap-3"><Title>Items</Title>{o.items.map((i) => <View key={i.productId} className="flex-row items-center gap-3"><Photo uri={i.imageUrl} className="size-12 rounded-xl" /><View className="flex-1"><T w="medium" className="text-sm">{i.productName}</T><T className="text-xs text-muted">{i.quantity} × {formatUnit(i.unitValue, i.unit)} · {formatPaise(i.unitPriceInPaise)}</T></View><T w="semi">{formatPaise(i.totalPriceInPaise)}</T></View>)}
            <View className="border-t border-line pt-3"><Bill subtotal={o.subtotalInPaise} delivery={o.deliveryChargeInPaise} discount={o.discountInPaise} coupon={o.couponCode} total={o.totalAmountInPaise} label={isActive(o) ? 'To pay' : 'Total'} /></View>
            <View className="flex-row items-center gap-3 rounded-xl bg-canvas p-3"><Banknote color={C.primary} size={21} /><T className="flex-1 text-sm">{o.paymentStatus === 'COLLECTED' ? 'Paid in cash' : closed ? 'Nothing to pay' : 'Cash on delivery. Not paid yet.'}</T></View></Card>
          <Card className="flex-row gap-3"><MapPin color={C.primary} size={21} /><View className="flex-1"><T className="text-sm text-muted">Deliver to</T><T w="semi">{o.deliveryAddress.fullName}, {o.deliveryAddress.phone}</T><T className="text-sm text-muted">{addressLines(o.deliveryAddress)}</T></View></Card>
          {!!o.customerInstructions && <Card className="flex-row gap-3"><MessageSquare color={C.primary} size={21} /><View className="flex-1"><T className="text-sm text-muted">Your message</T><T>{o.customerInstructions}</T></View></Card>}
          <T className="text-center text-xs text-muted">Ordered {formatDateTime(o.createdAt)}</T>
          {!isActive(o) && <Reorder order={o} kind="primary" />}{!!phone && <Button kind="outline" icon={Phone} title="Call the store" onPress={() => open(`tel:+91${phone}`, () => Alert.alert('Call the store', phone))} />}
          <Cancel order={o} />
        </Page>)}
    </View>
  );
}
