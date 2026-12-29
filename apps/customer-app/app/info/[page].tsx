import { useLocalSearchParams } from 'expo-router';
import { FileText } from 'lucide-react-native';
import { View } from 'react-native';
import { useStore } from '@/data';
import { Empty, Failed, Header, Loading, Page, T } from '@/ui';

/** Texts the owner writes in the admin panel, under Store settings. */
const PAGES = { privacy: ['Privacy policy', 'privacyPolicy'], terms: ['Terms and conditions', 'termsAndConditions'], cancellation: ['Cancellation policy', 'cancellationPolicy'] } as const;
export default function Info() {
  const { page } = useLocalSearchParams<{ page: string }>(), q = useStore(), [title, field] = PAGES[page as keyof typeof PAGES] ?? PAGES.privacy, text = q.data?.[field];
  return <View className="flex-1"><Header title={title} />{!q.data ? (q.isError ? <Failed error={q.error} retry={() => void q.refetch()} /> : <Loading />) : text ? <Page><T selectable>{text}</T></Page> : <Empty icon={FileText} title="Not published yet" text={`Ask the store${q.data.contactNumber ? ` on ${q.data.contactNumber}` : ''} for this information.`} />}</View>;
}
