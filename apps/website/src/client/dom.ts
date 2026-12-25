type Child = Node | string | false | undefined | null;
/** Builds elements from text and nodes only, so store data can never inject markup. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  el.append(...children.filter((c): c is Node | string => c !== false && c !== undefined && c !== null));
  return el;
}
export const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s);
export function say(text: string) {
  const box = $('#say')!;
  box.textContent = text; box.classList.add('on');
  clearTimeout(Number(box.dataset.t)); box.dataset.t = String(setTimeout(() => box.classList.remove('on'), 2600));
}
