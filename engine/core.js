// Math, colour, random and drawing helpers. Everything here is a pure function of its inputs, so frame N always looks the
// same in the live preview (browser) and in the final render (Node).
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const seg = (t, a, b) => clamp((t - a) / ((b - a) || 1e-6));
export const smooth = (t) => t * t * (3 - 2 * t);
export const E = {
  out: (t) => 1 - (1 - t) ** 3, out5: (t) => 1 - (1 - t) ** 5, in: (t) => t ** 3, inOut: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t, s = 1.7) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2,
  elastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
  bounce: (t) => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375; return n * (t -= 2.625 / d) * t + 0.984375; },
};
/** 0→1 with overshoot between a and b */
export const pop = (t, a, len = 0.42, s = 1.7) => { const u = seg(t, a, a + len); return u <= 0 ? 0 : E.back(u, s); };
export const ease = (t, a, b, f = E.out) => f(seg(t, a, b));

export function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function rng(seed) { let a = (typeof seed === 'string' ? hash(seed) : seed) >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const h2 = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise2(x, y, s = 0) { const xi = Math.floor(x), yi = Math.floor(y), u = smooth(x - xi), v = smooth(y - yi); return lerp(lerp(h2(xi, yi, s), h2(xi + 1, yi, s), u), lerp(h2(xi, yi + 1, s), h2(xi + 1, yi + 1, s), u), v); }
export const fbm = (x, y, s = 0, o = 4) => { let a = 0.5, v = 0, n = 0; for (let i = 0; i < o; i++) { v += a * noise2(x, y, s + i * 17); n += a; x *= 2.03; y *= 2.03; a *= 0.5; } return v / n; };
/** smooth wobble in -1..1, for handheld cameras and floating objects */
export const wob = (t, s = 0, f = 1) => (Math.sin(t * f * 1.7 + s * 1.3) + Math.sin(t * f * 2.9 + s * 2.1) * 0.5 + Math.sin(t * f * 0.7 + s * 4.7) * 0.8) / 2.3;

// ── colour ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const memo = new Map();
export function rgb(c) {
  let v = memo.get(c); if (v) return v;
  if (c[0] === '#') { let h = c.slice(1); if (h.length === 3) h = [...h].map((x) => x + x).join(''); v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; } else v = (c.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number);
  memo.set(c, v); return v;
}
export const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return hex(lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)); };
export const alpha = (c, a) => { const v = rgb(c); return `rgba(${v[0]},${v[1]},${v[2]},${clamp(a).toFixed(3)})`; };
export const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** the more readable of two inks on this colour */
export const inkOn = (bg, dark = '#14161c', light = '#ffffff') => (contrast(bg, dark) >= contrast(bg, light) ? dark : light);

// ── shapes ───────────────────────────────────────────────────────────────────────────────────────────────────────────
export function rr(c, x, y, w, h, r) { r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
export function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); }
export function poly(c, pts, close = true) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (close) c.closePath(); }
export function star(c, x, y, r, k = 0.45, n = 5, rot = -Math.PI / 2) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, q = i % 2 ? r * k : r; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); }
export function arrow(c, x1, y1, x2, y2, { w = 14, head = 44, t = 1, bend = 0 } = {}) {   // an arrow that draws itself (t 0→1), optionally curved
  if (t <= 0) return; const mx = (x1 + x2) / 2 - (y2 - y1) * bend, my = (y1 + y2) / 2 + (x2 - x1) * bend, P = (u) => [(1 - u) ** 2 * x1 + 2 * (1 - u) * u * mx + u * u * x2, (1 - u) ** 2 * y1 + 2 * (1 - u) * u * my + u * u * y2];
  const len = Math.hypot(x2 - x1, y2 - y1) || 1, cut = Math.max(0, t - (head * 0.6) / len); c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x1, y1); for (let i = 1; i <= 24; i++) { const p = P((cut * i) / 24); c.lineTo(p[0], p[1]); } c.stroke();
  const e = P(t), b = P(Math.max(0, t - 0.04)), a = Math.atan2(e[1] - b[1], e[0] - b[0]), h = head * clamp(t * 3); c.beginPath(); c.moveTo(e[0], e[1]); c.lineTo(e[0] - Math.cos(a - 0.5) * h, e[1] - Math.sin(a - 0.5) * h); c.lineTo(e[0] - Math.cos(a) * h * 0.62, e[1] - Math.sin(a) * h * 0.62); c.lineTo(e[0] - Math.cos(a + 0.5) * h, e[1] - Math.sin(a + 0.5) * h); c.closePath(); c.fill();
}
/** draw only the first `t` of a polyline; returns the tip */
export function trace(c, pts, t) {
  let total = 0; const L = [0]; for (let i = 1; i < pts.length; i++) { total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L.push(total); }
  const goal = total * clamp(t); c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); let tip = pts[0];
  for (let i = 1; i < pts.length; i++) { if (L[i] <= goal) { c.lineTo(pts[i][0], pts[i][1]); tip = pts[i]; } else { const u = (goal - L[i - 1]) / (L[i] - L[i - 1] || 1); tip = [lerp(pts[i - 1][0], pts[i][0], u), lerp(pts[i - 1][1], pts[i][1], u)]; c.lineTo(tip[0], tip[1]); break; } }
  return tip;
}
/** big numbers the way people read them: 1200000 → 1.2M (or 1,200,000 when it fits) */
export function niceNumber(v, { decimals, compact = false } = {}) {
  const a = Math.abs(v);
  if (compact && a >= 1e4) { for (const [n, s] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) if (a >= n) { const q = v / n; return (Math.abs(q) >= 100 ? q.toFixed(0) : q.toFixed(1).replace(/\.0$/, '')) + s; } }
  const d = decimals ?? Math.min(a < 10 ? 2 : 1, (String(v).split('.')[1] || '').length); return v.toFixed(d).replace(/\B(?<!\.\d*)(?=(\d{3})+(?!\d))/g, ',');
}
