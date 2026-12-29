import { useMutation } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react-native';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChangePassword } from '@/password';
import { useSession } from '@/session';
import { Button, C, Page, T } from '@/ui';

/** After the store has given a temporary password, nothing else opens until it is replaced. */
export default function NewPassword() {
  const { logout } = useSession(), { top } = useSafeAreaInsets(), leave = useMutation({ mutationFn: logout });
  return <View className="flex-1" style={{ paddingTop: top + 24 }}><Page><View className="size-16 items-center justify-center rounded-full bg-light"><KeyRound color={C.primary} size={28} /></View><View><T w="bold" accessibilityRole="header" className="text-2xl">Choose your own password</T><T className="text-muted">The store gave you a temporary one. Only you should know the new one.</T></View><ChangePassword temporary onDone={() => {}} /><Button kind="quiet" title="Log out" loading={leave.isPending} onPress={() => leave.mutate()} /></Page></View>;
}
