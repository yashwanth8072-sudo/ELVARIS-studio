// The phone's side of the drawing engine: canvases, fonts, drawings and pictures from the app's own storage.
import { inflateSync } from 'fflate';
import { getBlob } from '../shim/fs.js';
import { makeLibrary } from '../../../engine/library.js';
const at = (rel) => new URL(rel, document.baseURI).href, json = (rel) => fetch(at(rel)).then((r) => { if (!r.ok) throw new Error(`Part of the app is missing (${rel}).`); return r.json(); });
let fonts, pack, idx, now;
export const loadFonts = () => (fonts ||= json('assets/fonts/fonts.json').then((list) => Promise.all(list.map(async (f) => { const face = new FontFace(f.family, `url("${at(`assets/fonts/${encodeURIComponent(f.file)}`)}")`); await face.load(); document.fonts.add(face); }))));
export const objects = () => (idx ||= json('assets/objects.json').then((i) => (now = i))), drawings = () => (pack ||= fetch(at('assets/objects.bin')).then((r) => r.arrayBuffer()).then((b) => new Uint8Array(b)));
/** the list of drawings, for code that cannot wait; boot() has loaded it by then */
export const objectIndex = () => { if (!now) throw new Error('The drawings are not loaded yet.'); return now; };
export async function objectSVG(name) { const i = await objects(), r = Object.hasOwn(i, name) ? i[name] : null; if (!r) return null; const b = await drawings(); return new TextDecoder().decode(inflateSync(b.subarray(r.o, r.o + r.l))); }
const image = (src) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('Could not load a picture')); im.src = src; });
export async function webEnv() {
  await loadFonts(); const svgs = new Map();
  return {
    createCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, Path2D: window.Path2D, index: objects,
    async loadObject(name, n) { if (!svgs.has(name)) svgs.set(name, objectSVG(name)); const svg = await svgs.get(name); if (!svg) return null; const big = svg.replace(/<svg([^>]*)>/, (m, a) => `<svg${a.replace(/\s(width|height)="[^"]*"/g, '')} width="${n * 2}" height="${n * 2}">`), url = URL.createObjectURL(new Blob([big], { type: 'image/svg+xml' })); try { const im = await image(url), cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, n, n); return cv; } finally { URL.revokeObjectURL(url); } },
    async loadImage(src) { return createImageBitmap(/^(blob|data|https?):/.test(src) ? await (await fetch(src)).blob() : await getBlob(src)); }, loadJSON: (rel) => json(`assets/${rel}`),
  };
}
let shared; export const studioEngine = () => (shared ||= (async () => { const env = await webEnv(); return { env, lib: makeLibrary(await objects()) }; })());
