import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Bell, ChevronDown, ChevronRight, MapPin, Search, Store } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Image, Pressable, RefreshControl, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BRAND } from '@apna-mart/shared-utils';
import type { BannerDto } from '@apna-mart/shared-types';
import mark from '../../assets/mark.png';
import { isActive, rows, useAddress, useBanners, useCategories, useOrders, useStore, useUnread } from '@/data';
import { CartBar, Photo, Shelf } from '@/product';
import { linkTo } from '@/push';
import { useSession } from '@/session';
import { Bone, Button, C, Empty, Failed, IconButton, Link, Notice, STATUS_TEXT, T, Title } from '@/ui';

function Banners({ list }: { list: BannerDto[] }) {
  const router = useRouter(), { width: screen } = useWindowDimensions(), width = Math.min(screen, 768), small = screen < 360, scroll = useRef<ScrollView>(null), [at, setAt] = useState(0), [still, setStill] = useState(false);
  useEffect(() => { void AccessibilityInfo.isReduceMotionEnabled().then((on) => { if (on) setStill(true); }); }, []);
  useEffect(() => {
    if (still || list.length < 2) return;
    const t = setTimeout(() => scroll.current?.scrollTo({ x: ((at + 1) % list.length) * width, animated: true }), 5_000);
    return () => clearTimeout(t);
  }, [at, still, list.length, width]);
  return (
    <View className="mt-4 self-center" style={{ width }}>
      <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onTouchStart={() => setStill(true)} scrollEventThrottle={32} onScroll={(e) => setAt(Math.min(list.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width))))}>
        {list.map((b) => {
          const to = linkTo({ linkType: b.linkType, linkId: b.linkId });
          return (
            <Pressable key={b.id} accessibilityRole={to ? 'button' : 'image'} accessibilityLabel={[b.title, b.subtitle].filter(Boolean).join('. ')} disabled={!to} onPress={() => to && router.push(to as '/')} style={{ width }} className="px-4 active:opacity-90">
              <View className="aspect-[2/1] overflow-hidden rounded-3xl bg-dark"><Photo uri={b.imageUrl} className="absolute inset-0" />
                <View className="h-full w-[58%] justify-center gap-1.5 p-4"><T w="bold" numberOfLines={3} className={`${small ? 'text-sm' : 'text-lg leading-6'} text-white`} style={{ textShadowColor: 'rgba(0,0,0,.45)', textShadowRadius: 6 }}>{b.title}</T>{!!b.subtitle && !small && <T numberOfLines={2} className="text-xs text-white" style={{ textShadowColor: 'rgba(0,0,0,.45)', textShadowRadius: 6 }}>{b.subtitle}</T>}{!!to && !!b.buttonText && <View className="mt-1 self-start rounded-full bg-accent px-3.5 py-1.5"><T w="semi" className="text-xs text-ink">{b.buttonText}</T></View>}</View>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      {list.length > 1 && <View className="mt-2.5 flex-row justify-center gap-1.5">{list.map((b, i) => <View key={b.id} className={`h-1.5 rounded-full ${i === at ? 'w-5 bg-primary' : 'w-1.5 bg-slate-300'}`} />)}</View>}
    </View>
  );
}

export default function Home() {
  const router = useRouter(), client = useQueryClient(), { top } = useSafeAreaInsets(), { signedIn } = useSession();
  const store = useStore().data, banners = useBanners(), categories = useCategories(), address = useAddress(), unread = useUnread(), current = rows(useOrders('active').data).find(isActive), [pulling, setPulling] = useState(false);
  const refresh = async () => { setPulling(true); await Promise.all([client.refetchQueries({ queryKey: ['shop'], type: 'active' }), client.refetchQueries({ queryKey: ['mine'], type: 'active' })]); setPulling(false); };
  const list = (title: string, params: object = {}) => router.push({ pathname: '/products', params: { title, ...params } });
  const empty = categories.data && !categories.data.length;
  return (
    <View className="flex-1">
      <View className="gap-3 rounded-b-3xl bg-white px-4 pb-4" style={{ paddingTop: top + 8, shadowColor: '#14532D', shadowOpacity: 0.07, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 }}>
        <View className="flex-row items-center gap-3"><Image source={mark} style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors /><View className="flex-1"><T w="bold" accessibilityRole="header" className="text-lg leading-6 text-dark">{BRAND.name}</T><T className="text-xs text-muted">{BRAND.byline}</T></View>
          <IconButton icon={Bell} label={unread ? `Notifications, ${unread} unread` : 'Notifications'} onPress={() => router.push('/notifications')}>{unread > 0 && <View className="absolute right-0.5 top-0.5 min-w-5 items-center rounded-full bg-accent px-1"><T w="bold" className="text-xs">{unread > 9 ? '9+' : unread}</T></View>}</IconButton></View>
        <Pressable accessibilityRole="button" accessibilityLabel={address ? `Deliver to ${address.fullName}, change address` : 'Add your delivery address'} onPress={() => router.push(signedIn ? '/addresses?pick=1' : '/login?next=/addresses')} className="min-h-11 flex-row items-center gap-2 active:opacity-60"><MapPin color={C.primary} size={20} /><T numberOfLines={1} className="shrink text-sm">{address ? <><T w="semi" className="text-sm">{address.label.charAt(0) + address.label.slice(1).toLowerCase()}: </T>{address.houseNumber}, {address.street}, {address.locality}</> : 'Add your delivery address'}</T><ChevronDown color={C.muted} size={18} /></Pressable>
        <Pressable accessibilityRole="search" accessibilityLabel="Search products" onPress={() => router.push('/search')} className="min-h-12 flex-row items-center gap-3 rounded-2xl border border-line bg-canvas px-4 active:bg-light"><Search color={C.muted} size={20} /><T className="text-muted">Search atta, doodh, sabun</T></Pressable>
      </View>
      <ScrollView contentContainerClassName="pb-28 w-full max-w-[1100px] self-center" refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void refresh()} tintColor={C.primary} colors={[C.primary]} />}>
        {store && !store.acceptingOrders && <View className="px-4 pt-4"><Notice>The store is not taking orders right now. You can still fill your cart.</Notice></View>}
        {current && <Pressable accessibilityRole="button" accessibilityLabel={`Order ${current.orderNumber}, ${STATUS_TEXT[current.status]}`} onPress={() => router.push(`/order/${current.id}`)} className="mx-4 mt-4 flex-row items-center gap-3 rounded-2xl bg-light p-4 active:opacity-70"><View className="size-3 rounded-full bg-primary" /><View className="flex-1"><T w="semi" className="text-dark">{STATUS_TEXT[current.status]}</T><T className="text-sm text-dark">Order {current.orderNumber}</T></View><T w="semi" className="text-sm text-primary">Track</T><ChevronRight color={C.primary} size={18} /></Pressable>}
        {banners.data ? banners.data.length > 0 && <Banners list={banners.data} /> : !banners.isError && <Bone className="mx-4 mt-4 aspect-[2/1]" />}
        {categories.isError && !categories.data ? <Failed error={categories.error} retry={() => void refresh()} /> : empty ? <Empty icon={Store} title="The shelves are being filled" text="Products will appear here soon." /> : <>
          <View className="mt-5 flex-row items-center justify-between px-4"><Title>Shop by category</Title><Link title="See all" label="See all categories" onPress={() => router.navigate('/categories')} /></View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-3 px-4 pt-1">
            {categories.data ? categories.data.map((c) => <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={c.name} onPress={() => list(c.name, { categoryId: c.id })} className="w-[84px] items-center gap-1.5 active:opacity-60"><Photo uri={c.imageUrl} className="size-[76px] rounded-full" /><T w="medium" numberOfLines={2} className="text-center text-xs leading-4">{c.name}</T></Pressable>) : [0, 1, 2, 3, 4].map((n) => <Bone key={n} className="size-[76px] rounded-full" />)}
          </ScrollView>
          <Shelf title="Featured products" name="featured" filter={{ featured: true }} more={() => list('Featured products', { featured: '1' })} />
          <Shelf title="Daily essentials" name="essentials" filter={{ featured: false, popular: false }} more={() => list('Daily essentials')} />
          <Shelf title="Popular products" name="popular" filter={{ popular: true }} more={() => list('Popular products', { popular: '1' })} />
          <View className="px-4 pt-6"><Button kind="outline" title="View all products" onPress={() => list('All products')} /></View>
        </>}
      </ScrollView>
      <CartBar inTabs />
    </View>
  );
}
