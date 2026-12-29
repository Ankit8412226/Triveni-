import { useLocalSearchParams, useRouter } from 'expo-router';
import { Minus, PackageX, Plus, ShoppingCart } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '@apna-mart/api-client';
import { formatPaise, formatUnit } from '@apna-mart/shared-utils';
import { MAX_QUANTITY } from '@apna-mart/validation';
import { setQuantity } from '@/cart';
import { useProduct } from '@/data';
import { Perks, Photo, Shelf, Stepper, useQuantity } from '@/product';
import { Button, Card, Empty, Failed, Header, IconButton, Loading, T, Title } from '@/ui';

export default function Product() {
  const { id } = useLocalSearchParams<{ id: string }>(), router = useRouter(), { bottom } = useSafeAreaInsets(), q = useProduct(id), inCart = useQuantity(id), [n, setN] = useState(1);
  const gone = q.error instanceof ApiError && q.error.status === 404, p = gone ? undefined : q.data;
  return (
    <View className="flex-1">
      <Header title={p?.name ?? 'Product'} />
      {!p ? (gone ? <Empty icon={PackageX} title="Not available now" text="The store is not selling this at the moment."><Button title="See all products" onPress={() => router.replace('/products')} /></Empty> : q.isError ? <Failed error={q.error} retry={() => void q.refetch()} /> : <Loading />) : <>
        <ScrollView contentContainerClassName="pb-8 w-full max-w-2xl self-center">
          <Photo uri={p.imageUrl} label={p.name} className="aspect-[6/5] w-full" />
          <View className="-mt-6 gap-4 rounded-t-3xl bg-canvas px-4 pt-5"><View className="flex-row items-start justify-between gap-3"><View className="flex-1"><T w="bold" className="text-2xl">{p.name}</T><View className="mt-1 self-start rounded-full bg-light px-3 py-1"><T w="medium" className="text-sm text-dark">{formatUnit(p.unitValue, p.unit)}</T></View></View><T w="bold" className="text-3xl leading-10 text-dark">{formatPaise(p.priceInPaise)}</T></View><Perks />
          
{!!p.description && <Card className="gap-1"><Title>About this product</Title><T className="text-muted">{p.description}</T></Card>}</View>
          <Shelf title="More like this" name={`category-${p.categoryId}`} filter={{ categoryId: p.categoryId }} skip={p.id} more={() => router.push({ pathname: '/products', params: { categoryId: p.categoryId } })} />
        </ScrollView>
        <View className="border-t border-line bg-white px-4 pt-3" style={{ paddingBottom: bottom + 12 }}><View className="w-full max-w-2xl flex-row items-center gap-3 self-center">
          {inCart ? <><View className="flex-1"><Stepper wide product={p} quantity={inCart} /></View><Button className="flex-1" kind="outline" icon={ShoppingCart} title="View cart" onPress={() => router.navigate('/cart')} /></> : <>
            <View className="flex-row items-center rounded-2xl border-2 border-line"><IconButton icon={Minus} label="Less" onPress={() => setN(Math.max(1, n - 1))} /><T w="bold" className="w-8 text-center">{n}</T><IconButton icon={Plus} label="More" onPress={() => setN(Math.min(MAX_QUANTITY, n + 1))} /></View>
            <Button className="flex-1" title={`Add · ${formatPaise(p.priceInPaise * n)}`} onPress={() => { setQuantity(p, n); setN(1); }} /></>}
        </View></View>
      </>}
    </View>
  );
}
