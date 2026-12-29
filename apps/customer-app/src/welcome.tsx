import { useRouter } from 'expo-router';
import { Banknote, Bike, ShoppingBasket } from 'lucide-react-native';
import { Image, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BRAND } from '@apna-mart/shared-utils';
import mark from '../assets/mark.png';
import { useCart } from './cart';
import { Button, C, T } from './ui';

const POINTS = [[ShoppingBasket, 'Fill your basket', 'Atta, dal, milk, vegetables and everything else for the house.'], [Bike, 'We bring it home', 'From your own neighbourhood store to your door.'], [Banknote, 'Pay in cash', 'Pay when the order reaches you. Nothing to pay online.']] as const;
/** Shown once, over the shop, which loads behind it. */
export function Welcome() {
  const { top, bottom } = useSafeAreaInsets(), router = useRouter(), done = () => useCart.setState({ welcomed: true });
  return (
    <View accessibilityViewIsModal className="absolute inset-0 bg-dark">
      <ScrollView contentContainerClassName="grow justify-between" contentContainerStyle={{ paddingTop: top + 40 }}>
        <View className="items-center px-6 pb-10"><View className="rounded-3xl bg-white p-3"><Image source={mark} style={{ width: 92, height: 92 }} accessibilityIgnoresInvertColors /></View><T w="bold" accessibilityRole="header" className="mt-5 text-4xl leading-[52px] text-white">{BRAND.name}</T><T className="text-white/80">{BRAND.byline}</T><T w="medium" className="mt-3 text-center text-lg text-white">{BRAND.tagline}</T></View>
        <View className="gap-6 rounded-t-[32px] bg-canvas px-6 pt-8" style={{ paddingBottom: bottom + 24 }}>
          {POINTS.map(([Icon, title, text]) => <View key={title} className="flex-row items-center gap-4"><View className="size-14 items-center justify-center rounded-2xl bg-light"><Icon color={C.primary} size={26} /></View><View className="flex-1"><T w="semi" className="text-lg">{title}</T><T className="text-sm text-muted">{text}</T></View></View>)}
          <View className="gap-3"><Button title="Start shopping" onPress={done} /><Button kind="outline" title="I have an account" onPress={() => { done(); router.push('/login'); }} /></View>
        </View>
      </ScrollView>
    </View>
  );
}
