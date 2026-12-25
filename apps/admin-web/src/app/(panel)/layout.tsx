import { Suspense, type ReactNode } from 'react';
import { RequireAdmin, Shell } from '@/components/shell';

export default function PanelLayout({ children }: { children: ReactNode }) {
  return <RequireAdmin><Shell><Suspense>{children}</Suspense></Shell></RequireAdmin>;
}
