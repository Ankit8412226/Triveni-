/** Builds the static website into dist/. With --publish it refuses to build while business details are missing. */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { build } from 'esbuild';
import sharp from 'sharp';
import { pictures } from './src/home.mjs';
import { pages } from './src/pages.mjs';
import { layout } from './src/layout.mjs';

const here = import.meta.dirname, dist = process.env.SITE_DIST ?? path.join(here, 'dist'), assets = path.join(here, '../../assets');
const config = JSON.parse(readFileSync(path.join(here, 'site.config.json'), 'utf8'));
const publish = process.argv.includes('--publish');

const REQUIRED = { domain: 'domain, like apnamart.in', legalName: 'legal name, exactly as on the GST certificate', address: 'address, exactly as on the GST certificate', phone: '10-digit business phone', email: 'business email' };
const missing = Object.keys(REQUIRED).filter((k) => !config[k]);
if (publish && missing.length) {
  console.error('Not ready to publish. Fill these in apps/website/site.config.json:');
  missing.forEach((k) => console.error(`  ${k}: ${REQUIRED[k]}`));
  process.exit(1);
}
// Sample details make the preview look complete. They are never read when publishing.
if (!publish) for (const [k, v] of Object.entries(JSON.parse(readFileSync(path.join(here, 'site.preview.json'), 'utf8')))) config[k] ||= v;
for (const k of ['phone', 'whatsapp']) if (config[k] && !/^[6-9]\d{9}$/.test(config[k])) { console.error(`${k} must be a 10-digit mobile number without +91 or spaces`); process.exit(1); }
// Previews read the local backend. A published site without apiUrl simply has no live prices.
const apiUrl = (process.env.SITE_API_URL ?? (config.apiUrl || (publish ? '' : 'http://localhost:8000'))).replace(/\/$/, '');
if (publish && apiUrl && !apiUrl.startsWith('https://')) { console.error('apiUrl must start with https://'); process.exit(1); }
if (config.domain && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(config.domain)) { console.error('domain must look like apnamart.in, without https://'); process.exit(1); }

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const site = Object.fromEntries(Object.entries(config).map(([k, v]) => [k, esc(v)]));
/** A value, or a visible reminder in the preview. Published builds never contain one. */
site.show = (k, label) => site[k] || `<mark>[${label}]</mark>`;

rmSync(dist, { recursive: true, force: true });
mkdirSync(path.join(dist, 'fonts'), { recursive: true });
const font = createRequire(import.meta.url).resolve;
for (const w of [400, 500, 600, 700]) cpSync(font(`@fontsource/poppins/files/poppins-latin-${w}-normal.woff2`), path.join(dist, `fonts/poppins-${w}.woff2`));
for (const s of ['latin', 'devanagari']) cpSync(font(`@fontsource/kalam/files/kalam-${s}-400-normal.woff2`), path.join(dist, `fonts/kalam-${s}.woff2`));
cpSync(path.join(assets, 'categories'), path.join(dist, 'categories'), { recursive: true });
for (const f of ['logo-horizontal.svg', 'logo-horizontal-white.svg', 'mark.svg', 'favicon.ico']) cpSync(path.join(assets, 'brand', f), path.join(dist, f));
cpSync(path.join(here, 'src/style.css'), path.join(dist, 'style.css'));
mkdirSync(path.join(dist, 'items'));
await Promise.all(pictures.map((p) => sharp(path.join(assets, `products/${p}.webp`)).resize(240, 240).webp({ quality: 82 }).toFile(path.join(dist, 'items', `${path.basename(p)}.webp`))));
const photo = (from, to, width) => sharp(from).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 78 }).toFile(path.join(dist, to));
const own = path.join(here, 'photos/store.jpg'), shop = existsSync(own) ? own : publish ? path.join(assets, 'banners/5-neighbourhood-store.webp') : path.join(here, 'photos/sample-shop.jpg');
await Promise.all([photo(shop, 'store.webp', 1200), photo(path.join(here, 'photos/dal-jars.jpg'), 'dal-jars.webp', 2000), photo(path.join(here, 'photos/masala.jpg'), 'masala.webp', 900)]);
await build({ entryPoints: [path.join(here, 'src/client/main.ts')], outfile: path.join(dist, 'main.js'), bundle: true, minify: true, format: 'esm', target: 'es2022', define: { API_URL: JSON.stringify(apiUrl) }, logLevel: 'warning' });
await sharp(path.join(assets, 'brand/logo-square.png')).resize(180, 180).png().toFile(path.join(dist, 'apple-touch-icon.png'));
await sharp(path.join(assets, 'brand/logo-horizontal.png')).resize(900, 420, { fit: 'contain', background: '#ffffff' }).extend({ top: 105, bottom: 105, left: 150, right: 150, background: '#ffffff' }).flatten({ background: '#ffffff' }).jpeg({ quality: 88 }).toFile(path.join(dist, 'share.jpg'));

for (const p of pages(site)) {
  const dir = p.path === '/404' ? dist : path.join(dist, p.path);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, p.path === '/404' ? '404.html' : 'index.html'), layout(site, p));
}
if (config.domain) {
  const urls = pages(site).filter((p) => p.path !== '/404').map((p) => `<url><loc>https://${config.domain}${p.path}</loc></url>`).join('');
  writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>\n`);
}
writeFileSync(path.join(dist, 'robots.txt'), publish ? `User-agent: *\nAllow: /\nSitemap: https://${config.domain}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n');
if (publish && !existsSync(own)) console.info('Tip: add photos/store.jpg to show the real store instead of the drawing.');
console.info(publish ? 'Website ready in apps/website/dist' : `Preview built.${missing.length ? ` Sample or missing details: ${missing.join(', ')}` : ''}`);
