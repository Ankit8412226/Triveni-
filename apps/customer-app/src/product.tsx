import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Banknote, Bike, Check, ChevronRight, Clock, Minus, PackageSearch, Plus, ShoppingCart, SlidersHorizontal } from 'lucide-react-native';
import { useMemo, useState, type ReactElement } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, View, useWindowDimensions } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ProductDto } from '@apna-mart/shared-types';
import { formatPaise, formatUnit, subtotalOf } from '@apna-mart/shared-utils';
import { MAX_QUANTITY } from '@apna-mart/validation';
import { picture } from './api';
import { countOf, sellable, setQuantity, useCart, type Line } from './cart';
import { rows, useCategories, useProducts, useShelf, useStore, type Filter, type Sort } from './data';
import { Bone, Button, C, Chip, Empty, Failed, Link, SHADOW, Sheet, T, Tick, Title } from './ui';

export const Photo = ({ uri, className, label }: { uri: string; className: string; label?: string }) => <View className={`overflow-hidden bg-slate-100 ${className}`}><Image source={{ uri: picture(uri) }} accessibilityLabel={label} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={150} recyclingKey={uri} /></View>;

export function Stepper({ product, quantity, wide }: { product: ProductDto | Line; quantity: number; wide?: boolean }) {
  const size = wide ? 'h-14' : 'h-10';
  return (
    <View className={`${size} flex-row items-center justify-between rounded-xl bg-primary ${wide ? '' : 'min-w-[108px]'}`}>
      <Pressable accessibilityRole="button" accessibilityLabel={`One less ${product.name}`} onPress={() => setQuantity(product, quantity - 1)} className={`${size} w-11 items-center justify-center rounded-xl active:bg-dark`}><Minus color="#fff" size={18} /></Pressable>
      <T w="bold" accessibilityLabel={`${quantity} ${product.name} in cart`} className="text-white">{quantity}</T>
      <Pressable accessibilityRole="button" accessibilityLabel={`One more ${product.name}`} disabled={quantity >= MAX_QUANTITY} onPress={() => setQuantity(product, quantity + 1)} className={`${size} w-11 items-center justify-center rounded-xl active:bg-dark ${quantity >= MAX_QUANTITY ? 'opacity-40' : ''}`}><Plus color="#fff" size={18} /></Pressable>
    </View>
  );
}
export const useQuantity = (id: string) => useCart((s) => s.lines.find((l) => l.productId === id)?.quantity ?? 0);

export function ProductCard({ product: p }: { product: ProductDto }) {
  const router = useRouter(), quantity = useQuantity(p.id), show = () => router.push(`/product/${p.id}`);
  return (
    <View className="flex-1 rounded-2xl bg-white p-2" style={SHADOW}>
      <View><Pressable aria-hidden tabIndex={-1} onPress={show} className="active:opacity-80"><Photo uri={p.imageUrl} className="aspect-square w-full rounded-xl" /></Pressable>
        <View className="absolute bottom-1.5 right-1.5" pointerEvents="box-none">{quantity ? <Stepper product={p} quantity={quantity} /> : <Pressable accessibilityRole="button" accessibilityLabel={`Add ${p.name}`} hitSlop={4} onPress={() => setQuantity(p, 1)} className="h-10 min-w-[72px] items-center justify-center rounded-xl border-2 border-primary bg-white px-4 active:bg-light"><T w="bold" className="text-sm text-primary">ADD</T></Pressable>}</View></View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${p.name}, ${formatUnit(p.unitValue, p.unit)}, ${formatPaise(p.priceInPaise)}`} onPress={show} className="flex-1 px-1 pb-1 pt-2 active:opacity-70">
        <T w="medium" numberOfLines={2} className="flex-1 text-sm leading-5">{p.name}</T><View className="mt-1 flex-row items-center justify-between gap-1"><T w="bold" className="text-dark">{formatPaise(p.priceInPaise)}</T><T numberOfLines={1} className="shrink text-xs text-muted">{formatUnit(p.unitValue, p.unit)}</T></View>
      </Pressable>
    </View>
  );
}

/** What the store promises, from its own settings. */
export function Perks() {
  const s = useStore().data;
  if (!s) return null;
  const list = [[Banknote, 'Cash on delivery'], [Bike, !s.deliveryChargeInPaise ? 'Free delivery' : s.freeDeliveryThresholdInPaise ? `Free delivery from ${formatPaise(s.freeDeliveryThresholdInPaise)}` : `Delivery ${formatPaise(s.deliveryChargeInPaise)}`], ...(s.estimatedDeliveryMinutes ? [[Clock, `In about ${s.estimatedDeliveryMinutes < 60 ? `${s.estimatedDeliveryMinutes} min` : `${Math.round(s.estimatedDeliveryMinutes / 6) / 10} hr`}`] as const] : [])] as const;
  return <View className="flex-row rounded-2xl bg-white py-3" style={SHADOW}>{list.map(([Icon, text], i) => <View key={text} className={`flex-1 items-center gap-1 px-2 ${i ? 'border-l border-line' : ''}`}><Icon color={C.primary} size={21} /><T w="medium" className="text-center text-xs leading-4">{text}</T></View>)}</View>;
}

export function Shelf({ title, name, filter, more, skip, tint }: { tint?: boolean; title: string; name: string; filter: Filter; more: () => void; skip?: string }) {
  const q = useShelf(name, filter), list = q.data?.filter((p) => p.id !== skip);
  if (list && !list.length) return null;
  if (!list && q.isError) return null; // the page's own error covers this
  return (
    <View className={`mt-6 ${tint ? 'bg-light py-4' : ''}`}>
      <View className="flex-row items-center justify-between px-4"><Title>{title}</Title><Link title="See all" label={`See all: ${title}`} onPress={more} /></View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-3 px-4 pb-2 pt-1">
        {list ? list.map((p) => <View key={p.id} className="w-40"><ProductCard product={p} /></View>) : [0, 1, 2].map((n) => <Bone key={n} className="h-60 w-40" />)}
      </ScrollView>
    </View>
  );
}

const SORTS: [Sort, string][] = [['default', 'Recommended'], ['price_asc', 'Price: low to high'], ['price_desc', 'Price: high to low'], ['name', 'Name: A to Z']];
/** The one product list, behind categories, shelves and search. */
export function ProductList({ base, enabled = true, top, emptyText, onCategory }: { base: Filter; enabled?: boolean; onCategory?: (name: string) => void; top?: ReactElement; emptyText?: string }) {
  const { width } = useWindowDimensions(), columns = Math.max(2, Math.floor(Math.min(width, 1100) / 190)), { bottom } = useSafeAreaInsets();
  const [categoryId, setCategory] = useState(base.categoryId), [sort, setSort] = useState<Sort>('default'), [featured, setFeatured] = useState(!!base.featured), [sheet, setSheet] = useState(false);
  const all = useCategories().data ?? [], categories = [...all.filter((c) => c.id === base.categoryId), ...all.filter((c) => c.id !== base.categoryId)], filter: Filter = { ...base, categoryId, sort, featured: featured || undefined };
  const q = useProducts(filter, enabled), items = useMemo(() => rows(q.data), [q.data]);
  // Empty cells keep the last row's cards the same width as the others.
  const cells: (ProductDto | null)[] = [...items, ...Array<null>((columns - (items.length % columns)) % columns).fill(null)];
  const changed = sort !== 'default' || featured !== !!base.featured;
  return (
    <>
      <FlatList key={columns} data={items.length ? cells : []} numColumns={columns} keyExtractor={(p, i) => p?.id ?? `space-${i}`} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" columnWrapperClassName="gap-3 px-4" contentContainerClassName="w-full max-w-[1100px] gap-3 self-center" contentContainerStyle={{ paddingBottom: bottom + 110 }}
        renderItem={({ item }) => (item ? <ProductCard product={item} /> : <View className="flex-1 p-2" />)} onEndReachedThreshold={0.6} onEndReached={() => { if (q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage(); }}
        refreshControl={<RefreshControl refreshing={q.isRefetching && !q.isFetchingNextPage && !q.isPlaceholderData} onRefresh={() => void q.refetch()} tintColor={C.primary} colors={[C.primary]} />}
        ListHeaderComponent={<View>{top}{enabled && <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerClassName="gap-2 px-4 pt-3"><Chip icon={SlidersHorizontal} label={changed ? 'Sort and filter: on' : 'Sort and filter'} onPress={() => setSheet(true)} /><Chip label="All" selected={!categoryId} onPress={() => { setCategory(undefined); onCategory?.('All products'); }} />{categories.map((c) => <Chip key={c.id} label={c.name} selected={c.id === categoryId} onPress={() => { setCategory(c.id); onCategory?.(c.name); }} />)}</ScrollView>}</View>}
        ListEmptyComponent={!enabled ? null : q.data ? <Empty icon={PackageSearch} title="Nothing found" text={emptyText ?? 'There are no products here right now.'} /> : q.isError ? <Failed error={q.error} retry={() => void q.refetch()} /> : <View className="flex-row flex-wrap gap-3 px-4">{[0, 1, 2, 3].map((n) => <Bone key={n} className="h-60 min-w-[45%] flex-1" />)}</View>}
        ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator className="py-5" color={C.primary} /> : q.isFetchNextPageError ? <Button kind="outline" className="mx-4" title="Load more" onPress={() => void q.fetchNextPage()} /> : null} />
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Sort and filter">
        <View accessibilityRole="radiogroup" className="gap-2">{SORTS.map(([v, label]) => <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: sort === v }} onPress={() => setSort(v)} className={`min-h-14 flex-row items-center justify-between rounded-2xl border-2 px-4 ${sort === v ? 'border-primary bg-light' : 'border-line'}`}><T w={sort === v ? 'semi' : 'regular'}>{label}</T>{sort === v && <Check color={C.primary} size={20} />}</Pressable>)}</View>
        <Tick checked={featured} onChange={setFeatured}><T>Featured products only</T></Tick><Button title="Show products" onPress={() => setSheet(false)} />
      </Sheet>
    </>
  );
}

/** Floats above the page while there is something in the cart. */
export function CartBar({ inTabs }: { inTabs?: boolean }) {
  const lines = useCart((s) => s.lines), router = useRouter(), { bottom } = useSafeAreaInsets(), n = countOf(lines);
  if (!n) return null;
  return (
    <Animated.View entering={FadeInDown.duration(200)} exiting={FadeOutDown.duration(150)} style={{ position: 'absolute', left: 16, right: 16, bottom: inTabs ? 12 : bottom + 12, alignItems: 'center' }} pointerEvents="box-none">
      <Pressable accessibilityRole="button" accessibilityLabel={`View cart, ${n} ${n === 1 ? 'item' : 'items'}`} onPress={() => router.navigate('/cart')} className="min-h-16 w-full max-w-lg flex-row items-center gap-3 rounded-2xl bg-dark px-5 active:opacity-90" style={{ shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 }}>
        <ShoppingCart color={C.accent} size={24} /><View className="flex-1"><T w="bold" className="text-white">{formatPaise(subtotalOf(sellable(lines)))}</T><T className="text-xs text-white/80">{n} {n === 1 ? 'item' : 'items'}</T></View><T w="semi" className="text-white">View cart</T><ChevronRight color="#fff" size={20} />
      </Pressable>
    </Animated.View>
  );
}
