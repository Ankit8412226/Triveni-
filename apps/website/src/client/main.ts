import type { BannerDto, CategoryDto, ProductDto, PublicSettingsDto } from '@apna-mart/shared-types';
import { deliveryChargeFor, formatPaise, isWithinHours, istTimeOfDay } from '@apna-mart/shared-utils';
import { get, live } from './api';
import { $, h, say } from './dom';
import { homeLists, journey, today } from './home';
import { list } from './list';
import { card, open } from './product';
import { shop } from './shop';

const clock = (t: string) => { const [a, b] = t.split(':').map(Number) as [number, number]; return `${a % 12 || 12}${b ? `:${String(b).padStart(2, '0')}` : ''} ${a < 12 ? 'AM' : 'PM'}`; };
const settings = live ? get<PublicSettingsDto>('/settings/public').catch(() => null) : Promise.resolve(null);

list.watch(() => document.querySelectorAll('[data-count]').forEach((el) => { const n = list.all().length; el.textContent = n ? String(n) : ''; }));

/* Open or closed, by the hours set in the admin panel. */
homeLists(); journey();
void settings.then((s) => {
  const el = $('#hours');
  if (!s || !el) return;
  const inHours = isWithinHours(istTimeOfDay(), s.openingTime, s.closingTime);
  const allDay = s.openingTime === s.closingTime;
  el.textContent = !s.acceptingOrders ? 'Store is not taking orders right now' : allDay ? 'Open all day' : inHours ? `Open now, until ${clock(s.closingTime)}` : `Closed now, opens at ${clock(s.openingTime)}`;
  el.classList.toggle('off', !s.acceptingOrders || !inHours); el.hidden = false;
  today(s, el.textContent.replace('Store is not', 'Not'));
});

/* Home: banners, categories and popular items. Each part stays as built when there is nothing live to show. */
async function banners(root: HTMLElement) {
  const rows = await get<BannerDto[]>('/banners');
  if (!rows.length) return;
  const cats = rows.some((b) => b.linkType === 'CATEGORY') ? await get<CategoryDto[]>('/categories') : [];
  const href = (b: BannerDto) => { const c = b.linkType === 'CATEGORY' && cats.find((x) => x.id === b.linkId); return c ? `/shop/?category=${c.slug}` : b.linkType === 'PRODUCT' && b.linkId ? `/shop/?product=${b.linkId}` : null; };
  const track = h('ul', { class: 'track', tabindex: 0, 'aria-label': 'Offers and news' }, ...rows.map((b) => {
    const to = href(b);
    const inside = [h('img', { src: b.imageUrl, alt: '', width: 1400, height: 700 }), h('span', { class: 'words' }, h('strong', {}, b.title), !!b.subtitle && h('span', {}, b.subtitle), !!b.buttonText && !!to && h('span', { class: 'button' }, b.buttonText))];
    return h('li', {}, to ? h('a', { href: to }, ...inside) : h('div', {}, ...inside));
  }));
  const go = (d: number) => track.scrollBy({ left: d * (track.firstElementChild as HTMLElement).offsetWidth, behavior: 'smooth' });
  root.replaceChildren(track, ...(rows.length > 1 ? [h('div', { class: 'arrows' }, h('button', { type: 'button', 'aria-label': 'Previous', onclick: () => go(-1) }, '←'), h('button', { type: 'button', 'aria-label': 'Next', onclick: () => go(1) }, '→'))] : []));
  root.closest('section')!.hidden = false;
}
async function categories(root: HTMLElement) {
  const rows = await get<CategoryDto[]>('/categories');
  if (rows.length) root.replaceChildren(...rows.map((c) => h('li', {}, h('a', { href: `/shop/?category=${c.slug}` }, h('img', { src: c.imageUrl, alt: '', width: 300, height: 300, loading: 'lazy' }), c.name))));
}
async function popular(root: HTMLElement) {
  let rows = await get<ProductDto[]>('/products', { popular: 'true', limit: '10' });
  if (!rows.length) rows = await get<ProductDto[]>('/products', { featured: 'true', limit: '10' });
  if (!rows.length) return;
  root.replaceChildren(...rows.map(card)); root.closest('section')!.hidden = false;
}
if (live) for (const [id, fill] of [['#banners', banners], ['#categories', categories], ['#popular', popular]] as const) { const el = $(id); if (el) fill(el).catch(() => {}); }
const shopRoot = $('#shop-app'); if (shopRoot) void shop(shopRoot, open);

/* Bill estimator on "How to order". */
void settings.then((s) => {
  const box = $('#bill'); if (!s || !box) return;
  const range = box.querySelector('input')!, out = $('#bill-out')!;
  const draw = () => {
    const sub = Number(range.value) * 100, fee = deliveryChargeFor(sub, s), short = s.minimumOrderInPaise - sub, more = s.freeDeliveryThresholdInPaise - sub;
    range.setAttribute('aria-valuetext', formatPaise(sub));
    out.replaceChildren(h('div', {}, h('dt', {}, 'Items'), h('dd', {}, formatPaise(sub))), h('div', {}, h('dt', {}, 'Delivery'), h('dd', {}, fee ? formatPaise(fee) : 'Free')), h('div', { class: 'total' }, h('dt', {}, 'You pay in cash'), h('dd', {}, formatPaise(sub + fee))));
    $('#bill-tip')!.textContent = short > 0 ? `The smallest order is ${formatPaise(s.minimumOrderInPaise)}. Add ${formatPaise(short)} more.` : fee && s.freeDeliveryThresholdInPaise && more > 0 ? `Add ${formatPaise(more)} more for free delivery.` : '';
  };
  range.addEventListener('input', draw); draw(); box.hidden = false;
});

/* My list. */
const mine = $('#my-list');
if (mine) {
  const form = $<HTMLFormElement>('#add-own')!, tools = $('#list-tools')!, total = $('#list-total')!;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = form.querySelector('input')!, name = input.value.trim().replace(/\s+/g, ' ');
    if (!name) return;
    const id = `own:${name.toLowerCase()}`; list.set({ id, name }, list.qty(id) + 1); input.value = ''; input.focus();
  });
  const text = () => `Ghar ka saman:\n${list.all().map((i, n) => `${n + 1}. ${i.name}${i.unit ? ` (${i.unit})` : ''} x ${i.qty}`).join('\n')}`;
  list.watch(() => {
    const rows = list.all(), focus = (document.activeElement as HTMLElement | null)?.getAttribute('aria-label');
    mine.replaceChildren(...rows.map((i) => h('li', {}, h('span', {}, i.name, !!i.unit && h('small', {}, i.unit)),
      h('span', { class: 'qty' }, h('button', { type: 'button', 'aria-label': `One less ${i.name}`, onclick: () => list.set(i, i.qty - 1) }, '−'), h('output', {}, String(i.qty)), h('button', { type: 'button', 'aria-label': `One more ${i.name}`, onclick: () => list.set(i, i.qty + 1) }, '+')),
      h('span', { class: 'sum' }, i.price ? formatPaise(i.price * i.qty) : ''))));
    if (focus) mine.querySelector<HTMLElement>(`[aria-label="${CSS.escape(focus)}"]`)?.focus();
    $('#list-empty')!.hidden = rows.length > 0; tools.hidden = !rows.length;
    const priced = rows.filter((i) => i.price), sum = priced.reduce((n, i) => n + i.price! * i.qty, 0);
    total.textContent = sum ? `About ${formatPaise(sum)}${priced.length < rows.length ? ' for the items with a price' : ''}, before delivery` : '';
  });
  $('#share')!.addEventListener('click', async () => {
    try {
      if (navigator.share) await navigator.share({ text: text() });
      else { await navigator.clipboard.writeText(text()); say('List copied. Paste it anywhere.'); }
    } catch (e) { if ((e as Error).name !== 'AbortError') say('Could not share the list. Try printing it.'); }
  });
  $('#print')!.addEventListener('click', () => print());
  $('#clear')!.addEventListener('click', () => { if (confirm('Remove everything from your list?')) list.clear(); });
}
