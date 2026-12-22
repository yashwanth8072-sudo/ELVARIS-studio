// Small sound toolkit: oscillators, filters, reverb. Everything is made from maths, so all music and effects are original.
export const SR = 48000;
export const TAU = Math.PI * 2;
export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
export function rng(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const buf = (sec) => new Float32Array(Math.max(1, Math.ceil(sec * SR)));
const blep = (t, dt) => { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; };
/** add a band-limited saw (or pulse) to x */
export function saw(x, f, a = 1, ph = 0, { pulse = 0, vib = 0, vr = 5 } = {}) { let p = ph % 1; for (let i = 0; i < x.length; i++) { const dt = (f * (vib ? 1 + vib * Math.sin((TAU * vr * i) / SR) : 1)) / SR; let v = 2 * p - 1 - blep(p, dt); if (pulse) { let q = p + pulse; if (q >= 1) q -= 1; v -= 2 * q - 1 - blep(q, dt); } x[i] += v * a; p += dt; if (p >= 1) p -= 1; } return x; }
export function sine(x, f, a = 1, ph = 0) { const w = (TAU * f) / SR; for (let i = 0; i < x.length; i++) x[i] += Math.sin(w * i + ph) * a; return x; }
export function noise(x, a, r) { for (let i = 0; i < x.length; i++) x[i] += (r() * 2 - 1) * a; return x; }
/** two-pole filter; cutoff may be a number or a function of time in seconds */
export function filter(x, type, fc, q = 0.707) { let l = 0, b = 0; const fn = typeof fc === 'function'; let g = 0, k = 1 / q, a1 = 0, a2 = 0, a3 = 0; const set = (f) => { g = Math.tan((Math.PI * Math.min(f, SR * 0.45)) / SR); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }; if (!fn) set(fc); for (let i = 0; i < x.length; i++) { if (fn && i % 16 === 0) set(fc(i / SR)); const v = x[i], v3 = v - l, v1 = a1 * b + a2 * v3, v2 = l + a2 * b + a3 * v3; b = 2 * v1 - b; l = 2 * v2 - l; x[i] = type === 'lp' ? v2 : type === 'hp' ? v - k * v1 - v2 : v1; } return x; }
/** attack, hold until the end minus release, then release; or exponential decay when `decay` is given */
export function env(x, { a = 0.005, r = 0.05, decay = 0, curve = 1 } = {}) { const n = x.length, na = Math.max(1, a * SR), nr = Math.max(1, r * SR); for (let i = 0; i < n; i++) { let g = i < na ? i / na : 1; if (decay) g *= Math.exp(-i / (decay * SR)); if (i > n - nr) g *= (n - i) / nr; x[i] *= curve === 1 ? g : g ** curve; } return x; }
export function drive(x, k) { const n = Math.tanh(k); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k) / n; return x; }
export function gain(x, g) { for (let i = 0; i < x.length; i++) x[i] *= g; return x; }
export function peak(x) { let m = 0; for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > m) m = v; } return m; }
export function norm(x, to = 1) { const p = peak(x); return p > 0 ? gain(x, to / p) : x; }
export function rms(x, from = 0, to = x.length) { let s = 0; for (let i = from; i < to; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, to - from)); }
/** mix a mono sound into a stereo pair at time t; pan -1..1 */
export function put(L, R, x, t, g = 1, pan = 0) { const o = Math.round(t * SR), a = Math.cos(((pan + 1) * Math.PI) / 4) * g, b = Math.sin(((pan + 1) * Math.PI) / 4) * g, from = Math.max(0, -o), to = Math.min(x.length, L.length - o); for (let i = from; i < to; i++) { L[i + o] += x[i] * a; R[i + o] += x[i] * b; } }
/** a smooth stereo room */
export function reverb(L, R, { size = 0.84, damp = 0.35, wet = 1, pre = 0.018 } = {}) {
  const n = L.length, oL = new Float32Array(n), oR = new Float32Array(n), cs = [1557, 1617, 1491, 1422, 1277, 1356, 1188, 1116], as = [225, 556, 441, 341], k = SR / 44100, p = Math.round(pre * SR);
  for (const [out, sp] of [[oL, 0], [oR, 23]]) { const C = cs.map((c) => ({ b: new Float32Array(Math.round((c + sp) * k)), i: 0, s: 0 })), A = as.map((c) => ({ b: new Float32Array(Math.round((c + sp) * k)), i: 0 })); for (let i = 0; i < n; i++) { const x = i >= p ? (L[i - p] + R[i - p]) * 0.015 : 0; let y = 0; for (const c of C) { const v = c.b[c.i]; y += v; c.s = v * (1 - damp) + c.s * damp; c.b[c.i] = x + c.s * size; if (++c.i >= c.b.length) c.i = 0; } for (const a of A) { const v = a.b[a.i], z = -y + v; a.b[a.i] = y + v * 0.5; if (++a.i >= a.b.length) a.i = 0; y = z; } out[i] = y * wet; } }
  return [oL, oR];
}
/** repeating echo, left and right in turn */
export function echo(L, R, time, fb = 0.35, wet = 0.4) { const d = Math.round(time * SR), n = L.length, bl = new Float32Array(d), br = new Float32Array(d); let i = 0, sl = 0, sr = 0; for (let j = 0; j < n; j++) { const a = bl[i], b = br[i]; sl += (a - sl) * 0.35; sr += (b - sr) * 0.35; const x = (L[j] + R[j]) * 0.5; bl[i] = x + sr * fb; br[i] = sl * fb; L[j] += sl * wet; R[j] += sr * wet; if (++i >= d) i = 0; } }
