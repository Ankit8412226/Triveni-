import { useRouter } from 'expo-router';
import { LayoutGrid, Search } from 'lucide-react-native';
import { FlatList, Pressable, RefreshControl, View, useWindowDimensions } from 'react-native';
import type { CategoryDto } from '@apna-mart/shared-types';
import { useCategories } from '@/data';
import { CartBar, Photo } from '@/product';
import { Bone, C, Empty, Failed, IconButton, SHADOW, T, TabHeader } from '@/ui';

export default function Categories() {
  const q = useCategories(), router = useRouter(), { width } = useWindowDimensions(), columns = Math.max(3, Math.floor(Math.min(width, 1100) / 150));
  const list = q.data ?? [], cells: (CategoryDto | null)[] = [...list, ...Array<null>((columns - (list.length % columns)) % columns).fill(null)];
  return (
    <View className="flex-1" >
      <TabHeader title="Categories" text="Everything for the house"><IconButton onDark icon={Search} label="Search products" onPress={() => router.push('/search')} /></TabHeader>
      <FlatList key={columns} data={list.length ? cells : []} numColumns={columns} keyExtractor={(c, i) => c?.id ?? `space-${i}`} columnWrapperClassName="gap-3" contentContainerClassName="gap-3 px-4 pb-28 pt-4 w-full max-w-[1100px] self-center" refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={C.primary} colors={[C.primary]} />}
        renderItem={({ item: c }) => (c ? <Pressable accessibilityRole="button" accessibilityLabel={c.name} onPress={() => router.push({ pathname: '/products', params: { title: c.name, categoryId: c.id } })} style={SHADOW} className="flex-1 items-center rounded-2xl bg-white p-2 active:bg-light"><Photo uri={c.imageUrl} className="aspect-square w-full rounded-xl" /><T w="medium" numberOfLines={2} className="mb-1 mt-2 text-center text-xs leading-4">{c.name}</T></Pressable> : <View className="flex-1 p-2" />)}
        ListEmptyComponent={q.data ? <Empty icon={LayoutGrid} title="No categories yet" text="The store is adding its products." /> : q.isError ? <Failed error={q.error} retry={() => void q.refetch()} /> : <View className="flex-row flex-wrap gap-3">{[0, 1, 2, 3, 4, 5].map((n) => <Bone key={n} className="h-36 min-w-[30%] flex-1" />)}</View>} />
      <CartBar inTabs />
    </View>
  );
}
