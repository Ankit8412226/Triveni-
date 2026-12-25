import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import * as fontkit from 'fontkit';

const dir = path.join(path.dirname(createRequire(import.meta.url).resolve('@fontsource/poppins/package.json')), 'files');
const load = (w: number, style = 'normal') => fontkit.create(readFileSync(path.join(dir, `poppins-latin-${w}-${style}.woff2`))) as fontkit.Font;
const FONTS = { 700: load(700), 500: load(500) };
export const G = '#15803D', D = '#14532D', L = '#DCFCE7', Y = '#FFB703';

/** Lettering as vector outlines, so the logo looks the same on every device. */
export function lettering(text: string, x: number, y: number, size: number, fill: string, weight: 500 | 700 = 700, tracking = 0) {
  const font = FONTS[weight];
  const k = size / font.unitsPerEm;
  let cx = x;
  const run = font.layout(text);
  const paths = run.glyphs.map((g, i) => {
    const p = `<path transform="translate(${cx.toFixed(2)} ${y}) scale(${k.toFixed(5)} ${(-k).toFixed(5)})" d="${g.path.toSVG()}"/>`;
    cx += run.positions[i]!.xAdvance * k + tracking;
    return p;
  });
  return { svg: `<g fill="${fill}">${paths.join('')}</g>`, width: cx - x - tracking };
}

/** The mark: a basket whose groceries rise out of it, with a leaf as the highlight. Drawn in a 512 box. */
export function mark(mode: 'color' | 'white' | 'mono' = 'color') {
  const c = mode === 'color' ? { basket: G, rim: D, slot: '#fff', leaf: '#22C55E', vein: '#fff', fruit: Y, tomato: '#EF4444', loaf: '#E9A15B', handle: D }
    : mode === 'white' ? { basket: '#fff', rim: '#fff', slot: G, leaf: '#86EFAC', vein: G, fruit: Y, tomato: '#F87171', loaf: '#FCD9A8', handle: '#fff' } : null;
  if (!c) {
    // Android tints notification icons, so only the silhouette matters: white shapes with cut-outs.
    return `<path fill="#fff" fill-rule="evenodd" d="M72 232h368c16 0 27 14 24 30l-32 152c-5 24-25 40-49 40H129c-24 0-44-16-49-40L48 262c-3-16 8-30 24-30zM170 290c-10 0-17 8-16 18l8 80c1 9 9 16 18 15s16-9 15-18l-8-80c-1-9-8-15-17-15zm86 0c-9 0-17 8-17 17v80c0 9 8 17 17 17s17-8 17-17v-80c0-9-8-17-17-17zm86 0c-9 0-16 6-17 15l-8 80c-1 9 6 17 15 18s17-6 18-15l8-80c1-10-6-18-16-18z"/><path fill="#fff" d="M256 206C190 160 196 86 268 44c62 44 62 116 6 162z"/><circle fill="#fff" cx="148" cy="164" r="44"/><circle fill="#fff" cx="370" cy="164" r="44"/>`;
  }
  return `
  <path d="M112 236C112 128 176 70 256 70s144 58 144 166" fill="none" stroke="${c.handle}" stroke-width="22" stroke-linecap="round"/>
  <circle cx="166" cy="196" r="52" fill="${c.tomato}"/><path d="M166 150c-8-10-20-10-26-6 8 2 12 8 16 14 4-6 12-10 26-8-4-6-10-6-16 0z" fill="${mode === 'color' ? G : '#86EFAC'}"/>
  <rect x="300" y="112" width="66" height="140" rx="30" transform="rotate(16 333 182)" fill="${c.loaf}"/>
  <g transform="rotate(16 333 182)" stroke="#fff" stroke-opacity=".75" stroke-width="8" stroke-linecap="round"><path d="M318 146l28-10M318 174l28-10M318 202l28-10"/></g>
  <circle cx="374" cy="214" r="38" fill="${c.fruit}"/>
  <path d="M248 246C176 196 182 106 262 56c74 54 74 142 0 190z" fill="${c.leaf}"/><path d="M256 240C250 180 252 130 262 88M253 190l-28-26M254 166l30-28" fill="none" stroke="${c.vein}" stroke-width="8" stroke-linecap="round"/>
  <path d="M78 262h356l-30 150c-5 25-26 42-51 42H159c-25 0-46-17-51-42z" fill="${c.basket}"/>
  <rect x="52" y="230" width="408" height="50" rx="25" fill="${c.rim}"/>
  <g stroke="${c.slot}" stroke-width="22" stroke-linecap="round"><path d="M180 326l8 72M256 326v72M332 326l-8 72"/></g>`;
}
const svg = (w: number, h: number, body: string, attrs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" ${attrs}>${body}</svg>`;
const at = (x: number, y: number, size: number, inner: string) => `<g transform="translate(${x} ${y}) scale(${size / 512})">${inner}</g>`;

export function horizontalLogo(light = false) {
  const name = lettering('Apna Mart', 390, 208, 150, light ? '#fff' : D, 700, -2);
  const by = lettering('By Triveni Enterprises', 396, 300, 50, light ? L : G, 500, 1);
  const w = Math.ceil(390 + Math.max(name.width, by.width) + 30);
  return svg(w, 380, at(14, 6, 366, mark(light ? 'white' : 'color')) + name.svg + by.svg, 'role="img" aria-label="Apna Mart by Triveni Enterprises"');
}
export function squareLogo(background?: string) {
  const light = background === G;
  const centre = (t: string, y: number, s: number, f: string, w: 500 | 700) => { const m = lettering(t, 0, 0, s, f, w).width; return lettering(t, (1024 - m) / 2, y, s, f, w).svg; };
  return svg(1024, 1024, (background ? `<rect width="1024" height="1024" fill="${background}"/>` : '') + at(232, 110, 560, mark(light ? 'white' : 'color')) + centre('Apna Mart', 800, 150, light ? '#fff' : D, 700) + centre('By Triveni Enterprises', 904, 54, light ? L : G, 500));
}
const gradient = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#1A9A4A"/><stop offset="1" stop-color="${D}"/></linearGradient></defs>`;
/** The delivery app swaps in a yellow field so the two icons are never confused on one phone. */
export const appIcon = (kind: 'customer' | 'delivery') => svg(1024, 1024, `${gradient}<rect width="1024" height="1024" fill="${kind === 'customer' ? 'url(#g)' : Y}"/>${at(172, 158, 680, mark(kind === 'customer' ? 'white' : 'color'))}`);
/** Android crops the outer third, so the mark stays inside the safe circle. */
export const adaptiveForeground = (kind: 'customer' | 'delivery') => svg(1024, 1024, at(262, 252, 500, mark(kind === 'customer' ? 'white' : 'color')));
export const notificationIcon = () => svg(96, 96, at(4, 4, 88, mark('mono')));
export const splash = () => svg(1024, 1024, at(192, 180, 640, mark('white')));
export const splashScreen = () => {
  const centre = (t: string, y: number, s: number, f: string, w: 500 | 700) => { const m = lettering(t, 0, 0, s, f, w).width; return lettering(t, (1242 - m) / 2, y, s, f, w).svg; };
  return svg(1242, 2688, `${gradient}<rect width="1242" height="2688" fill="url(#g)"/><circle cx="1180" cy="240" r="420" fill="#fff" opacity=".05"/><circle cx="60" cy="2420" r="520" fill="#fff" opacity=".05"/>${at(361, 900, 520, mark('white'))}${centre('Apna Mart', 1580, 170, '#fff', 700)}${centre('By Triveni Enterprises', 1670, 58, L, 500)}${centre('Ghar Ka Har Saman, Ab Ghar Tak.', 2480, 50, Y, 500)}`);
};
export const markSvg = () => svg(512, 512, mark());
