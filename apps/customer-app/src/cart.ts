import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ApiError } from '@apna-mart/api-client';
import type { CartDto, CartLineDto, CouponDto, ProductDto } from '@apna-mart/shared-types';
import { MAX_CART_LINES, MAX_QUANTITY } from '@apna-mart/validation';
import { api } from './api';

export type Line = Omit<CartLineDto, 'lineTotalInPaise'>;
interface State {
  lines: Line[];
  /** What the server does not know yet. A cart filled before login is merged, so nothing saved earlier is lost. */
  pending: 'merge' | 'replace' | null;
  /** Names of products whose price changed since they were added. */
  repriced: string[];
  /** Picked by the customer; the server decides at checkout whether it counts. */
  coupon?: CouponDto;
  addressId?: string; note: string; welcomed: boolean;
}
let hydrated!: () => void;
/** The saved cart must be loaded before anything touches it. */
export const cartReady = new Promise<void>((r) => { hydrated = r; });
export const useCart = create<State>()(persist((): State => ({ lines: [], pending: null, repriced: [], note: '', welcomed: false }), { name: 'apna-mart-cart', storage: createJSONStorage(() => AsyncStorage), onRehydrateStorage: () => () => hydrated() }));
const { getState: get, setState: set } = useCart;

let signedIn = false, version = 0, timer: ReturnType<typeof setTimeout> | undefined, running: Promise<void> | null = null;

/** The cart changes on screen at once; the server is told a moment later, once for several quick taps. */
export function setQuantity(product: ProductDto | Line, quantity: number) {
  const id = 'productId' in product ? product.productId : product.id, { lines, pending } = get(), n = Math.min(Math.max(quantity, 0), MAX_QUANTITY);
  const found = lines.some((l) => l.productId === id);
  if (!found && (n === 0 || lines.length >= MAX_CART_LINES)) return;
  const next = n === 0 ? lines.filter((l) => l.productId !== id) : found ? lines.map((l) => (l.productId === id ? { ...l, quantity: n } : l))
    : [...lines, { productId: id, name: product.name, imageUrl: product.imageUrl, unit: product.unit, unitValue: product.unitValue, priceInPaise: product.priceInPaise, quantity: n, available: true }];
  version++;
  set({ lines: next, pending: signedIn && pending !== 'merge' ? 'replace' : 'merge' });
  if (!signedIn) return;
  clearTimeout(timer);
  timer = setTimeout(() => { syncCart().catch(() => {}); }, 400); // stays pending and is sent again later
}

/** Takes the server's cart, noting which prices differ from what the customer last saw. */
export function adoptCart(cart: CartDto) {
  const before = new Map(get().lines.map((l) => [l.productId, l.priceInPaise]));
  const changed = cart.items.filter((l) => l.available && before.has(l.productId) && before.get(l.productId) !== l.priceInPaise).map((l) => l.name);
  set((s) => ({ lines: cart.items.map(({ lineTotalInPaise: _, ...l }) => l), pending: null, repriced: [...new Set([...s.repriced, ...changed])].filter((n) => cart.items.some((l) => l.name === n)) }));
}

export function syncCart(): Promise<void> {
  clearTimeout(timer);
  if (!signedIn) return Promise.resolve();
  running ??= (async () => {
    for (;;) {
      const at = version, { lines, pending } = get();
      try {
        const cart = pending === 'replace' || (pending && lines.length) ? await api.put<CartDto>('/cart', { items: lines.map(({ productId, quantity }) => ({ productId, quantity })), merge: pending === 'merge' }) : await api.get<CartDto>('/cart');
        if (!signedIn) return;
        if (at === version) return adoptCart(cart);
      } catch (e) {
        // The old and new carts do not fit together: keep the one on this phone.
        if (!(e instanceof ApiError && e.code === 'CART_FULL' && pending === 'merge')) throw e;
        set({ pending: 'replace' });
      }
    }
  })().finally(() => { running = null; });
  return running;
}

/** Without an account there is no server cart, so prices are checked product by product. */
export async function refreshGuestCart() {
  if (signedIn) return;
  const at = version, lines = get().lines;
  const now = await Promise.all(lines.map((l) => api.get<ProductDto>(`/products/${l.productId}`).catch((e: unknown) => { if (e instanceof ApiError && e.status === 404) return null; throw e; })));
  if (signedIn || at !== version) return;
  const items = lines.map((l, i) => { const p = now[i]; return p ? { ...l, name: p.name, imageUrl: p.imageUrl, unit: p.unit, unitValue: p.unitValue, priceInPaise: p.priceInPaise, available: true, lineTotalInPaise: 0 } : { ...l, available: false, lineTotalInPaise: 0 }; });
  adoptCart({ items, itemCount: 0, subtotalInPaise: 0 });
  set({ pending: 'merge' });
}

export async function cartLogin() { signedIn = true; await syncCart(); }
export function cartLogout() { signedIn = false; version++; clearTimeout(timer); set({ lines: [], pending: null, repriced: [], addressId: undefined, coupon: undefined, note: '' }); }
export const cartOrdered = () => { version++; set({ lines: [], pending: null, repriced: [], coupon: undefined, note: '' }); };
export const sellable = (lines: Line[]) => lines.filter((l) => l.available);
export const countOf = (lines: Line[]) => sellable(lines).reduce((n, l) => n + l.quantity, 0);
