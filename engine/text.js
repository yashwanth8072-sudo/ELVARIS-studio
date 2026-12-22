// Text that always fits: wraps, balances and shrinks to its box. Works for Latin scripts and Devanagari.
const cache = new Map();
/** Poppins covers Devanagari, so it stands behind every display font */
export const fontOf = (family, size) => `${size.toFixed(1)}px "${family}", "EL Poppins", sans-serif`;
export function width(c, text, family, size, spacing = 0) {
  const k = family + '|' + text; let w = cache.get(k);
  if (w === undefined) { const f = c.font; c.font = fontOf(family, 100); w = c.measureText(text).width; c.font = f; if (cache.size > 6000) cache.clear(); cache.set(k, w); }
  return (w * size) / 100 + spacing * Math.max(0, [...text].length - 1);
}
/** break words into at most `max` lines no wider than w, as even as possible; null if impossible */
export function wrap(c, words, family, size, w, max = 99, spacing = 0) {
  const sp = width(c, ' ', family, size) + spacing, ws = words.map((t) => width(c, t, family, size, spacing)), n = words.length;
  if (ws.some((x) => x > w)) return null;
  const greedy = (lim) => { const L = [[]]; let cur = 0; for (let i = 0; i < n; i++) { const add = (L.at(-1).length ? sp : 0) + ws[i]; if (cur + add > lim && L.at(-1).length) { L.push([i]); cur = ws[i]; } else { L.at(-1).push(i); cur += add; } } return L; };
  let best = greedy(w); if (best.length > max) return null;
  let lo = Math.max(...ws), hi = w; for (let i = 0; i < 12 && best.length > 1; i++) { const mid = (lo + hi) / 2, g = greedy(mid); if (g.length <= best.length) { best = g; hi = mid; } else lo = mid; }   // tighten until just before a new line appears
  return best.map((ix) => ({ words: ix, text: ix.map((i) => words[i]).join(' '), width: ix.reduce((a, i) => a + ws[i], 0) + sp * (ix.length - 1) }));
}
/** the biggest size at which `text` fits w × h → { size, lines:[{text,width}], height, lh } */
export function fit(c, text, { family, w, h = 1e9, size = 100, min = 18, lines = 3, lh = 1.12, spacing = 0 }) {
  if (/[\u0900-\u097f]/.test(text)) lh = Math.max(lh, 1.32);   // vowel signs sit above and below the line
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean); if (!words.length) return { size, lines: [], height: 0, lh: size * lh, family };
  for (let s = size; s >= min; s *= 0.94) { const L = wrap(c, words, family, s, w, lines, spacing); if (L && L.length * s * lh <= h) return { size: s, lines: L, height: L.length * s * lh, lh: s * lh, family, width: Math.max(...L.map((l) => l.width)) }; }
  const s = min, L = wrap(c, words, family, s, w, 99, spacing) || [{ text: words.join(' '), words: words.map((_, i) => i), width: w }];
  return { size: s, lines: L.slice(0, lines), height: Math.min(L.length, lines) * s * lh, lh: s * lh, family, width: w };
}
/** draw a fitted block centred on (x, y); opts: fill, stroke, sw, align, shadow */
export function block(c, f, x, y, { fill = '#fff', stroke, sw = 0, align = 'center', shadow, reveal = 1, spacing = 0 } = {}) {
  c.font = fontOf(f.family, f.size); c.textAlign = align; c.textBaseline = 'alphabetic'; c.lineJoin = 'round'; if (spacing) c.letterSpacing = spacing + 'px';
  const top = y - f.height / 2 + f.size * 0.79 + (f.lh - f.size) / 2, n = f.lines.length;
  f.lines.forEach((l, i) => {
    const u = reveal >= 1 ? 1 : Math.max(0, Math.min(1, reveal * (n + 0.8) - i)); if (u <= 0) return;
    const yy = top + i * f.lh + (1 - u) * f.size * 0.35, ga = c.globalAlpha; c.globalAlpha = ga * u;
    if (shadow) { c.fillStyle = shadow.color; c.fillText(l.text, x + (shadow.x || 0), yy + (shadow.y || 0)); }
    if (stroke && sw) { c.strokeStyle = stroke; c.lineWidth = sw; c.strokeText(l.text, x, yy); }
    c.fillStyle = fill; c.fillText(l.text, x, yy); c.globalAlpha = ga;
  });
  if (spacing) c.letterSpacing = '0px';
}
