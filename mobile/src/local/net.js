// The voice download (inside the voice worker): in pieces, so a lost connection or a closed app continues where it stopped.
import { getBlob, parts, putBlob, entryOf, hold } from '../shim/fs.js';
const PIECE = 6 * 2 ** 20, nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function piece(url, a, b, tries = 5) { let last; for (let n = 0; n < tries; n++) try { const r = await fetch(url, { headers: { Range: `bytes=${a}-${b}` } }); if (!r.ok) throw new Error(`fetch failed (${r.status})`); let v = await r.blob(); if (r.status === 200 && v.size > b - a + 1) v = v.slice(a, b + 1); if (v.size !== b - a + 1) throw new Error('fetch failed: connection dropped'); return v; } catch (e) { last = e; await nap(1200 * (n + 1)); } throw new Error(`network: ${last.message}`); }
export async function download(url, file, { onProgress, minBytes = 1 } = {}) {
  const e = entryOf(file); if (e && e.size >= minBytes) return ready(file); const n = Math.ceil(minBytes / PIECE), have = new Set((await parts.keys(file)).map((k) => Number(String(k).split(':').at(-1)))); let got = have.size * PIECE; const todo = [...Array(n).keys()].filter((i) => !have.has(i));
  await Promise.all([0, 1, 2].map(async () => { while (todo.length) { const i = todo.shift(), b = await piece(url, i * PIECE, Math.min(minBytes, (i + 1) * PIECE) - 1); await parts.put(file, i, b); got += b.size; onProgress?.(Math.min(minBytes, got)); } })); const all = []; for (let i = 0; i < n; i++) all.push(await parts.get(file, i)); await putBlob(file, new Blob(all)); await parts.clear(file); self.postMessage({ saved: file, entry: entryOf(file) }); return ready(file);
}
/** the voices themselves are small; they are read at once, so they are held in the worker's memory */
async function ready(file) { if (file.endsWith('.bin') && entryOf(file)?.key) hold(file, new Uint8Array(await (await getBlob(file)).arrayBuffer())); return file; }
