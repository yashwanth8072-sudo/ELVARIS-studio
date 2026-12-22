// A file system for the phone. The studio's own code reads and writes small files at once, as it does on a computer; every
// change is also kept in the browser's database, so nothing is lost when the app closes. Large files (voice model, sound,
// finished videos) stay out of memory: only their name and size are known here, and putBlob/getBlob move their contents.
import { Buffer } from 'buffer';

const norm = (p) => { const out = []; for (const s of String(p).split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); } return '/' + out.join('/'); };
const parent = (p) => p.slice(0, p.lastIndexOf('/')) || '/';
const files = new Map(), dirs = new Set(['/']);           // path → { size, mtimeMs, data } or { size, mtimeMs, key } for large files
const fail = (code, p) => Object.assign(new Error(`${code}: ${p}`), { code, syscall: 'open', path: p });
const need = (p) => { const f = files.get(p); if (!f) throw fail('ENOENT', p); return f; };

// ── keeping it ──
let db = null, dirty = new Set(), due = false, last = Promise.resolve(), onError = () => {};
const done = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const finished = (t) => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error || new Error('The phone could not save this.')); });
export async function openDisk(name = 'elvaris', { load = true, onProblem } = {}) {
  if (onProblem) onError = onProblem; const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { for (const s of ['files', 'big']) r.result.createObjectStore(s); }; db = await done(r); if (!load) return;
  const t = db.transaction('files'), s = t.objectStore('files'), [keys, values] = await Promise.all([done(s.getAllKeys()), done(s.getAll())]); keys.forEach((k, i) => { const v = values[i]; if (v.dir) dirs.add(k); else { files.set(k, v); mkdir(parent(k)); } });
  // large files whose entry disappeared (the app closed in the middle of something) are cleared away
  const used = new Set([...files.values()].map((f) => f.key).filter(Boolean)), t2 = db.transaction('big', 'readwrite'), b = t2.objectStore('big'); for (const k of await done(b.getAllKeys())) if (!used.has(k) && !String(k).startsWith('part:')) b.delete(k); await finished(t2);
}
function touch(p) { if (p.startsWith('/app/')) return; dirty.add(p); if (!due && db) { due = true; queueMicrotask(flush); } }
function flush() { due = false; if (!db || !dirty.size) return last; const list = [...dirty]; dirty = new Set(); last = last.then(async () => { const t = db.transaction('files', 'readwrite'), s = t.objectStore('files'); for (const p of list) { const f = files.get(p); if (f) s.put(f, p); else if (dirs.has(p)) s.put({ dir: true }, p); else s.delete(p); } await finished(t); }).catch((e) => onError(e)); return last; }
/** everything written so far is safe once this resolves */
export const settled = async () => { flush(); await last; };
const dropBig = (key) => { if (!key || !db || [...files.values()].some((f) => f.key === key)) return; try { db.transaction('big', 'readwrite').objectStore('big').delete(key); } catch { /* gone with the next start */ } };

// ── large files ──
let seq = 0; const fresh = () => `${Date.now().toString(36)}-${(seq++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
export async function putBlob(p, blob) { p = norm(p); const key = fresh(), t = db.transaction('big', 'readwrite'); t.objectStore('big').put(blob, key); await finished(t); const old = files.get(p)?.key; mkdir(parent(p)); files.set(p, { size: blob.size, mtimeMs: Date.now(), key }); touch(p); dropBig(old); await settled(); }
export async function getBlob(p, type = '') { p = norm(p); const f = need(p); if (!f.key) return new Blob([f.data], { type }); const b = await done(db.transaction('big').objectStore('big').get(f.key)); if (!b) { files.delete(p); touch(p); throw fail('ENOENT', p); } return type && b.type !== type ? b.slice(0, b.size, type) : b; }
/** pieces of a download that is still going on */
export const parts = { async keys(prefix) { return (await done(db.transaction('big').objectStore('big').getAllKeys())).filter((k) => String(k).startsWith(`part:${prefix}:`)); }, get: (prefix, i) => done(db.transaction('big').objectStore('big').get(`part:${prefix}:${i}`)), async put(prefix, i, blob) { const t = db.transaction('big', 'readwrite'); t.objectStore('big').put(blob, `part:${prefix}:${i}`); await finished(t); }, async clear(prefix) { const keys = await this.keys(prefix), t = db.transaction('big', 'readwrite'); for (const k of keys) t.objectStore('big').delete(k); await finished(t); } };
/** a file another thread has saved: tell this one about it */
export const adopt = (p, entry) => { p = norm(p); mkdir(parent(p)); files.set(p, entry); touch(p); }, entryOf = (p) => files.get(norm(p));
/** keep a copy in this thread's memory only, for code that reads it at once */
export const hold = (p, data) => { files.set(norm(p), { size: data.length, mtimeMs: 0, data }); };
let space = 999 * 2 ** 30; export async function measure() { try { const e = await navigator.storage.estimate(); space = Math.max(0, e.quota - e.usage); return e; } catch { return null; } }

// ── what the studio's code calls ──
function mkdir(p) { for (p = norm(p); p !== '/' && !dirs.has(p); p = parent(p)) { dirs.add(p); touch(p); } }
const bytesOf = (v) => (typeof v === 'string' ? new TextEncoder().encode(v) : new Uint8Array(v.buffer ? v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) : v));
export const existsSync = (p) => { p = norm(p); return files.has(p) || dirs.has(p); };
export function statSync(p) { p = norm(p); const f = files.get(p); if (f) return { size: f.size, mtimeMs: f.mtimeMs, isFile: () => true, isDirectory: () => false }; if (dirs.has(p)) return { size: 0, mtimeMs: 0, isFile: () => false, isDirectory: () => true }; throw fail('ENOENT', p); }
export function readFileSync(p, how) { p = norm(p); const f = need(p); if (f.key) throw new Error(`${p} is too large to be read at once.`); return how ? new TextDecoder().decode(f.data) : Buffer.from(f.data.buffer, f.data.byteOffset, f.data.byteLength); }
export function writeFileSync(p, v) { p = norm(p); if (!dirs.has(parent(p))) throw fail('ENOENT', p); const data = bytesOf(v), old = files.get(p)?.key; files.set(p, { size: data.length, mtimeMs: Date.now(), data }); touch(p); dropBig(old); }
export const mkdirSync = (p) => mkdir(p);
export function readdirSync(p, { withFileTypes } = {}) { p = norm(p); if (!dirs.has(p)) throw fail('ENOENT', p); const pre = p === '/' ? '/' : p + '/', seen = new Map(); for (const [set, dir] of [[dirs, true], [files.keys(), false]]) for (const k of set) if (k.startsWith(pre) && k.length > pre.length && !k.slice(pre.length).includes('/')) seen.set(k.slice(pre.length), dir); const names = [...seen.keys()].sort(); return withFileTypes ? names.map((name) => ({ name, isDirectory: () => seen.get(name), isFile: () => !seen.get(name) })) : names; }
export function renameSync(a, b) { a = norm(a); b = norm(b); const f = files.get(a); if (f) { const old = files.get(b)?.key; files.delete(a); files.set(b, f); mkdir(parent(b)); touch(a); touch(b); if (old !== f.key) dropBig(old); return; } if (!dirs.has(a)) throw fail('ENOENT', a); mkdir(b); for (const [k, v] of [...files]) if (k.startsWith(a + '/')) { files.delete(k); files.set(b + k.slice(a.length), v); touch(k); touch(b + k.slice(a.length)); } for (const d of [...dirs]) if (d === a || d.startsWith(a + '/')) { dirs.delete(d); touch(d); mkdir(b + d.slice(a.length)); } }
export function copyFileSync(a, b) { a = norm(a); b = norm(b); const f = need(a), old = files.get(b)?.key; files.set(b, { ...f, mtimeMs: Date.now() }); mkdir(parent(b)); touch(b); if (old !== f.key) dropBig(old); }
export function rmSync(p, { recursive, force } = {}) { p = norm(p); const f = files.get(p); if (f) { files.delete(p); touch(p); dropBig(f.key); return; } if (!dirs.has(p)) { if (force) return; throw fail('ENOENT', p); } if (!recursive) throw fail('EISDIR', p); for (const [k, v] of [...files]) if (k.startsWith(p + '/')) { files.delete(k); touch(k); dropBig(v.key); } for (const d of [...dirs]) if (d === p || d.startsWith(p + '/')) { dirs.delete(d); touch(d); } }
export const rm = (p, o, cb) => { rmSync(p, o); cb?.(null); };
export const statfsSync = () => ({ bavail: space, bsize: 1 }), chmodSync = () => {}, accessSync = (p) => { if (!existsSync(p)) throw fail('ENOENT', p); }, constants = { W_OK: 2 };
export default { existsSync, statSync, readFileSync, writeFileSync, mkdirSync, readdirSync, renameSync, copyFileSync, rmSync, rm, statfsSync, chmodSync, accessSync, constants };
