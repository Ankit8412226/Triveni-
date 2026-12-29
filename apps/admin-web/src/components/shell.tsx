'use client';
import * as D from '@radix-ui/react-dialog';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, BellRing, Bike, ChevronRight, ClipboardList, Image as ImageIcon, KeyRound, LayoutDashboard, LogOut, Menu, Megaphone, Package, Settings, Tags, TicketPercent, Users, Volume2, VolumeX, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import type { NotificationDto } from '@apna-mart/shared-types';
import { formatDateTime } from '@apna-mart/shared-utils';
import { SESSION_EXPIRED, api } from '@/lib/api';
import { useAction, useMe, useOrderCounts, usePage } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { Button } from './ui/controls';
import { Empty, ErrorState, Skeleton } from './ui/display';

const NAV = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard }, { href: '/orders', label: 'Orders', icon: ClipboardList }, { href: '/products', label: 'Products', icon: Package },
  { href: '/categories', label: 'Categories', icon: Tags }, { href: '/banners', label: 'Banners', icon: ImageIcon }, { href: '/coupons', label: 'Coupons', icon: TicketPercent }, { href: '/customers', label: 'Customers', icon: Users },
  { href: '/delivery', label: 'Delivery', icon: Bike }, { href: '/notifications', label: 'Notifications', icon: Megaphone }, { href: '/settings', label: 'Store settings', icon: Settings },
];
const isAt = (path: string, href: string) => (href === '/' ? path === '/' : path.startsWith(href));

function Nav({ onNavigate, newOrders }: { onNavigate?: () => void; newOrders: number }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex h-full flex-col bg-dark p-4 text-white">
      <Link href="/" onClick={onNavigate} className="mb-6 block px-2 pt-1"><img src="/logo-horizontal-white.svg" alt="Apna Mart by Triveni Enterprises" className="h-14" /></Link>
      <ul className="space-y-1">{NAV.map(({ href, label, icon: Icon }) => (
        <li key={href}><Link href={href} onClick={onNavigate} aria-current={isAt(path, href) ? 'page' : undefined} className={cn('flex h-11 items-center gap-3 rounded-xl px-3 text-sm text-green-50/80 hover:bg-white/10 hover:text-white', isAt(path, href) && 'bg-white font-medium text-dark hover:bg-white hover:text-dark')}>
          <Icon className="size-5" />{label}{href === '/orders' && newOrders > 0 && <span className="ml-auto rounded-full bg-accent px-2 text-xs font-semibold leading-5 text-ink" aria-label={`${newOrders} new`}>{newOrders}</span>}
        </Link></li>
      ))}</ul>
    </nav>
  );
}

let audio: AudioContext | undefined;
/** Generated tones, so there is no sound file to load at the moment an order arrives. */
function chime() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
    [880, 1175, 1568].forEach((f, i) => {
      const o = audio!.createOscillator(), g = audio!.createGain(), t = audio!.currentTime + i * 0.18;
      o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      o.connect(g).connect(audio!.destination); o.start(t); o.stop(t + 0.5);
    });
  } catch { /* No audio device: the toast and badge still show. */ }
}

function useNewOrderAlert(newOrders: number, latest: string | null | undefined, sound: boolean) {
  const router = useRouter();
  const qc = useQueryClient();
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (latest === undefined) return;
    // The first answer is the starting point; later ids are larger when newer.
    if (seen.current !== null && latest && latest > seen.current) {
      if (sound) chime();
      toast.success('New order received', { duration: 20_000, action: { label: 'View', onClick: () => router.push(`/orders/${latest}`) } });
      for (const k of ['orders', 'summary', 'inbox']) void qc.invalidateQueries({ queryKey: [k] });
    }
    if (seen.current === null || (latest ?? '') > seen.current) seen.current = latest ?? '';
  }, [latest, sound, router, qc]);
  useEffect(() => { document.title = newOrders ? `(${newOrders}) New orders - Apna Mart` : 'Apna Mart Admin'; }, [newOrders]);
}

function Inbox({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const list = usePage<NotificationDto>('inbox', '/notifications', { limit: 15 });
  const readAll = useAction(() => api.patch('/notifications/read-all'), { refresh: ['inbox', 'unread'] });
  const read = useAction((id: string) => api.patch(`/notifications/${id}/read`), { refresh: ['inbox', 'unread'] });
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-line p-4"><D.Title className="font-semibold">Alerts</D.Title><div className="flex gap-1"><Button size="sm" variant="ghost" loading={readAll.isPending} onClick={() => readAll.mutate()}>Mark all read</Button><D.Close asChild><Button size="icon" variant="ghost" aria-label="Close"><X /></Button></D.Close></div></div>
      <div className="flex-1 overflow-y-auto">
        {list.isPending && <div className="space-y-3 p-4"><Skeleton className="h-16" /><Skeleton className="h-16" /></div>}
        {list.error && <ErrorState error={list.error} retry={() => void list.refetch()} />}
        {list.data?.data.length === 0 && <Empty icon={Bell} title="No alerts yet" text="New orders and cancellation requests appear here." />}
        <ul>{list.data?.data.map((n) => <li key={n.id}><button type="button" className={cn('w-full border-b border-line p-4 text-left text-sm hover:bg-slate-50', !n.readAt && 'bg-light/50')} onClick={() => { if (!n.readAt) read.mutate(n.id); if (n.data.orderId) router.push(`/orders/${n.data.orderId}`); onClose(); }}><span className="flex items-center gap-2 font-medium">{!n.readAt && <span className="size-2 rounded-full bg-primary" aria-label="Unread" />}{n.title}</span><span className="text-muted">{n.body}</span><span className="block text-xs text-muted">{formatDateTime(n.createdAt)}</span></button></li>)}</ul>
      </div>
    </div>
  );
}

const Drawer = ({ open, onOpen, side, children, title }: { open: boolean; onOpen: (o: boolean) => void; side: 'left' | 'right'; children: ReactNode; title?: string }) => (
  <D.Root open={open} onOpenChange={onOpen}><D.Portal><D.Overlay className="fixed inset-0 z-40 bg-dark/40" /><D.Content aria-describedby={undefined} className={cn('fixed inset-y-0 z-50 bg-white shadow-xl', side === 'left' ? 'left-0 w-64' : 'right-0 w-full max-w-sm')}>{title && <D.Title className="sr-only">{title}</D.Title>}{children}</D.Content></D.Portal></D.Root>
);

function Breadcrumbs() {
  const path = usePathname();
  const top = NAV.find((n) => n.href !== '/' && path.startsWith(n.href));
  if (!top) return <span className="text-sm font-medium">Dashboard</span>;
  const inside = path !== top.href;
  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm text-muted">
      <Link href="/" className="hidden hover:text-ink sm:inline">Dashboard</Link><ChevronRight className="hidden size-4 sm:inline" />
      {inside ? <><Link href={top.href} className="hover:text-ink">{top.label}</Link><ChevronRight className="size-4" /><span aria-current="page" className="text-ink">Details</span></> : <span aria-current="page" className="font-medium text-ink">{top.label}</span>}
    </nav>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  const [menu, setMenu] = useState(false);
  const [inbox, setInbox] = useState(false);
  const [sound, setSound] = useState(true);
  const counts = useOrderCounts();
  const unread = useQuery({ queryKey: ['unread'], queryFn: () => api.get<{ count: number }>('/notifications/unread-count'), refetchInterval: 30_000 });
  const newOrders = counts.data?.counts.PLACED ?? 0;
  useNewOrderAlert(newOrders, counts.data?.latestNewOrderId, sound);
  useEffect(() => { setSound(localStorage.getItem('apna:sound') !== 'off'); }, []);
  const logout = useAction(() => api.post('/auth/logout'), { onDone: () => { qc.clear(); router.replace('/login'); } });
  const toggleSound = () => { const on = !sound; setSound(on); localStorage.setItem('apna:sound', on ? 'on' : 'off'); if (on) chime(); toast.info(on ? 'Order sound is on' : 'Order sound is off'); };

  return (
    <>
      <aside className="screen-only fixed inset-y-0 left-0 hidden w-60 lg:block"><Nav newOrders={newOrders} /></aside>
      <Drawer open={menu} onOpen={setMenu} side="left" title="Menu"><Nav newOrders={newOrders} onNavigate={() => setMenu(false)} /></Drawer>
      <Drawer open={inbox} onOpen={setInbox} side="right"><Inbox onClose={() => setInbox(false)} /></Drawer>
      <div className="lg:pl-60">
        <header className="screen-only sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-white/95 px-4 backdrop-blur lg:px-8">
          <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open menu" onClick={() => setMenu(true)}><Menu /></Button>
          <Breadcrumbs />
          <div className="ml-auto flex items-center gap-1">
            <Button variant="ghost" size="icon" aria-label={sound ? 'Turn order sound off' : 'Turn order sound on'} onClick={toggleSound}>{sound ? <Volume2 /> : <VolumeX />}</Button>
            <Button variant="ghost" size="icon" className="relative" aria-label={`Alerts, ${unread.data?.count ?? 0} unread`} onClick={() => setInbox(true)}>{unread.data?.count ? <BellRing /> : <Bell />}{!!unread.data?.count && <span className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-danger px-1 text-[10px] font-semibold leading-4 text-white">{Math.min(unread.data.count, 99)}</span>}</Button>
            <span className="ml-2 hidden text-sm font-medium md:block">{me.data?.name}</span>
            <Button variant="ghost" size="icon" asChild><Link href="/change-password" aria-label="Change password"><KeyRound /></Link></Button>
            <Button variant="ghost" size="icon" aria-label="Log out" loading={logout.isPending} onClick={() => logout.mutate()}>{!logout.isPending && <LogOut />}</Button>
          </div>
        </header>
        <main className="mx-auto max-w-7xl p-4 lg:p-8">{children}</main>
      </div>
    </>
  );
}

/** Sends people to the right door. The API enforces access; this only avoids showing an empty panel. */
export function RequireAdmin({ children }: { children: ReactNode }) {
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  useEffect(() => {
    const out = () => { qc.clear(); router.replace('/login'); };
    window.addEventListener(SESSION_EXPIRED, out);
    return () => window.removeEventListener(SESSION_EXPIRED, out);
  }, [qc, router]);
  const status = (me.error as { status?: number } | null)?.status;
  useEffect(() => { if (status === 401) router.replace('/login'); else if (me.data?.mustChangePassword) router.replace('/change-password'); }, [status, me.data, router]);
  if (me.data && !me.data.mustChangePassword) return children;
  if (me.error && status !== 401) return <ErrorState error={me.error} retry={() => void me.refetch()} />;
  return <div className="flex min-h-dvh items-center justify-center"><img src="/mark.svg" alt="Loading" className="size-20 animate-pulse" /></div>;
}
