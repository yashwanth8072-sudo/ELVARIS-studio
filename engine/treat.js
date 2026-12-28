// One illustration library, one art style per look. Each look re-renders the same object in its own medium: cut paper, chalk,
// blueprint ink, neon tube, gold, two-colour print... Done once per object, then drawn as a plain sprite.
import { clamp, lerp, rgb, noise2, TAU } from './core.js';

const LUM = (r, g, b) => (r * 0.299 + g * 0.587 + b * 0.114) / 255;
const PAD = 0.12;                                      // room around the object for outlines and glows, as a share of its size

function pixels(src, n) { const id = src.getContext('2d').getImageData(0, 0, n, n); return { id, d: id.data }; }

/** outline strength 0..1 per pixel, from shape edges and colour edges */
function edges(d, n) {
  const L = new Float32Array(n * n), A = new Float32Array(n * n), out = new Float32Array(n * n);
  for (let i = 0, p = 0; i < L.length; i++, p += 4) { const a = d[p + 3] / 255; A[i] = a; L[i] = LUM(d[p], d[p + 1], d[p + 2]) * a; }
  const sob = (M, i) => { const a = M[i - n - 1], b = M[i - n], c = M[i - n + 1], e = M[i - 1], f = M[i + 1], g = M[i + n - 1], h = M[i + n], k = M[i + n + 1]; return Math.hypot(c + 2 * f + k - a - 2 * e - g, g + 2 * h + k - a - 2 * b - c); };
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) { const i = y * n + x; out[i] = Math.min(1, sob(A, i) * 0.7 + Math.max(0, sob(L, i) - 0.1) * 1.9); }
  return out;
}
/** grow + soften a mask so thin edges become a pen line of radius r */
function thicken(m, n, r) {
  const t = new Float32Array(n * n), o = new Float32Array(n * n), k = Math.ceil(r);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (let q = -k; q <= k; q++) { const xx = x + q; if (xx >= 0 && xx < n) { const w = m[y * n + xx] * clamp(r + 0.5 - Math.abs(q)); if (w > v) v = w; } } t[y * n + x] = v; }
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) { let v = 0; for (let q = -k; q <= k; q++) { const yy = y + q; if (yy >= 0 && yy < n) { const w = t[yy * n + x] * clamp(r + 0.5 - Math.abs(q)); if (w > v) v = w; } } o[y * n + x] = v; }
  return o;
}
function tint(mk, src, n, color) { const c = mk(n, n), x = c.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, n, n); return c; }
/** a cheap wide blur that works everywhere: shrink, box-blur, stretch back */
export function softBlur(mk, src, w, h, r) {
  const k = Math.max(1, Math.floor(r / 3)), sw = Math.max(2, Math.round(w / k)), sh = Math.max(2, Math.round(h / k)), s = mk(sw, sh), c = s.getContext('2d');
  c.imageSmoothingQuality = 'high'; c.drawImage(src, 0, 0, sw, sh); const id = c.getImageData(0, 0, sw, sh), d = id.data, R = Math.max(1, Math.round(r / k / 1.6));
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255; d[i] *= a; d[i + 1] *= a; d[i + 2] *= a; }
  const line = (o, step, len) => { for (let ch = 0; ch < 4; ch++) { const v = new Float32Array(len); for (let i = 0; i < len; i++) v[i] = d[o + i * step + ch]; let sum = 0; for (let i = -R; i <= R; i++) sum += v[clamp(i, 0, len - 1)]; for (let i = 0; i < len; i++) { d[o + i * step + ch] = sum / (2 * R + 1); sum += v[clamp(i + R + 1, 0, len - 1)] - v[clamp(i - R, 0, len - 1)]; } } };
  for (let p = 0; p < 3; p++) { for (let y = 0; y < sh; y++) line(y * sw * 4, 4, sw); for (let x = 0; x < sw; x++) line(x * 4, sw * 4, sh); }
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255 || 1; d[i] /= a; d[i + 1] /= a; d[i + 2] /= a; }
  c.putImageData(id, 0, 0); const out = mk(w, h), o = out.getContext('2d'); o.imageSmoothingQuality = 'high'; o.drawImage(s, 0, 0, w, h); return out;
}
const ramp = (stops, t) => { t = clamp(t) * (stops.length - 1); const i = Math.min(stops.length - 2, Math.floor(t)), u = t - i, a = stops[i], b = stops[i + 1]; return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]; };

const M = {
  clean(mk, src) { return src; },
  solid(mk, src, n) {   // the flat drawing puffed up like a vinyl toy and lit by a big soft lamp on the upper left
    const { id, d } = pixels(src, n), A = new Float32Array(n * n), L = new Float32Array(n * n), H = new Float32Array(n * n);
    for (let i = 0; i < A.length; i++) { const p = i * 4; A[i] = d[p + 3] / 255; L[i] = LUM(d[p], d[p + 1], d[p + 2]) * A[i]; }
    for (const [r, k] of [[0.03, 0.5], [0.09, 1]]) { const b = pixels(softBlur(mk, src, n, n, n * r), n).d; for (let i = 0; i < H.length; i++) H[i] += (b[i * 4 + 3] / 255) * k * r * n; }
    for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
      const i = y * n + x, p = i * 4; if (!d[p + 3]) continue; const gx = (H[i - 1] - H[i + 1]) * 1.5, gy = (H[i - n] - H[i + n]) * 1.5, l = Math.hypot(gx, gy, 1), nx = gx / l, ny = gy / l, nz = 1 / l, e = A[i - 1] + A[i + 1] + A[i - n] + A[i + n] > 3.9 ? clamp((L[i + 1] - L[i - 1] + L[i + n] - L[i - n]) * 0.55, -0.16, 0.16) : 0;
      const lit = clamp(nx * -0.42 + ny * -0.56 + nz * 0.72), k = 0.52 + lit * 0.62 + e, s = clamp(nx * -0.3 + ny * -0.42 + nz * 0.86) ** 26 * 0.2 * (1 - nz), g = LUM(d[p], d[p + 1], d[p + 2]) * 255, warm = [1.02, 1, 0.97];
      for (let q = 0; q < 3; q++) d[p + q] = lerp(d[p + q], g, 0.1) * k * warm[q] + 255 * s + 8 * ny;
    }
    const o = mk(n, n); o.getContext('2d').putImageData(id, 0, 0); return o;
  },
  noir(mk, src, n, L) {   // cold steel light from one side; only red survives in colour
    const { id, d } = pixels(src, n), st = [[8, 10, 14], [44, 52, 64], [122, 134, 150], [226, 232, 238]], hot = rgb(L.accent), A = new Uint8Array(n * n);
    for (let i = 0; i < A.length; i++) A[i] = d[i * 4 + 3];
    const off = Math.round(n * 0.016), redness = (r, g, b) => clamp((r - Math.max(g, b) * 1.7) / 60); let area = 0, hits = 0; for (let p = 0; p < d.length; p += 16) if (d[p + 3] > 128) { area++; if (redness(d[p], d[p + 1], d[p + 2]) > 0.5) hits++; } const keep = hits / (area || 1) > 0.34 ? 0.22 : 1;   // one red accent, never a red object
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, p = i * 4; if (!d[p + 3]) continue; const r = d[p], g = d[p + 1], b = d[p + 2], l = LUM(r, g, b);
      let c = ramp(st, l ** 1.35 * lerp(1.02, 0.62, y / n)); const red = redness(r, g, b) * keep; if (red > 0) { const q = 0.35 + l * 0.9; c = [lerp(c[0], hot[0] * q, red), lerp(c[1], hot[1] * q, red), lerp(c[2], hot[2] * q, red)]; }
      const yy = y - off, xx = x - off, rim = (yy < 0 || xx < 0 ? 255 : A[yy * n + xx]) < 90 ? 1 : 0; if (rim) c = [c[0] + 92, c[1] + 98, c[2] + 106];
      d[p] = c[0]; d[p + 1] = c[1]; d[p + 2] = c[2];
    }
    const o = mk(n, n); o.getContext('2d').putImageData(id, 0, 0); return o;
  },
  paper(mk, src, n, L) {   // printed on card and cut out with scissors
    const { id, d } = pixels(src, n), pap = rgb(L.card);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const p = (y * n + x) * 4; if (!d[p + 3]) continue; const l = LUM(d[p], d[p + 1], d[p + 2]) * 255, f = 0.9 + noise2(x / 3.1, y / 3.1, 5) * 0.12, k = 0.42; for (let q = 0; q < 3; q++) d[p + q] = lerp(d[p + q], l, k) * (pap[q] / 255) * f + [16, 6, -10][q]; }
    const o = mk(n, n); o.getContext('2d').putImageData(id, 0, 0); return o;
  },
  gold(mk, src, n) {
    const { id, d } = pixels(src, n), st = [[24, 14, 4], [92, 60, 16], [178, 130, 48], [232, 194, 104], [255, 243, 205]];
    for (let p = 0; p < d.length; p += 4) { if (!d[p + 3]) continue; const l = LUM(d[p], d[p + 1], d[p + 2]), c = ramp(st, clamp((l - 0.08) * 1.16)); d[p] = lerp(d[p], c[0], 0.9); d[p + 1] = lerp(d[p + 1], c[1], 0.9); d[p + 2] = lerp(d[p + 2], c[2], 0.9); }
    const o = mk(n, n); o.getContext('2d').putImageData(id, 0, 0); return o;
  },
  line(mk, src, n, L) {   // drafted in ink on a blueprint
    const { id, d } = pixels(src, n), e = thicken(edges(d, n), n, n * 0.0042), ink = rgb(L.ink), fill = rgb(L.accent2);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, p = i * 4, a = d[p + 3] / 255, l = LUM(d[p], d[p + 1], d[p + 2]), h = ((x + y) % 14) < 2 ? 0.34 : 0.13, f = a * h * (1.15 - l * 0.8), k = clamp(e[i] * 1.25); d[p] = lerp(fill[0], ink[0], k); d[p + 1] = lerp(fill[1], ink[1], k); d[p + 2] = lerp(fill[2], ink[2], k); d[p + 3] = 255 * Math.max(k, f); }
    const o = mk(n, n); o.getContext('2d').putImageData(id, 0, 0); return o;
  },
  chalk(mk, src, n, L) {   // a firm chalk line, colour rubbed in with the side of the stick
    const { id, d } = pixels(src, n), e = thicken(edges(d, n), n, n * 0.0075), ink = rgb(L.ink), q0 = 720 / n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, p = i * 4, a = d[p + 3] / 255, X = x * q0, Y = y * q0, g = noise2(X / 2.2, Y / 2.2, 3), k = clamp(e[i] * 1.7) * clamp(0.5 + g * 0.9), l = LUM(d[p], d[p + 1], d[p + 2]);
      const s = noise2((X + Y) / 34, (X - Y) / 5, 9) * 0.65 + noise2(X / 2.4, Y / 2.4, 21) * 0.35, f = a * (0.16 + clamp(s * 1.5 - 0.38) * 0.5) * (0.55 + l * 0.6);
      const m = Math.max(d[p], d[p + 1], d[p + 2], 1), c = [0, 1, 2].map((q) => lerp(228, (d[p + q] / m) * 255, 0.7)); for (let q = 0; q < 3; q++) d[p + q] = lerp(c[q], ink[q], k); d[p + 3] = 255 * Math.max(k, f);
    }
    const o = mk(n, n); o.getContext('2d').putImageData(id, 0, 0); return o;
  },
  gouache(mk, src, n) {   // thick paint: wobbly shapes, few tones, warm light, a dry-brush grain
    const { d } = pixels(src, n), o = mk(n, n), x2 = o.getContext('2d'), id = x2.createImageData(n, n), z = id.data, q0 = 720 / n, st = 6;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const X = x * q0, Y = y * q0, dx = ((noise2(X / 46, Y / 46, 1) - 0.5) * 0.024 + (noise2(X / 9, Y / 9, 2) - 0.5) * 0.006) * n, dy = ((noise2(X / 46, Y / 46, 7) - 0.5) * 0.024 + (noise2(X / 9, Y / 9, 8) - 0.5) * 0.006) * n, sx = clamp(Math.round(x + dx), 0, n - 1), sy = clamp(Math.round(y + dy), 0, n - 1), q = (sy * n + sx) * 4, p = (y * n + x) * 4; if (!d[q + 3]) continue;
      const l = Math.max(0.02, LUM(d[q], d[q + 1], d[q + 2])), v = l * st + (noise2((X + Y) / 30, (X - Y) / 9, 13) - 0.5) * 0.75, fl = Math.floor(v), fr = clamp((v - fl - 0.32) / 0.36), lv = clamp((fl + fr) / st, 0.05, 1.05), k = lv / l, w = 0.95 + noise2((X + Y) / 26, (X - Y) / 2.6, 31) * 0.1;
      z[p] = d[q] * k * w * 1.05 + 8; z[p + 1] = d[q + 1] * k * w * 1.0 + 5; z[p + 2] = d[q + 2] * k * w * 0.86; z[p + 3] = d[q + 3];
    }
    x2.putImageData(id, 0, 0); return o;
  },
  rim(mk, src, n, L) {   // two coloured stage lights catching the edges
    const { id, d } = pixels(src, n), A = new Uint8Array(n * n), a1 = rgb(L.accent2), a2 = rgb(L.accent), R = Math.max(2, Math.round(n * 0.022)); for (let i = 0; i < A.length; i++) A[i] = d[i * 4 + 3];
    const at = (x, y) => (x < 0 || y < 0 || x >= n || y >= n ? 0 : A[y * n + x]);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const p = (y * n + x) * 4; if (!d[p + 3]) continue; let l = 0, r = 0; for (let q = 1; q <= 4; q++) { const o = Math.round((R * q) / 4); if (at(x - o, y - (o >> 1)) < 80) l += 0.25; if (at(x + o, y - (o >> 2)) < 80) r += 0.25; } const sh = lerp(1.02, 0.8, y / n); for (let q = 0; q < 3; q++) d[p + q] = d[p + q] * sh * (1 - 0.35 * l - 0.35 * r) + a1[q] * l * 0.85 + a2[q] * r * 0.7; }
    const o = mk(n, n); o.getContext('2d').putImageData(id, 0, 0); return o;
  },
  neon(mk, src, n) {
    const { id, d } = pixels(src, n), e = thicken(edges(d, n), n, n * 0.0045);
    for (let i = 0, p = 0; i < e.length; i++, p += 4) { const a = d[p + 3] / 255, m = Math.max(d[p], d[p + 1], d[p + 2], 1), mn = Math.min(d[p], d[p + 1], d[p + 2]), sat = (m - mn) / m, k = clamp(e[i] * 1.35), dim = 0.3; for (let q = 0; q < 3; q++) { const hue = sat > 0.12 ? clamp((d[p + q] - mn * 0.75) / (m - mn * 0.75 || 1)) * 255 : [150, 226, 255][q]; d[p + q] = lerp(d[p + q] * dim + [10, 4, 26][q], lerp(hue, 255, 0.38), k); } d[p + 3] = 255 * Math.max(k, a * 0.93); }
    const o = mk(n, n); o.getContext('2d').putImageData(id, 0, 0); return o;
  },
  print(mk, src, n, L) {   // four inks, a halftone screen, and a slightly shifted key plate
    const { id, d } = pixels(src, n), inks = L.inks.map(rgb), key = rgb(L.key), e = thicken(edges(d, n), n, n * 0.0055), out = new Uint8ClampedArray(d.length), sh = Math.round(n * 0.006), cell = n / 78;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, p = i * 4, a = d[p + 3]; if (a > 8) {
        const r = d[p], g = d[p + 1], b = d[p + 2], l = LUM(r, g, b), m = Math.max(r, g, b) || 1; const mn = Math.min(r, g, b), sat = (m - mn) / m; let best = 0, bd = 1e9; inks.forEach((c, q) => { const cm = Math.max(...c) || 1, dd = ((r / m - c[0] / cm) ** 2 + (g / m - c[1] / cm) ** 2 + (b / m - c[2] / cm) ** 2) * (0.7 + sat * 1.6) + (l - LUM(...c)) ** 2 * (1.9 - sat * 1.3); if (dd < bd) { bd = dd; best = q; } });
        const u = (x * 0.866 + y * 0.5) / cell, v = (-x * 0.5 + y * 0.866) / cell, dot = Math.hypot(u - Math.floor(u) - 0.5, v - Math.floor(v) - 0.5), dark = dot < clamp((LUM(...inks[best]) - l) * 1.25 + 0.04) * 0.8, c = inks[best];
        out[p] = c[0] * (dark ? 0.62 : 1); out[p + 1] = c[1] * (dark ? 0.62 : 1); out[p + 2] = c[2] * (dark ? 0.62 : 1); out[p + 3] = a;
      }
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = clamp(e[y * n + x] * 1.4); if (k < 0.05) continue; const xx = x + sh, yy = y - sh; if (xx >= n || yy < 0) continue; const p = (yy * n + xx) * 4, A = out[p + 3] / 255; for (let q = 0; q < 3; q++) out[p + q] = lerp(out[p + q], key[q], A > 0.02 ? k : 1); out[p + 3] = 255 * Math.max(A, k); }
    id.data.set(out); const o = mk(n, n); o.getContext('2d').putImageData(id, 0, 0); return o;
  },
};

/** base: n×n canvas of the object → { cv, n, pad } ready to draw; `L` is the look */
export function treat(mk, base, n, L) {
  const art = (M[L.object.style] || M.clean)(mk, base, n, L), pad = Math.round(n * PAD), N = n + pad * 2, cv = mk(N, N), c = cv.getContext('2d');
  const ring = (color, r, steps = 28) => { const s = tint(mk, base, n, color); for (let i = 0; i < steps; i++) c.drawImage(s, pad + Math.cos((i / steps) * TAU) * r, pad + Math.sin((i / steps) * TAU) * r); };
  const o = L.object;
  if (o.shadow) { const s = tint(mk, base, n, o.shadow.color), t = mk(N, N), tc = t.getContext('2d'); tc.drawImage(s, pad, pad); if (o.outline) for (let i = 0; i < 16; i++) tc.drawImage(s, pad + Math.cos((i / 16) * TAU) * n * o.outline.r, pad + Math.sin((i / 16) * TAU) * n * o.outline.r); c.globalAlpha = o.shadow.a; c.drawImage(o.shadow.blur ? softBlur(mk, t, N, N, n * o.shadow.blur) : t, n * o.shadow.x, n * o.shadow.y); c.globalAlpha = 1; }
  if (o.glow) { const t = mk(N, N); t.getContext('2d').drawImage(art, pad, pad); const g = softBlur(mk, t, N, N, n * o.glow.r); c.globalAlpha = o.glow.a; c.drawImage(g, 0, 0); c.globalCompositeOperation = 'lighter'; c.drawImage(g, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; }
  if (o.outline2) ring(o.outline2.color, n * o.outline2.r, 36);
  if (o.outline) ring(o.outline.color, n * o.outline.r, 32);
  c.drawImage(art, pad, pad);
  return { cv, n, pad };
}
/** size = the object's width on screen */
export function sprite(c, sp, x, y, size, { rot = 0, sx = 1, sy = 1, a = 1 } = {}) {
  if (!sp || size <= 0 || a <= 0) return; const k = size / sp.n, N = sp.cv.width; c.save(); c.globalAlpha *= clamp(a); c.translate(x, y); if (rot) c.rotate(rot); c.scale(k * sx, k * sy); c.drawImage(sp.cv, -N / 2, -N / 2); c.restore();
}
