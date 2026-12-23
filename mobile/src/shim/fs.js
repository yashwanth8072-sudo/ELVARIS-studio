// A file system for the phone. The studio's own code reads and writes small files at once, as it does on a computer; every
// change is also kept in the browser's database, so nothing is lost when the app closes. Large files (voice model, sound,
// finished videos) stay out of memory: only their name and size are known here, and putBlob/getBlob move their contents.
import { Buffer } from 'buffer';

const norm = (p) => { const out = []; for (const s of String(p).split('/')) { if (!s || s === '.') continue; if (s === '..') out.pop(); else out.push(s); } return '/' + out.join('/'); };
const parent = (p) => p.slice(0, p.lastIndexOf('/')) || '/';
const files = new Map(), dirs = new Set(['/']);           // path → { size, mtimeMs, data }; for large files { size, mtimeMs, key }, or keys when they are kept in pieces
const fail = (code, p) => Object.assign(new Error(`${code}: ${p}`), { code, syscall: 'open', path: p });
const keysOf = (f) => f?.keys || (f?.key ? [f.key] : []), used = () => new Set([...files.values()].flatMap(keysOf));
const need = (p) => { const f = files.get(p); if (!f) throw fail('ENOENT', p); return f; };

// ── keeping it ──
let db = null, dirty = new Set(), due = false, last = Promise.resolve(), onError = () => {};
const done = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const finished = (t) => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error || new Error('The phone could not save this.')); });
export async function openDisk(name = 'elvaris', { load = true, onProblem } = {}) {
  if (onProblem) onError = onProblem; const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { for (const s of ['files', 'big']) r.result.createObjectStore(s); }; db = await done(r); if (!load) return;
  const t = db.transaction('files'), s = t.objectStore('files'), [keys, values] = await Promise.all([done(s.getAllKeys()), done(s.getAll())]); keys.forEach((k, i) => { const v = values[i]; if (v.dir) dirs.add(k); else { files.set(k, v); mkdir(parent(k)); } });
  // large files whose entry disappeared (the app closed in the middle of something) are cleared away
  const kept = used(), t2 = db.transaction('big', 'readwrite'), b = t2.objectStore('big'); for (const k of await done(b.getAllKeys())) if (!kept.has(k) && !String(k).startsWith('part:')) b.delete(k); await finished(t2);
}
function touch(p) { if (p.startsWith('/app/')) return; dirty.add(p); if (!due && db) { due = true; queueMicrotask(flush); } }
function flush() { due = false; if (!db || !dirty.size) return last; const list = [...dirty]; dirty = new Set(); last = last.then(async () => { const t = db.transaction('files', 'readwrite'), s = t.objectStore('files'); for (const p of list) { const f = files.get(p); if (f) s.put(f, p); else if (dirs.has(p)) s.put({ dir: true }, p); else s.delete(p); } await finished(t); }).catch((e) => onError(e)); return last; }
/** everything written so far is safe once this resolves */
export const settled = async () => { flush(); await last; };
/** the contents of an entry that was replaced or deleted, unless another file still uses them */
const dropBig = (old) => { if (!db || !keysOf(old).length) return; const kept = used(), gone = keysOf(old).filter((k) => !kept.has(k)); if (gone.length) try { const s = db.transaction('big', 'readwrite').objectStore('big'); for (const k of gone) s.delete(k); } catch { /* gone with the next start */ } };

// ── large files ──
let seq = 0; const fresh = () => `${Date.now().toString(36)}-${(seq++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const read = (key) => done(db.transaction('big').objectStore('big').get(key)), lost = (p) => { files.delete(p); touch(p); return fail('ENOENT', p); };
/** Chromium now and then closes the page when a blob is joined or cut in the moment it leaves the database ("Bad blob references in
    BlobRegistry::Register"). Once its first bytes were read it is safe, so nobody gets one before that. */
async function settle(b) { if (b?.size) { const r = b.stream().getReader(); await r.read(); r.cancel().catch(() => {}); } return b; }
export async function putBlob(p, blob) { p = norm(p); const key = fresh(), t = db.transaction('big', 'readwrite'); t.objectStore('big').put(blob, key); await finished(t); const old = files.get(p); mkdir(parent(p)); files.set(p, { size: blob.size, mtimeMs: Date.now(), key }); touch(p); dropBig(old); await settled(); }
export async function getBlob(p, type = '') { p = norm(p); const f = need(p); if (f.keys) return new Blob([await getBytes(p)], { type }); if (!f.key) return new Blob([f.data], { type }); const b = await settle(await read(f.key)); if (!b) throw lost(p); return type && b.type !== type ? b.slice(0, b.size, type) : b; }
/** the whole file as bytes, read piece by piece */
export async function getBytes(p) { p = norm(p); const f = need(p), keys = keysOf(f); if (!keys.length) return new Uint8Array(f.data); let all = null, at = 0; for (const k of keys) { const b = await read(k); if (!b) throw lost(p); const v = new Uint8Array(await b.arrayBuffer()); if (keys.length === 1) return v; (all ||= new Uint8Array(f.size)).set(v, at); at += v.length; } return all; }
/** pieces of a download. They survive a closed app, and once all are there they are the file: nothing is copied or joined */
export const parts = { async keys(prefix) { return (await done(db.transaction('big').objectStore('big').getAllKeys())).filter((k) => String(k).startsWith(`part:${prefix}:`)); }, async put(prefix, i, blob) { const t = db.transaction('big', 'readwrite'); t.objectStore('big').put(blob, `part:${prefix}:${i}`); await finished(t); },
  async finish(p, size, n) { p = norm(p); const old = files.get(p); mkdir(parent(p)); files.set(p, { size, mtimeMs: Date.now(), keys: Array.from({ length: n }, (_, i) => `part:${p}:${i}`) }); touch(p); dropBig(old); await settled(); },
  /** throw away what was loaded for files in this folder that never became complete */
  async clear(dir) { const kept = used(), keys = (await done(db.transaction('big').objectStore('big').getAllKeys())).filter((k) => String(k).startsWith(`part:${dir}/`) && !kept.has(k)), t = db.transaction('big', 'readwrite'); for (const k of keys) t.objectStore('big').delete(k); await finished(t); } };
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
export function readFileSync(p, how) { p = norm(p); const f = need(p); if (!f.data) throw new Error(`${p} is too large to be read at once.`); return how ? new TextDecoder().decode(f.data) : Buffer.from(f.data.buffer, f.data.byteOffset, f.data.byteLength); }
export function writeFileSync(p, v) { p = norm(p); if (!dirs.has(parent(p))) throw fail('ENOENT', p); const data = bytesOf(v), old = files.get(p); files.set(p, { size: data.length, mtimeMs: Date.now(), data }); touch(p); dropBig(old); }
export const mkdirSync = (p) => mkdir(p);
export function readdirSync(p, { withFileTypes } = {}) { p = norm(p); if (!dirs.has(p)) throw fail('ENOENT', p); const pre = p === '/' ? '/' : p + '/', seen = new Map(); for (const [set, dir] of [[dirs, true], [files.keys(), false]]) for (const k of set) if (k.startsWith(pre) && k.length > pre.length && !k.slice(pre.length).includes('/')) seen.set(k.slice(pre.length), dir); const names = [...seen.keys()].sort(); return withFileTypes ? names.map((name) => ({ name, isDirectory: () => seen.get(name), isFile: () => !seen.get(name) })) : names; }
export function renameSync(a, b) { a = norm(a); b = norm(b); const f = files.get(a); if (f) { const old = files.get(b); files.delete(a); files.set(b, f); mkdir(parent(b)); touch(a); touch(b); dropBig(old); return; } if (!dirs.has(a)) throw fail('ENOENT', a); mkdir(b); for (const [k, v] of [...files]) if (k.startsWith(a + '/')) { files.delete(k); files.set(b + k.slice(a.length), v); touch(k); touch(b + k.slice(a.length)); } for (const d of [...dirs]) if (d === a || d.startsWith(a + '/')) { dirs.delete(d); touch(d); mkdir(b + d.slice(a.length)); } }
export function copyFileSync(a, b) { a = norm(a); b = norm(b); const f = need(a), old = files.get(b); files.set(b, { ...f, mtimeMs: Date.now() }); mkdir(parent(b)); touch(b); dropBig(old); }
export function rmSync(p, { recursive, force } = {}) { p = norm(p); const f = files.get(p); if (f) { files.delete(p); touch(p); dropBig(f); return; } if (!dirs.has(p)) { if (force) return; throw fail('ENOENT', p); } if (!recursive) throw fail('EISDIR', p); for (const [k, v] of [...files]) if (k.startsWith(p + '/')) { files.delete(k); touch(k); dropBig(v); } for (const d of [...dirs]) if (d === p || d.startsWith(p + '/')) { dirs.delete(d); touch(d); } }
export const rm = (p, o, cb) => { rmSync(p, o); cb?.(null); };
export const statfsSync = () => ({ bavail: space, bsize: 1 }), chmodSync = () => {}, accessSync = (p) => { if (!existsSync(p)) throw fail('ENOENT', p); }, constants = { W_OK: 2 };
export default { existsSync, statSync, readFileSync, writeFileSync, mkdirSync, readdirSync, renameSync, copyFileSync, rmSync, rm, statfsSync, chmodSync, accessSync, constants };
