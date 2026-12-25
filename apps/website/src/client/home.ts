import type { PublicSettingsDto } from '@apna-mart/shared-types';
import { formatPaise } from '@apna-mart/shared-utils';
import { $, h, say } from './dom';
import { list } from './list';

const own = (name: string) => ({ id: `own:${name.toLowerCase()}`, name });

/** Shelf, ready lists and the parchi all show the same saved list. */
export function homeLists() {
  const parchi = $('#parchi');
  if (!parchi) return;
  const example = [...parchi.children], link = $('#parchi-link')!, shelf = [...document.querySelectorAll<HTMLButtonElement>('[data-item]')], ready = [...document.querySelectorAll<HTMLButtonElement>('[data-items]')];
  for (const b of shelf) b.addEventListener('click', () => { const item = own(b.dataset.item!); list.set(item, list.qty(item.id) ? 0 : 1); });
  for (const b of ready) b.addEventListener('click', () => {
    const items = b.dataset.items!.split('|').map(own).filter((i) => !list.qty(i.id));
    items.forEach((i) => list.set(i, 1)); say(items.length ? `${items.length} items written on your list` : 'These are already on your list');
  });
  let before = new Set(list.all().map((i) => i.id));
  list.watch(() => {
    const all = list.all(), last = all.slice(-5);
    parchi.replaceChildren(...(all.length ? last.map((i) => h('li', { class: before.has(i.id) ? undefined : 'new' }, h('span', {}, i.name), h('span', {}, i.qty > 1 ? `x ${i.qty}` : ''))) : example));
    parchi.classList.toggle('real', all.length > 0);
    link.textContent = !all.length ? 'Write your own list' : all.length > last.length ? `Open my list, ${all.length} items` : 'Open my list';
    before = new Set(all.map((i) => i.id));
    for (const b of shelf) b.setAttribute('aria-pressed', String(list.qty(own(b.dataset.item!).id) > 0));
    for (const b of ready) { const done = b.dataset.items!.split('|').every((n) => list.qty(own(n).id)); b.textContent = done ? 'On your list' : 'Add these 4'; b.classList.toggle('done', done); }
  });
}

/** What the store charges and when it is open, straight from the admin panel. */
export function today(s: PublicSettingsDto, hours: string) {
  const box = $('#today');
  if (!box) return;
  const free = s.freeDeliveryThresholdInPaise, fact = (k: string, v: string) => h('div', {}, h('dt', {}, k), h('dd', {}, v));
  box.querySelector('dl')!.replaceChildren(fact('Store', hours),
    fact('Delivery', !s.deliveryChargeInPaise ? 'Free' : free ? `${formatPaise(s.deliveryChargeInPaise)}, free from ${formatPaise(free)}` : formatPaise(s.deliveryChargeInPaise)),
    fact('Smallest order', s.minimumOrderInPaise ? formatPaise(s.minimumOrderInPaise) : 'No minimum'), fact('Payment', 'Cash at your door'));
  box.hidden = false;
}

/** The example order moves on by itself while it is on screen, until someone chooses a step. */
export function journey() {
  const box = $('#journey');
  if (!box) return;
  const steps = [...box.querySelectorAll('button')];
  let timer = 0, chosen = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const show = (n: number) => { box.dataset.stage = String(n); steps.forEach((b, i) => b.setAttribute('aria-pressed', String(i === n))); };
  steps.forEach((b, i) => b.addEventListener('click', () => { chosen = true; clearInterval(timer); show(i); }));
  new IntersectionObserver(([e]) => {
    clearInterval(timer);
    if (e!.isIntersecting && !chosen) timer = window.setInterval(() => show((Number(box.dataset.stage) + 1) % steps.length), 2800);
  }, { threshold: 0.4 }).observe(box);
}
