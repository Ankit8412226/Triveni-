import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import { useForm } from 'react-hook-form';
import { View } from 'react-native';
import type { AddressDto } from '@apna-mart/shared-types';
import { addressBody } from '@apna-mart/validation';
import { api } from '@/api';
import { useCart } from '@/cart';
import { useAddresses } from '@/data';
import { useSession } from '@/session';
import { Button, Choice, Failed, Field, Header, Loading, NeedLogin, Page, Problem, T, Tick, useBack } from '@/ui';

function Form({ saved, last, pick }: { saved?: AddressDto; last?: AddressDto; pick: boolean }) {
  const { user } = useSession(), client = useQueryClient(), back = useBack();
  const form = useForm({ resolver: zodResolver(addressBody), defaultValues: { fullName: saved?.fullName ?? user?.name ?? '', phone: saved?.phone ?? user?.phone ?? '', houseNumber: saved?.houseNumber ?? '', street: saved?.street ?? '', locality: saved?.locality ?? '', landmark: saved?.landmark ?? '', village: saved?.village ?? '', city: saved?.city ?? last?.city ?? '', state: saved?.state ?? last?.state ?? '', pincode: saved?.pincode ?? last?.pincode ?? '', label: saved?.label ?? 'HOME', instructions: saved?.instructions ?? '', isDefault: saved?.isDefault ?? false } });
  const save = useMutation({ mutationFn: (v: object) => (saved ? api.patch<AddressDto>(`/addresses/${saved.id}`, v) : api.post<AddressDto>('/addresses', v)), onSuccess: async (a) => { if (pick) useCart.setState({ addressId: a.id }); await client.invalidateQueries({ queryKey: ['mine', 'addresses'] }); back(); } });
  const { control } = form, label = form.watch('label'), main = form.watch('isDefault'), bad = Object.keys(form.formState.errors).length;
  return (
    <Page footer={<>{bad > 0 && <T accessibilityRole="alert" className="text-sm text-danger">Check the fields marked in red.</T>}<Problem error={save.error} /><Button title="Save address" loading={save.isPending} onPress={() => void form.handleSubmit((v) => save.mutate(v))()} /></>}>
      <Choice value={label ?? 'HOME'} onChange={(v) => form.setValue('label', v)} items={[{ value: 'HOME', label: 'Home' }, { value: 'WORK', label: 'Work' }, { value: 'OTHER', label: 'Other' }]} />
      <Field control={control} name="fullName" label="Full name" autoComplete="name" /><Field control={control} name="phone" label="Mobile number" keyboardType="phone-pad" autoComplete="tel" maxLength={16} />
      <Field control={control} name="houseNumber" label="House or flat number" /><Field control={control} name="street" label="Street or road" /><Field control={control} name="locality" label="Area or locality" /><Field control={control} name="landmark" label="Landmark" optional placeholder="For example: near the post office" /><Field control={control} name="village" label="Village or town" optional />
      <View className="flex-row gap-3"><Field className="flex-1" control={control} name="city" label="City" /><Field className="flex-1" control={control} name="pincode" label="PIN code" keyboardType="number-pad" autoComplete="postal-code" maxLength={6} /></View><Field control={control} name="state" label="State" />
      <Field control={control} name="instructions" label="Delivery instructions" optional multiline maxLength={300} placeholder="For example: blue gate, first floor" />
      {!saved?.isDefault && <Tick checked={!!main} onChange={(v) => form.setValue('isDefault', v)}><T>Use this address by default</T></Tick>}
    </Page>
  );
}
export default function Address() {
  const { id, pick } = useLocalSearchParams<{ id?: string; pick?: string }>(), { signedIn } = useSession(), router = useRouter(), q = useAddresses(), saved = q.data?.find((a) => a.id === id);
  return (
    <View className="flex-1"><Header title={id ? 'Edit address' : 'New address'} />
      {!signedIn ? <NeedLogin icon={MapPin} title="Log in to save an address" next="/address" /> : !q.data ? (q.isError ? <Failed error={q.error} retry={() => void q.refetch()} /> : <Loading />) : id && !saved ? <View className="p-4"><T className="mb-4">This address no longer exists.</T><Button title="Saved addresses" onPress={() => router.replace('/addresses')} /></View> : <Form saved={saved} last={q.data[0]} pick={!!pick} />}
    </View>
  );
}
