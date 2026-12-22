// A small web server to try the app on this computer: http://localhost:4848
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DIST = path.resolve(process.env.ELVARIS_DIST || path.join(path.dirname(fileURLToPath(import.meta.url)), '../dist')), TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', ttf: 'font/ttf', wasm: 'application/wasm', webmanifest: 'application/manifest+json' };
export const serve = (port = 4848, { isolated = true } = {}) => new Promise((ok) => { const s = http.createServer((q, r) => { const f = path.join(DIST, path.posix.normalize('/' + decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/\/$/, '/index.html')); if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[path.extname(f).slice(1)] || 'application/octet-stream', 'cache-control': 'no-cache', ...(isolated ? { 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' } : {}) }); fs.createReadStream(f).pipe(r); }).listen(port, () => ok({ url: `http://localhost:${s.address().port}/`, close: () => s.close() })); });
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log((await serve(Number(process.env.PORT) || 4848)).url);
