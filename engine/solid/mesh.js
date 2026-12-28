// Solid shapes for the 3D looks. A shape is a function that says how far any point is from its surface; from that we build a
// smooth mesh once and keep it. Units are metres, x to the right, y up, z towards the viewer.
import { noise2, clamp } from '../core.js';

const { sqrt, abs, min, max, hypot, ceil, sin, cos } = Math;

// ── distance functions ───────────────────────────────────────────────────────────────────────────────────────────────
export const ball = (cx, cy, cz, r) => (x, y, z) => hyp(x - cx, y - cy, z - cz) - r;
const hyp = (x, y, z) => sqrt(x * x + y * y + z * z);
export const egg = (cx, cy, cz, rx, ry, rz) => { const m = min(rx, ry, rz); return (x, y, z) => { x = (x - cx) / rx; y = (y - cy) / ry; z = (z - cz) / rz; const k = hyp(x, y, z), g = hyp(x / rx, y / ry, z / rz); return g < 1e-6 ? -m : (k * (k - 1)) / g; }; };
/** a rod from a to b whose thickness goes from r1 to r2 */
export const rod = (a, b, r1, r2 = r1) => { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], q = bx * bx + by * by + bz * bz || 1e-9; return (x, y, z) => { x -= a[0]; y -= a[1]; z -= a[2]; const t = clamp((x * bx + y * by + z * bz) / q); return hyp(x - bx * t, y - by * t, z - bz * t) - (r1 + (r2 - r1) * t); }; };
/** a chain of rods through points [x, y, z, r] */
export const tube = (pts, k = 0) => join(k, ...pts.slice(1).map((p, i) => rod(pts[i], p, pts[i][3], p[3])));
export const brick = (cx, cy, cz, hx, hy, hz, r = 0.01) => (x, y, z) => { x = abs(x - cx) - hx + r; y = abs(y - cy) - hy + r; z = abs(z - cz) - hz + r; return hyp(max(x, 0), max(y, 0), max(z, 0)) + min(max(x, y, z), 0) - r; };
const smin = (a, b, k) => { if (k <= 0) return a < b ? a : b; const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const join = (k, ...f) => (f.length === 1 ? f[0] : f.length === 2 ? (x, y, z) => smin(f[0](x, y, z), f[1](x, y, z), k) : (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d; });
export const cut = (k, a, ...b) => (x, y, z) => { let d = a(x, y, z); for (const f of b) d = -smin(-d, f(x, y, z), k); return d; };
export const both = (a, b) => (x, y, z) => max(a(x, y, z), b(x, y, z));
export const grow = (f, r) => (x, y, z) => f(x, y, z) - r;
export const mirror = (f) => (x, y, z) => f(abs(x), y, z);
export const bump = (f, d) => (x, y, z) => { const v = f(x, y, z); return abs(v) > 0.06 ? v : v + d(x, y, z); };
export const at = (f, ox, oy, oz) => (x, y, z) => f(x - ox, y - oy, z - oz);
/** cheap smooth 3D noise in -1..1 */
export const noise3 = (x, y, z, s = 0) => noise2(x + z * 0.71, y - z * 0.53, s) + noise2(y + x * 0.37 + 19, z - x * 0.61, s + 7) - 1;

// ── from a shape to a mesh ───────────────────────────────────────────────────────────────────────────────────────────
/** box: [x0, y0, z0, x1, y1, z1]; cell: size of the detail. color(x, y, z) → [r, g, b] 0..1; bone(x, y, z) → [i, j, share of i] */
export function build(f, box, cell, { color = [0.8, 0.8, 0.8], bone = null, gloss = 0.25, skin = 0, slack = 1.25, ao = 0.05, cast = 1 } = {}) {
  const nx = ceil((box[3] - box[0]) / cell / 4) * 4 + 1, ny = ceil((box[4] - box[1]) / cell / 4) * 4 + 1, nz = ceil((box[5] - box[2]) / cell / 4) * 4 + 1, sy = nx, sz = nx * ny, V = new Float32Array(sz * nz).fill(9), seen = new Uint8Array(sz * nz), blocks = [], reach = cell * 2 * 1.7321 * slack + cell * 0.2;
  for (let k = 0; k < nz - 1; k += 4) for (let j = 0; j < ny - 1; j += 4) for (let i = 0; i < nx - 1; i += 4) {
    if (abs(f(box[0] + (i + 2) * cell, box[1] + (j + 2) * cell, box[2] + (k + 2) * cell)) > reach) continue; blocks.push(i, j, k);
    for (let c = k; c <= k + 4; c++) for (let b = j; b <= j + 4; b++) for (let a = i; a <= i + 4; a++) { const q = a + b * sy + c * sz; if (!seen[q]) { seen[q] = 1; V[q] = f(box[0] + a * cell, box[1] + b * cell, box[2] + c * cell); } }
  }
  const id = new Int32Array(sz * nz).fill(-1), P = [], I = [], E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]], v = new Float32Array(8);
  for (let q = 0; q < blocks.length; q += 3) for (let c = blocks[q + 2]; c < blocks[q + 2] + 4; c++) for (let b = blocks[q + 1]; b < blocks[q + 1] + 4; b++) for (let a = blocks[q]; a < blocks[q] + 4; a++) {
    const o = a + b * sy + c * sz; let inside = 0; for (let e = 0; e < 8; e++) { v[e] = V[o + (e & 1) + ((e >> 1) & 1) * sy + (e >> 2) * sz]; if (v[e] < 0) inside++; } if (!inside || inside === 8) continue;
    let n = 0, X = 0, Y = 0, Z = 0; for (const [s, e] of E) { if (v[s] < 0 === v[e] < 0) continue; const u = v[s] / (v[s] - v[e]); X += (s & 1) + u * ((e & 1) - (s & 1)); Y += ((s >> 1) & 1) + u * (((e >> 1) & 1) - ((s >> 1) & 1)); Z += (s >> 2) + u * ((e >> 2) - (s >> 2)); n++; }
    id[o] = P.length / 3; P.push(box[0] + (a + X / n) * cell, box[1] + (b + Y / n) * cell, box[2] + (c + Z / n) * cell);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
  for (let q = 0; q < blocks.length; q += 3) for (let c = blocks[q + 2]; c < blocks[q + 2] + 4; c++) for (let b = blocks[q + 1]; b < blocks[q + 1] + 4; b++) for (let a = blocks[q]; a < blocks[q] + 4; a++) {
    const o = a + b * sy + c * sz, s = V[o] < 0; if (b && c && s !== V[o + 1] < 0) quad(id[o], id[o - sy], id[o - sy - sz], id[o - sz], !s); if (a && c && s !== V[o + sy] < 0) quad(id[o], id[o - sz], id[o - sz - 1], id[o - 1], !s); if (a && b && s !== V[o + sz] < 0) quad(id[o], id[o - 1], id[o - 1 - sy], id[o - sy], !s);
  }
  const m = finish(P, I, { gloss, skin, cast }), e = cell * 0.6, n = m.n;
  for (let i = 0; i < n; i++) {
    const p = i * 3, x = m.P[p], y = m.P[p + 1], z = m.P[p + 2]; let a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e); const l = hyp(a, b, c) || 1; m.N[p] = a /= l; m.N[p + 1] = b /= l; m.N[p + 2] = c /= l;
    if (ao) { let k = 0; for (const [h, w] of [[ao * 0.3, 0.5], [ao, 0.5]]) k += w * clamp(f(x + a * h, y + b * h, z + c * h) / h); m.A[i] = 0.35 + 0.65 * k; }
    const col = typeof color === 'function' ? color(x, y, z, a, b, c) : color; m.C[p] = col[0] ** 2.2; m.C[p + 1] = col[1] ** 2.2; m.C[p + 2] = col[2] ** 2.2;
    if (bone) { const w = bone(x, y, z); m.J[i * 2] = w[0]; m.J[i * 2 + 1] = w[1]; m.W[i] = w[2]; }
  }
  return face(m);
}
/** every triangle looks the way its normals do */
function face(m) { const { P, N, I } = m; for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[c] - P[a], v = P[c + 1] - P[a + 1], w = P[c + 2] - P[a + 2]; if ((y * w - z * v) * (N[a] + N[b] + N[c]) + (z * u - x * w) * (N[a + 1] + N[b + 1] + N[c + 1]) + (x * v - y * u) * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) { const q = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = q; } } return m; }
function finish(P, I, o) { const n = P.length / 3; return { n, P: Float32Array.from(P), N: new Float32Array(n * 3), C: new Float32Array(n * 3), A: new Float32Array(n).fill(1), J: new Uint8Array(n * 2), W: new Float32Array(n).fill(1), I: Uint32Array.from(I), ...o }; }

// ── plain parts, for furniture and buildings ─────────────────────────────────────────────────────────────────────────
export const hexc = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = (c) => (typeof c === 'string' ? hexc(c) : c).map((v) => v ** 2.2);
function grid(nu, nv, fn, color, o = {}) { const P = [], N = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [p, n] = fn(i / nu, j / nv); P.push(...p); N.push(...n); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; I.push(a, b, d, a, d, c); } const m = finish(P, I, { gloss: 0.12, skin: 0, cast: 1, ...o }), C = lin(color); m.N.set(N); for (let i = 0; i < m.n; i++) m.C.set(C, i * 3); return face(m); }
/** a box standing on y with softly rounded edges, like a modelled prop */
export function crate(x, y, z, w, h, d, color, o = {}) {
  const H = [w / 2, h / 2, d / 2], r = min(o.r ?? 0.018, ...H), S = [-1, -0.55, 0, 0, 0.55, 1], out = [], C = lin(color);
  const P = [], N = [], I = []; for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { const u = (ax + 1) % 3, v = (ax + 2) % 3, o0 = P.length / 3; for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { const p = [0, 0, 0], pos = (q, k) => (q < 3 ? -H[k] + r * (1 + S[q]) : H[k] - r * (1 - S[q])); p[ax] = s * H[ax]; p[u] = pos(i, u); p[v] = pos(j, v); const c = p.map((t, k) => clamp(t, -H[k] + r, H[k] - r)), n = p.map((t, k) => t - c[k]), l = hypot(...n) || 1; for (let k = 0; k < 3; k++) { n[k] /= l; P.push(c[k] + n[k] * r + [x, y + H[1], z][k]); N.push(n[k]); } } for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { const a = o0 + j * 6 + i, b = a + 1, c = a + 6, e = c + 1; if (s > 0) I.push(a, b, e, a, e, c); else I.push(a, e, b, a, c, e); } }
  const m = finish(P, I, { gloss: 0.15, skin: 0, cast: 1, ...o }); m.N.set(N); for (let i = 0; i < m.n; i++) m.C.set(C, i * 3); return face(m);
}
/** a turned shape: profile [[radius, height], ...] around the y axis */
export function lathe(x, y, z, prof, color, o = {}) { const n = prof.length - 1; return grid(o.seg || 28, n, (u, v) => { const i = Math.round(v * n), a = -u * 6.28319, p = prof[i], q = prof[min(n, i + 1)], b = prof[max(0, i - 1)], dr = q[0] - b[0], dy = q[1] - b[1], l = hypot(dr, dy) || 1; return [[x + cos(a) * p[0], y + p[1], z + sin(a) * p[0]], [(cos(a) * dy) / l, -dr / l, (sin(a) * dy) / l]]; }, color, o); }
export const drum = (x, y, z, r, h, color, o = {}) => { const b = min(0.012, r * 0.3, h * 0.3); return lathe(x, y, z, [[0, 0], [r - b, 0], [r, b], [r, h - b], [r - b, h], [0, h]], color, o); };
export function orb(x, y, z, r, color, o = {}) { const [rx, ry, rz] = Array.isArray(r) ? r : [r, r, r], a0 = o.from ?? 0, a1 = o.to ?? Math.PI; return grid(o.seg || 28, o.rings || 18, (u, v) => { const a = -u * 6.28319, b = Math.PI - (a0 + v * (a1 - a0)), n = [sin(b) * cos(a), cos(b), sin(b) * sin(a)], q = [n[0] / rx, n[1] / ry, n[2] / rz], l = hypot(...q); return [[x + n[0] * rx, y + n[1] * ry, z + n[2] * rz], q.map((t) => t / l)]; }, color, o); }
/** a sheet: origin, two edges, cut into cells so large floors stay accurate near the camera */
export function sheet(o, a, b, nu, nv, color, more = {}) { const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = hypot(...n) || 1; return grid(nu, nv, (u, v) => [[0, 1, 2].map((k) => o[k] + a[k] * u + b[k] * v), n.map((q) => q / l)], color, { gloss: 0.08, ...more }); }
/** land, hills or water: height(x, z) */
export function land(x0, x1, z0, z1, nx, nz, height, color, more = {}) { const far = more.even ? 1 : 2; return grid(nx, nz, (u, v) => { const x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * v ** far, e = 0.05 + abs(z) * 0.01, h = height(x, z), a = (height(x + e, z) - h) / e, b = (height(x, z + e) - h) / e, l = hypot(a, 1, b); return [[x, h, z], [-a / l, 1 / l, -b / l]]; }, color, more); }
export const recolor = (m, fn) => { for (let i = 0; i < m.n; i++) { const p = i * 3; m.C.set(lin(fn(m.P[p], m.P[p + 1], m.P[p + 2], m.N[p], m.N[p + 1], m.N[p + 2])), p); } return m; };
export const mixc = (a, b, t) => { t = clamp(t); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
