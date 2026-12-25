import type { CategoryDto, ProductDto } from '@apna-mart/shared-types';
import { get, live, page } from './api';
import { $, h } from './dom';
import { card } from './product';

/** Catalogue with search, category and sort kept in the address bar, so any view can be shared. */
export async function shop(root: HTMLElement, open: (p: ProductDto) => void) {
  if (!live) return;
  const grid = $('#grid')!, status = $('#shop-status')!, more = $<HTMLButtonElement>('#more')!, search = $<HTMLInputElement>('#q')!, sort = $<HTMLSelectElement>('#sort')!, chips = $('#chips')!;
  const fail = () => { root.hidden = true; $('#shop-offline')!.hidden = false; };
  let cats: CategoryDto[];
  try { cats = await get<CategoryDto[]>('/categories'); } catch { fail(); return; }
  if (!cats.length) return;
  $('#shop-offline')!.hidden = true; root.hidden = false;

  const params = () => new URLSearchParams(location.search);
  let run = 0, next = 1;
  const load = async (reset: boolean) => {
    const mine = ++run, p = params(), cat = cats.find((c) => c.slug === p.get('category'));
    if (reset) { next = 1; grid.replaceChildren(...Array.from({ length: 10 }, () => h('li', { class: 'product wait', 'aria-hidden': true }))); status.textContent = 'Loading products'; }
    more.disabled = true;
    try {
      const r = await page<ProductDto>('/products', { q: p.get('q') ?? undefined, categoryId: cat?.id, sort: p.get('sort') ?? undefined, page: String(next), limit: '24' });
      if (mine !== run) return;
      if (reset) grid.replaceChildren();
      grid.append(...r.data.map(card));
      const { total, totalPages } = r.pagination;
      status.textContent = total ? `${total} ${total === 1 ? 'product' : 'products'}${cat ? ` in ${cat.name}` : ''}` : 'Nothing found. Try another word, in Hindi or English.';
      more.hidden = next >= totalPages; next++;
    } catch {
      if (mine !== run) return;
      if (reset) grid.replaceChildren();
      status.replaceChildren('The products did not load. ', h('button', { type: 'button', class: 'link', onclick: () => void load(reset) }, 'Try again'));
    } finally { more.disabled = false; }
  };
  const draw = () => {
    const p = params(), now = p.get('category');
    if (document.activeElement !== search) search.value = p.get('q') ?? '';
    sort.value = p.get('sort') ?? ''; if (sort.selectedIndex < 0) sort.value = '';
    chips.replaceChildren(...[{ slug: '', name: 'All' }, ...cats].map((c) => h('button', { type: 'button', 'aria-pressed': String((now ?? '') === c.slug), onclick: () => set('category', c.slug, true) }, c.name)));
    chips.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    void load(true);
  };
  const set = (k: string, v: string, push = false) => { const p = params(); if (v) p.set(k, v); else p.delete(k); p.delete('product'); history[push ? 'pushState' : 'replaceState'](null, '', p.size ? `?${p}` : location.pathname); draw(); };
  let timer = 0;
  search.addEventListener('input', () => { clearTimeout(timer); timer = window.setTimeout(() => set('q', search.value.trim()), 300); });
  sort.addEventListener('change', () => set('sort', sort.value));
  more.addEventListener('click', () => void load(false));
  addEventListener('popstate', draw);
  draw();
  const id = params().get('product');
  if (id) get<ProductDto>(`/products/${encodeURIComponent(id)}`).then(open, () => {});
}
