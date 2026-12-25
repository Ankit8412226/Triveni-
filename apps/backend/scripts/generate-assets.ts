/** Draws every brand and catalog image into /assets. Rerun after editing the drawings: npm run assets */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import * as brand from './art/brand';
import { BANNERS, PRODUCTS, bannerSvg, categorySvg, productSvg } from './art/products';

const ROOT = path.resolve(import.meta.dirname, '../../../assets');
const save = async (file: string, data: string | Buffer) => { const f = path.join(ROOT, file); await mkdir(path.dirname(f), { recursive: true }); await writeFile(f, data); };
const png = (svg: string, w: number, h = w) => sharp(Buffer.from(svg), { density: 144 }).resize(w, h, { fit: 'contain', background: '#0000' }).png().toBuffer();
const webp = (svg: string, w: number) => sharp(Buffer.from(svg)).resize(w).webp({ quality: 86 }).toBuffer();
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** A .ico file holding PNG images, which every current browser accepts. */
function ico(images: { size: number; data: Buffer }[]): Buffer {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, data }, i) => { const p = 6 + 16 * i; head.writeUInt8(size, p); head.writeUInt8(size, p + 1); head.writeUInt16LE(1, p + 4); head.writeUInt16LE(32, p + 6); head.writeUInt32LE(data.length, p + 8); head.writeUInt32LE(offset, p + 12); offset += data.length; });
  return Buffer.concat([head, ...images.map((i) => i.data)]);
}

const jobs: (() => Promise<void>)[] = [
  async () => { await save('brand/logo-horizontal.svg', brand.horizontalLogo()); await save('brand/logo-horizontal.png', await sharp(Buffer.from(brand.horizontalLogo())).png().toBuffer()); },
  async () => { await save('brand/logo-horizontal-white.svg', brand.horizontalLogo(true)); await save('brand/logo-horizontal-white.png', await sharp(Buffer.from(brand.horizontalLogo(true))).png().toBuffer()); },
  async () => { await save('brand/logo-square.svg', brand.squareLogo()); await save('brand/logo-square.png', await png(brand.squareLogo('#FFFFFF'), 1024)); await save('brand/logo-square-green.png', await png(brand.squareLogo(brand.G), 1024)); },
  async () => { await save('brand/mark.svg', brand.markSvg()); await save('brand/mark.png', await png(brand.markSvg(), 512)); },
  async () => { await save('brand/favicon.ico', ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await png(brand.markSvg(), size) }))))); },
  async () => save('brand/splash-screen.png', await sharp(Buffer.from(brand.splashScreen())).png().toBuffer()),
  ...(['customer', 'delivery'] as const).flatMap((k) => [
    // Apple rejects icons with transparency.
    async () => save(`apps/${k}/icon.png`, await sharp(Buffer.from(brand.appIcon(k))).flatten({ background: brand.G }).png().toBuffer()),
    async () => save(`apps/${k}/adaptive-foreground.png`, await png(brand.adaptiveForeground(k), 1024)),
    async () => save(`apps/${k}/splash-icon.png`, await png(brand.splash(), 1024)),
    async () => save(`apps/${k}/notification-icon.png`, await png(brand.notificationIcon(), 96)),
  ]),
  ...Object.keys(BANNERS).map((n) => async () => save(`banners/${n}.webp`, await webp(bannerSvg(n), 1400))),
  ...Object.entries(PRODUCTS).flatMap(([c, { bg, items }]) => [
    async () => save(`categories/${c}.webp`, await webp(categorySvg(c), 600)),
    ...items.map((row) => async () => save(`products/${c}/${slug(row[0])}.webp`, await webp(productSvg(bg, row), 800))),
  ]),
];
let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => { while (next < jobs.length) await jobs[next++]!(); }));
const products = Object.values(PRODUCTS).reduce((n, c) => n + c.items.length, 0);
console.info(`Wrote ${products} product, ${Object.keys(PRODUCTS).length} category and ${Object.keys(BANNERS).length} banner images, plus logos and app icons, to ${ROOT}`);

const card = (src: string, label: string) => `<figure><img loading="lazy" src="${src}" alt=""><figcaption>${label}</figcaption></figure>`;
const section = (title: string, cls: string, cards: string[]) => `<h2>${title}</h2><div class="${cls}">${cards.join('')}</div>`;
await save('preview.html', `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Apna Mart images</title><style>body{font:15px system-ui;margin:0 auto;max-width:1200px;padding:24px;background:#F8FAFC;color:#17251B}figure{margin:0}img{width:100%;border-radius:14px;display:block}figcaption{padding:6px 2px;color:#64748B}div{display:grid;gap:16px}.p{grid-template-columns:repeat(auto-fill,minmax(130px,1fr))}.b{grid-template-columns:repeat(auto-fill,minmax(340px,1fr))}.l{grid-template-columns:repeat(auto-fill,minmax(220px,1fr));align-items:center}</style><h1>Apna Mart images</h1>${
  section('Brand', 'l', [['brand/logo-horizontal.svg', 'Horizontal logo'], ['brand/logo-square.png', 'Square logo'], ['brand/logo-square-green.png', 'Square, green'], ['apps/customer/icon.png', 'Customer app icon'], ['apps/delivery/icon.png', 'Delivery app icon'], ['brand/splash-screen.png', 'Splash screen']].map(([s, l]) => card(s!, l!)))}${
  section('Banners (the app adds the text)', 'b', Object.keys(BANNERS).map((n) => card(`banners/${n}.webp`, n.slice(2).replaceAll('-', ' '))))}${
  section('Categories', 'p', Object.keys(PRODUCTS).map((c) => card(`categories/${c}.webp`, c.replaceAll('-', ' '))))}${
  Object.entries(PRODUCTS).map(([c, { items }]) => section(c.replaceAll('-', ' '), 'p', items.map((r) => card(`products/${c}/${slug(r[0])}.webp`, r[0])))).join('')}</html>`);
