// The browser side of the engine (see env-node.mjs): canvases, fonts, illustrations and files from the local server.
let fontsReady;
export function loadFonts(base = '/assets') { return (fontsReady ||= fetch(`${base}/fonts/fonts.json`).then((r) => r.json()).then((list) => Promise.all(list.map(async (f) => { const face = new FontFace(f.family, `url(${base}/fonts/${encodeURIComponent(f.file)})`); await face.load(); document.fonts.add(face); })))); }
export async function webEnv(base = '/assets') {
  await loadFonts(base); let index; const svgs = new Map();
  const image = (src) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('Could not load a picture')); im.src = src; });
  return {
    createCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, Path2D: window.Path2D,
    index: () => (index ||= fetch(`${base}/objects/index.json`).then((r) => r.json())),
    async loadObject(name, n) { if (!svgs.has(name)) svgs.set(name, fetch(`${base}/object/${encodeURIComponent(name)}.svg`).then((r) => (r.ok ? r.text() : null))); const svg = await svgs.get(name); if (!svg) return null; const big = svg.replace(/<svg([^>]*)>/, (m, a) => `<svg${a.replace(/\s(width|height)="[^"]*"/g, '')} width="${n * 2}" height="${n * 2}">`), url = URL.createObjectURL(new Blob([big], { type: 'image/svg+xml' })); try { const im = await image(url), cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(im, 0, 0, n, n); return cv; } finally { URL.revokeObjectURL(url); } },
    loadImage: (src) => image(src), loadJSON: (rel) => fetch(`${base}/${rel}`).then((r) => r.json()),
  };
}
