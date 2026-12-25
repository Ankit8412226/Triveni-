/** Checks the built preview: every internal link, anchor and file exists. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname, dist = path.join(here, 'dist');
execFileSync(process.execPath, ['build.mjs'], { cwd: here, stdio: 'inherit' });
const html = readdirSync(dist, { recursive: true }).filter((f) => f.endsWith('.html'));
let n = 0;
for (const f of html) for (const [, url] of readFileSync(path.join(dist, f), 'utf8').matchAll(/(?:href|src)="([/#][^"]*)"/g)) {
  const [p, id] = url.split('#').map((x) => x.split('?')[0]);
  const file = !p ? path.join(dist, f) : path.join(dist, p.endsWith('/') ? `${p}index.html` : p);
  assert.ok(existsSync(file), `${f} links to missing ${url}`);
  if (id) assert.ok(readFileSync(file, 'utf8').includes(`id="${id}"`), `${f} links to missing ${url}`);
  n++;
}
assert.equal(html.length, 12);
console.info(`Website check passed: ${html.length} pages, ${n} links and files`);
