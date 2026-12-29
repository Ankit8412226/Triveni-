import { useMutation } from '@tanstack/react-query';
import { ChevronRight, CircleCheck, TicketPercent, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import type { CouponDto } from '@apna-mart/shared-types';
import { couponDiscount, couponOffer, couponProblem, formatDateTime, formatPaise } from '@apna-mart/shared-utils';
import { api } from './api';
import { useCart } from './cart';
import { useCoupons } from './data';
import { Button, C, Card, IconButton, Link, Problem, SHADOW, Sheet, T, Title, inputBox } from './ui';

export const chooseCoupon = (coupon?: CouponDto) => useCart.setState({ coupon });
const terms = (c: CouponDto) => [c.minimumOrderInPaise ? `Orders of ${formatPaise(c.minimumOrderInPaise)} or more` : 'Any order', c.firstOrderOnly && 'First order only', c.endDate && `Until ${formatDateTime(c.endDate)}`].filter(Boolean).join(' · ');

/** One coupon, drawn as a ticket. `note` explains why it does not count yet. */
export function Ticket({ coupon: c, onUse, chosen, note, highlight }: { coupon: CouponDto; onUse: () => void; chosen?: boolean; note?: string | null; highlight?: boolean }) {
  return (
    <View className={`flex-row overflow-hidden rounded-2xl bg-white ${highlight ? 'border-2 border-accent' : ''}`} style={SHADOW}>
      <View className="w-14 items-center justify-center bg-accent"><TicketPercent color={C.ink} size={26} /></View>
      <View className="absolute -top-2 left-12 size-4 rounded-full bg-canvas" /><View className="absolute -bottom-2 left-12 size-4 rounded-full bg-canvas" />
      <View className="flex-1 gap-1 p-4 pl-5">
        <T w="bold" className="text-lg leading-6 text-dark">{couponOffer(c)}</T><T w="medium" className="text-sm">{c.title}</T>{!!c.description && <T className="text-sm text-muted">{c.description}</T>}<T className="text-xs text-muted">{terms(c)}</T>
        <View className="mt-2 flex-row items-center justify-between gap-2"><View className="rounded-lg border border-dashed border-primary bg-light px-3 py-1"><T w="semi" className="text-sm text-dark">{c.code}</T></View>
          {chosen ? <View className="min-h-11 flex-row items-center gap-1.5"><CircleCheck color={C.primary} size={20} /><T w="semi" className="text-sm text-primary">Chosen</T></View> : <Pressable accessibilityRole="button" accessibilityLabel={`Use ${c.code}`} onPress={onUse} className="min-h-11 justify-center rounded-xl bg-primary px-5 active:bg-dark"><T w="semi" className="text-sm text-white">Use</T></Pressable>}</View>
        {!!note && <T w="medium" className="text-xs text-amber-800">{note}</T>}
      </View>
    </View>
  );
}

/** For customers who were given a code, on paper or in a message. */
export function CodeBox({ onDone }: { onDone: (c: CouponDto) => void }) {
  const [code, setCode] = useState(''), typed = code.trim();
  const check = useMutation({ mutationFn: () => api.post<CouponDto>('/coupons/check', { code: typed }), onSuccess: (c) => { setCode(''); chooseCoupon(c); onDone(c); } });
  return (
    <View className="gap-2">
      <View className="flex-row gap-2"><TextInput accessibilityLabel="Coupon code" placeholder="Enter a coupon code" placeholderTextColor="#64748B" autoCapitalize="characters" autoCorrect={false} maxLength={20} value={code} onChangeText={(v) => { check.reset(); setCode(v.toUpperCase()); }} returnKeyType="done" onSubmitEditing={() => { if (typed) check.mutate(); }} className={`${inputBox} min-w-0 flex-1 border-line`} /><Button title="Apply" disabled={!typed} loading={check.isPending} onPress={() => check.mutate()} /></View>
      <Problem error={check.error} />
    </View>
  );
}

/** The coupon line in the cart and at checkout. `refused` is the server's reason, which wins over the estimate made here. */
export function CouponPicker({ subtotal, delivery, refused }: { subtotal: number; delivery: number; refused?: string }) {
  const [open, setOpen] = useState(false), coupon = useCart((s) => s.coupon), list = useCoupons().data ?? [], problem = coupon && (refused ?? couponProblem(coupon, subtotal, delivery)), close = () => setOpen(false);
  const best = list.map((c) => ({ c, off: couponProblem(c, subtotal, delivery) ? 0 : couponDiscount(c, subtotal, delivery) })).sort((a, b) => b.off - a.off);
  return (
    <>
      {coupon ? (
        <Card className={problem ? 'border-amber-300 bg-amber-50' : 'border-primary bg-light'}><View className="flex-row items-center gap-3"><TicketPercent color={problem ? '#92400E' : C.primary} size={24} />
          <View className="flex-1"><T w="semi">{problem ? coupon.code : `${coupon.code} applied`}</T><T className={`text-sm ${problem ? 'text-amber-800' : 'text-dark'}`}>{problem ?? `You save ${formatPaise(couponDiscount(coupon, subtotal, delivery))}`}</T></View>
          <Link title="Change" label="Change coupon" onPress={() => setOpen(true)} /><IconButton icon={X} label="Remove coupon" color={C.muted} onPress={() => chooseCoupon()} /></View></Card>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Apply a coupon" onPress={() => setOpen(true)} className="min-h-16 flex-row items-center gap-3 rounded-2xl border border-dashed border-primary bg-white px-4 active:bg-light"><View className="size-10 items-center justify-center rounded-full bg-accent"><TicketPercent color={C.ink} size={20} /></View><View className="flex-1"><T w="semi">Apply a coupon</T><T className="text-sm text-muted">{best[0]?.off ? `Save ${formatPaise(best[0].off)} with ${best[0].c.code}` : list.length ? `${list.length} ${list.length === 1 ? 'offer' : 'offers'} for you` : 'Have a code? Enter it here'}</T></View><ChevronRight color={C.primary} size={20} /></Pressable>
      )}
      <Sheet open={open} onClose={close} title="Coupons"><CodeBox onDone={close} />
        {best.map(({ c }) => <Ticket key={c.id} coupon={c} chosen={c.id === coupon?.id} note={couponProblem(c, subtotal, delivery)} onUse={() => { chooseCoupon(c); close(); }} />)}{!list.length && <T className="py-4 text-center text-sm text-muted">There are no open offers right now.</T>}
      </Sheet>
    </>
  );
}

/** Offers on the home page, in a row that scrolls sideways. */
export function OfferStrip({ onOpen }: { onOpen: (c?: CouponDto) => void }) {
  const list = useCoupons().data;
  if (!list?.length) return null;
  return (
    <View className="mt-6">
      <View className="flex-row items-center justify-between px-4"><Title>Offers for you</Title><Link title="See all" label="See all offers" onPress={() => onOpen()} /></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-3 px-4 pb-2 pt-1">
        {list.map((c, i) => <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`Offer ${c.code}, ${couponOffer(c)}`} onPress={() => onOpen(c)} className={`w-64 flex-row items-center gap-3 overflow-hidden rounded-2xl p-4 active:opacity-80 ${i % 2 ? 'bg-dark' : 'bg-accent'}`}><View className={`absolute -right-6 -top-8 size-24 rounded-full ${i % 2 ? 'bg-white/10' : 'bg-white/30'}`} />
          <View className="flex-1 gap-0.5"><T w="bold" className={`text-lg leading-6 ${i % 2 ? 'text-white' : 'text-ink'}`}>{couponOffer(c)}</T><T numberOfLines={1} className={`text-xs ${i % 2 ? 'text-white/80' : 'text-ink'}`}>{c.minimumOrderInPaise ? `On ${formatPaise(c.minimumOrderInPaise)} or more` : c.title}</T><View className="mt-1.5 self-start rounded-md border border-dashed border-ink bg-white px-2 py-0.5"><T w="semi" className="text-xs">{c.code}</T></View></View><TicketPercent color={i % 2 ? C.accent : C.ink} size={34} /></Pressable>)}
      </ScrollView>
    </View>
  );
}
