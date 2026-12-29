import { useLocalSearchParams, useRouter } from 'expo-router';
import { Search } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useCategories } from '@/data';
import { CartBar, ProductList } from '@/product';
import { Header, IconButton } from '@/ui';

export default function Products() {
  const p = useLocalSearchParams<{ title?: string; categoryId?: string; featured?: string; popular?: string }>(), router = useRouter(), categories = useCategories().data, [picked, setPicked] = useState<string>();
  return (
    <View className="flex-1">
      <Header title={picked ?? p.title ?? categories?.find((c) => c.id === p.categoryId)?.name ?? 'Products'}><IconButton onDark icon={Search} label="Search products" onPress={() => router.push('/search')} /></Header>
      <ProductList key={p.categoryId} onCategory={p.featured || p.popular ? undefined : setPicked} base={{ categoryId: p.categoryId, featured: p.featured ? true : undefined, popular: p.popular ? true : undefined }} />
      <CartBar />
    </View>
  );
}
