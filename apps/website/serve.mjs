/** Local preview only. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.env.SITE_DIST ?? path.join(import.meta.dirname, 'dist'), port = Number(process.env.PORT ?? 4000);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.xml': 'application/xml', '.txt': 'text/plain', '.js': 'text/javascript' };
createServer(async (req, res) => {
  const send = (code, file, body) => res.writeHead(code, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream' }).end(body);
  try {
    const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(root, url);
    if (!file.startsWith(root)) throw new Error('outside');
    if (!path.extname(file)) file = path.join(file, 'index.html');
    send(200, file, await readFile(file));
  } catch { send(404, '404.html', await readFile(path.join(root, '404.html'))); }
}).listen(port, '127.0.0.1', () => console.info(`Website preview: http://localhost:${port}`));
