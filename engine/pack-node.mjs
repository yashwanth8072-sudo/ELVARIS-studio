// Reads single illustrations out of assets/objects/objects.bin (Microsoft Fluent Emoji, MIT) and our own additions in extra/.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '../assets/objects');
let index, fd;
export function objectIndex() { if (index) return index; index = JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8')); for (const [n, t] of Object.entries(JSON.parse(fs.readFileSync(path.join(DIR, 'extra/extra.json'), 'utf8')))) index[n] = { x: 1, t }; return index; }
export function objectSVG(name) {
  const r = Object.hasOwn(objectIndex(), name) ? objectIndex()[name] : null; if (!r) return null; if (r.x) return fs.readFileSync(path.join(DIR, 'extra', name + '.svg'), 'utf8');
  fd ??= fs.openSync(path.join(DIR, 'objects.bin'), 'r');
  const b = Buffer.alloc(r.l); fs.readSync(fd, b, 0, r.l, r.o);
  return zlib.brotliDecompressSync(b).toString('utf8');
}
