import { useRouter } from 'expo-router';
import { ArrowLeft, Search as SearchIcon, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSuggestions } from '@/data';
import { CartBar, ProductList } from '@/product';
import { C, Empty, IconButton, T, useBack } from '@/ui';

export default function Search() {
  const { top } = useSafeAreaInsets(), back = useBack(), router = useRouter(), [text, setText] = useState(''), [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 350); return () => clearTimeout(t); }, [text]);
  const suggestions = useSuggestions(q).data ?? [];
  return (
    <View className="flex-1">
      <View className="flex-row items-center gap-1 rounded-b-3xl bg-dark px-2 pb-3" style={{ paddingTop: top + 8 }}>
        <IconButton onDark icon={ArrowLeft} label="Go back" onPress={back} />
        <TextInput autoFocus accessibilityLabel="Search products" placeholder="Search in English or हिंदी" placeholderTextColor="#64748B" value={text} onChangeText={setText} onSubmitEditing={() => setQ(text.trim())} returnKeyType="search" autoCorrect={false} maxLength={80} className="min-h-12 flex-1 rounded-2xl border-2 border-white bg-white px-4 font-regular text-base text-ink focus:border-accent" />
        {text ? <IconButton onDark icon={X} label="Clear search" onPress={() => { setText(''); setQ(''); }} /> : <View className="w-2" />}
      </View>
      {q ? <ProductList base={{ q }} emptyText="Try a shorter word, or the Hindi name." top={suggestions.length > 0 ? <View className="gap-0.5 px-4 pt-2">{suggestions.slice(0, 4).map((s) => <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={`Open ${s.name}`} onPress={() => router.push(`/product/${s.id}`)} className="min-h-11 flex-row items-center gap-3 rounded-xl px-2 active:bg-light"><SearchIcon color={C.muted} size={17} /><T className="text-sm">{s.name}</T></Pressable>)}</View> : undefined} /> : <Empty icon={SearchIcon} title="What do you need?" text="Type a name such as aata, milk or साबुन." />}
      <CartBar />
    </View>
  );
}
