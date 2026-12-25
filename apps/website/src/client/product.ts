import type { ProductDto } from '@apna-mart/shared-types';
import { formatPaise, formatUnit } from '@apna-mart/shared-utils';
import { $, h, say } from './dom';
import { list, type Item } from './list';

export const toItem = (p: ProductDto): Omit<Item, 'qty'> => ({ id: p.id, name: p.name, unit: formatUnit(p.unitValue, p.unit), price: p.priceInPaise, image: p.imageUrl });

/** Add button that turns into a quantity stepper and stays in step with the list everywhere on the page. */
export function stepper(item: Omit<Item, 'qty'>) {
  const box = h('div', { class: 'stepper' });
  let shown = -1;
  const draw = () => {
    const n = list.qty(item.id);
    if (n === shown) return;
    const focused = box.contains(document.activeElement);
    shown = n;
    box.replaceChildren(...(n ? [
      h('button', { type: 'button', 'aria-label': `One less ${item.name}`, onclick: () => list.set(item, n - 1) }, '−'),
      h('output', {}, String(n)),
      h('button', { type: 'button', 'aria-label': `One more ${item.name}`, onclick: () => list.set(item, n + 1) }, '+'),
    ] : [h('button', { type: 'button', class: 'add', 'aria-label': `Add ${item.name} to my list`, onclick: () => { list.set(item, 1); say(`${item.name} added to your list`); } }, 'Add to list')]));
    if (focused) box.querySelector<HTMLButtonElement>('button:last-child')?.focus();
  };
  list.watch(draw);
  return box;
}

export function card(p: ProductDto) {
  return h('li', { class: 'product' },
    h('button', { type: 'button', class: 'open', onclick: () => open(p) },
      h('img', { src: p.imageUrl, alt: '', width: 300, height: 300, loading: 'lazy' }), h('span', { class: 'name' }, p.name)),
    h('p', { class: 'price' }, h('b', {}, formatPaise(p.priceInPaise)), ` / ${formatUnit(p.unitValue, p.unit)}`), stepper(toItem(p)));
}

export function open(p: ProductDto) {
  const box = $<HTMLDialogElement>('#product')!;
  box.replaceChildren(
    h('form', { method: 'dialog' }, h('button', { class: 'close', 'aria-label': 'Close' }, '×')),
    h('img', { src: p.imageUrl, alt: '', width: 420, height: 420 }),
    h('div', {}, h('h2', {}, p.name), h('p', { class: 'price' }, h('b', {}, formatPaise(p.priceInPaise)), ` / ${formatUnit(p.unitValue, p.unit)}`),
      !!p.description && h('p', {}, p.description), stepper(toItem(p)), h('p', { class: 'note' }, 'The picture is an illustration. The price may change before you order.')));
  box.showModal();
}
