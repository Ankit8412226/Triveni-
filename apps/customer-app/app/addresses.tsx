import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CircleCheck, MapPin, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { AddressDto } from '@apna-mart/shared-types';
import { api } from '@/api';
import { useCart } from '@/cart';
import { useAddress, useAddresses } from '@/data';
import { addressLines } from '@/order';
import { useSession } from '@/session';
import { Button, C, Card, Empty, Failed, Header, Link, Loading, NeedLogin, Page, Problem, Sheet, T, useBack } from '@/ui';

export default function Addresses() {
  const { pick } = useLocalSearchParams<{ pick?: string }>(), router = useRouter(), back = useBack(), client = useQueryClient(), { signedIn } = useSession(), q = useAddresses(), chosen = useAddress(), [drop, setDrop] = useState<AddressDto | null>(null);
  const saved = () => client.invalidateQueries({ queryKey: ['mine', 'addresses'] });
  const main = useMutation({ mutationFn: (id: string) => api.patch(`/addresses/${id}/default`), onSuccess: saved }), remove = useMutation({ mutationFn: (id: string) => api.delete(`/addresses/${id}`), onSuccess: async () => { await saved(); setDrop(null); } });
  const add = () => router.push(pick ? '/address?pick=1' : '/address');
  return (
    <View className="flex-1"><Header title={pick ? 'Deliver to' : 'Saved addresses'} />
      {!signedIn ? <NeedLogin icon={MapPin} title="Log in to save an address" next="/addresses" /> : !q.data ? (q.isError ? <Failed error={q.error} retry={() => void q.refetch()} /> : <Loading />) : (
        <Page footer={<Button icon={Plus} title="Add a new address" onPress={add} />}>
          <Problem error={main.error} />{!q.data.length && <Empty icon={MapPin} title="No saved addresses" text="Add where we should bring your order." />}
          {q.data.map((a) => { const on = pick && a.id === chosen?.id, name = a.label.charAt(0) + a.label.slice(1).toLowerCase(); return (
            <Card key={a.id} className={`gap-2 ${on ? 'border-primary bg-light' : ''}`}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${pick ? 'Deliver to' : 'Edit'} ${name}, ${a.fullName}, ${a.houseNumber}`} onPress={() => { if (!pick) return router.push(`/address?id=${a.id}`); useCart.setState({ addressId: a.id }); back(); }} className="flex-row gap-3 active:opacity-60">
                <MapPin color={C.primary} size={22} /><View className="flex-1"><View className="flex-row items-center gap-2"><T w="semi">{name}</T>{a.isDefault && <View className="rounded-full bg-light px-2.5 py-0.5"><T w="medium" className="text-xs text-dark">Default</T></View>}</View><T>{a.fullName}, {a.phone}</T><T className="text-sm text-muted">{addressLines(a)}</T></View>{on && <CircleCheck color={C.primary} size={24} />}
              </Pressable>
              <View className="flex-row gap-5 pl-8"><Link title="Edit" label={`Edit ${name} address`} onPress={() => router.push(`/address?id=${a.id}`)} />{!a.isDefault && <Link title="Make default" onPress={() => main.mutate(a.id)} />}<Link title="Delete" label={`Delete ${name} address`} onPress={() => { remove.reset(); setDrop(a); }} /></View>
            </Card>); })}
        </Page>)}
      <Sheet open={!!drop} onClose={() => setDrop(null)} title="Delete this address?"><T className="text-muted">{drop && addressLines(drop)}</T><T className="text-sm text-muted">Orders you already placed are not affected.</T><Problem error={remove.error} /><Button kind="danger" title="Delete address" loading={remove.isPending} onPress={() => drop && remove.mutate(drop.id)} /><Button kind="outline" title="Keep it" onPress={() => setDrop(null)} /></Sheet>
    </View>
  );
}
