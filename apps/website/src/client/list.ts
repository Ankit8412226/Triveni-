/** The customer's own shopping list, kept only in their browser. */
export interface Item { id: string; name: string; unit?: string; qty: number; price?: number; image?: string }
const KEY = 'apna-mart-list', MAX = 100;

function read(): Item[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((i): i is Item => typeof i?.id === 'string' && typeof i.name === 'string' && Number.isInteger(i.qty) && i.qty > 0) : [];
  } catch { return []; }
}
let items = read();
const watchers = new Set<() => void>();
const changed = () => { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* private mode: keep it for this page only */ } watchers.forEach((f) => f()); };
addEventListener('storage', (e) => { if (e.key === KEY) { items = read(); watchers.forEach((f) => f()); } });

export const list = {
  all: () => items,
  qty: (id: string) => items.find((i) => i.id === id)?.qty ?? 0,
  set(item: Omit<Item, 'qty'>, qty: number) {
    const n = Math.min(99, Math.max(0, qty)), at = items.findIndex((i) => i.id === item.id);
    if (!n) items = items.filter((i) => i.id !== item.id);
    else if (at >= 0) items = items.with(at, { ...items[at]!, ...item, qty: n });
    else if (items.length < MAX) items = [...items, { ...item, qty: n }];
    changed();
  },
  clear() { items = []; changed(); },
  watch(f: () => void) { watchers.add(f); f(); },
};
