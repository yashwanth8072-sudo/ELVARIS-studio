// Sound effects, made on the spot. Each returns a mono sound at a sensible level; `v` gives small natural variations.
import { SR, TAU, buf, sine, noise, filter, env, norm, drive, rng, mtof, saw } from './dsp.mjs';
const add = (a, b, o = 0, g = 1) => { const s = Math.round(o * SR); for (let i = 0; i < b.length && i + s < a.length; i++) a[i + s] += b[i] * g; return a; };
const sweep = (len, f0, f1, q, r, shape) => { const x = noise(buf(len), 0.9, r); filter(x, 'bp', (t) => f0 * (f1 / f0) ** (t / len), q); for (let i = 0; i < x.length; i++) x[i] *= shape(i / x.length); return x; };
const chirp = (len, f0, f1, dec) => { const x = buf(len); let p = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; p += (f0 + (f1 - f0) * Math.min(1, t / (len * 0.35))) / SR; x[i] = Math.sin(TAU * p) * Math.exp(-t / dec); } return env(x, { a: 0.002, r: 0.02 }); };
const low = (len, f0, f1, dec) => { const x = buf(len); let p = 0; for (let i = 0; i < x.length; i++) { const t = i / SR; p += (f1 + (f0 - f1) * Math.exp(-t * 28)) / SR; x[i] = Math.sin(TAU * p) * Math.exp(-t / dec); } return env(x, { a: 0.001, r: 0.05 }); };
const bellish = (f, len, dec) => { const x = buf(len); for (const [k, a] of [[1, 0.6], [2.76, 0.25], [5.4, 0.12]]) { const y = sine(buf(len), f * k, a); env(y, { a: 0.001, decay: dec / k ** 0.5 }); add(x, y); } return env(x, { a: 0.001, r: 0.05 }); };
const hump = (at) => (u) => (u < at ? (u / at) ** 1.8 : ((1 - u) / (1 - at)) ** 1.6);
export const SFX = {
  whoosh: (r) => norm(sweep(0.52, 260 + r() * 120, 2600 + r() * 1200, 1.1, r, hump(0.55)), 0.5),
  whip: (r) => norm(sweep(0.26, 500, 5200 + r() * 1500, 1.3, r, hump(0.6)), 0.55),
  slide: (r) => norm(sweep(0.26, 700 + r() * 300, 2300, 1.4, r, hump(0.4)), 0.26),
  pop: (r) => norm(chirp(0.12, 380 + r() * 130, 860 + r() * 180, 0.035), 0.42),
  tick: (r) => { const x = noise(buf(0.05), 0.5, r); filter(x, 'bp', 2900 + r() * 700, 4); return norm(env(x, { a: 0.0005, decay: 0.008 }), 0.3); },
  click: (r) => { const x = buf(0.13); for (const [o, g] of [[0, 1], [0.07, 0.65]]) { const y = noise(buf(0.03), 0.5, r); filter(y, 'bp', 2300, 2.2); env(y, { a: 0.0004, decay: 0.005 }); add(x, norm(y), o, g); } return norm(x, 0.45); },
  impact: (r) => { const x = buf(1.5); add(x, low(1.5, 150, 42, 0.42)); const y = noise(buf(0.7), 0.8, r); filter(y, 'lp', 900); env(y, { a: 0.001, decay: 0.09 }); add(x, y, 0, 0.6); return norm(drive(x, 1.5), 0.8); },
  hit: (r) => { const x = buf(0.8); add(x, low(0.8, 170, 50, 0.2)); const y = noise(buf(0.25), 0.8, r); filter(y, 'bp', 1400, 0.7); env(y, { a: 0.001, decay: 0.035 }); add(x, y, 0, 0.5); return norm(x, 0.6); },
  thud: (r) => { const x = buf(0.45); add(x, low(0.45, 130, 62, 0.09)); const y = noise(buf(0.2), 0.6, r); filter(y, 'lp', 1100); env(y, { a: 0.001, decay: 0.03 }); add(x, y, 0, 0.55); return norm(x, 0.5); },
  stamp: (r) => { const x = buf(0.6); add(x, low(0.6, 210, 58, 0.12)); const y = noise(buf(0.3), 0.9, r); filter(y, 'bp', 1900, 0.8); env(y, { a: 0.0006, decay: 0.028 }); add(x, y, 0, 0.9); return norm(drive(x, 1.6), 0.75); },
  riser: (r) => { const L = 0.85, x = noise(buf(L), 0.6, r); filter(x, 'bp', (t) => 500 * 9 ** (t / L), 2.2); const y = buf(L); let p = 0; for (let i = 0; i < y.length; i++) { const u = i / y.length; p += (180 * 3.4 ** u) / SR; y[i] = Math.sin(TAU * p) * 0.3; } add(x, y); for (let i = 0; i < x.length; i++) x[i] *= (i / x.length) ** 2.1; return norm(env(x, { a: 0.01, r: 0.02 }), 0.42); },
  sparkle: (r) => { const x = buf(1.3), b = 84 + Math.floor(r() * 4); [0, 4, 7, 11, 12].forEach((k, i) => add(x, bellish(mtof(b + k), 0.8, 0.16), i * 0.052, 0.5)); return norm(x, 0.3); },
  ding: (r) => norm(bellish(mtof(83 + Math.floor(r() * 3)), 1.1, 0.3), 0.36),
  bell: () => { const x = buf(1.6); add(x, bellish(1318, 1.4, 0.42)); add(x, bellish(1760, 1.4, 0.42), 0.13, 0.9); return norm(x, 0.42); },
  count: (r) => { const x = buf(1.15); let t = 0, i = 0; while (t < 1.02) { const y = noise(buf(0.03), 0.5, r); filter(y, 'bp', 2500 + i * 45, 5); env(y, { a: 0.0004, decay: 0.005 }); add(x, norm(y), t, 0.55 + 0.4 * (t / 1.02)); t += 0.034 + 0.05 * (t / 1.02) ** 3; i++; } return norm(x, 0.27); },
  type: (r) => { const x = buf(0.95); for (let t = 0; t < 0.85; t += 0.062 + r() * 0.035) { const y = noise(buf(0.045), 0.6, r); filter(y, 'bp', 1700 + r() * 1500, 2.2); env(y, { a: 0.0004, decay: 0.007 }); add(x, norm(y), t, 0.5 + r() * 0.5); add(x, low(0.05, 210, 120, 0.012), t, 0.4); } return norm(x, 0.34); },
  shutter: (r) => { const x = buf(0.24); for (const [o, f, g] of [[0, 3200, 1], [0.05, 2100, 0.7], [0.115, 2700, 0.8]]) { const y = noise(buf(0.05), 0.6, r); filter(y, 'bp', f, 1.6); env(y, { a: 0.0005, decay: 0.012 }); add(x, norm(y), o, g); } return norm(x, 0.45); },
  glitch: (r) => { const x = buf(0.3); for (let t = 0; t < 0.26;) { const L = 0.012 + r() * 0.045, y = r() < 0.5 ? saw(buf(L), 90 + r() * 900, 0.6, 0, { pulse: 0.5 }) : noise(buf(L), 0.5, r); let h = 0; const st = 4 + Math.floor(r() * 26); for (let i = 0; i < y.length; i++) { if (i % st === 0) h = y[i]; y[i] = h; } if (r() < 0.75) add(x, y, t, 0.8); t += L; } filter(x, 'lp', 6500); return norm(env(x, { a: 0.001, r: 0.03 }), 0.3); },
  flash: (r) => { const x = noise(buf(0.6), 0.8, r); filter(x, 'hp', 1300); env(x, { a: 0.002, decay: 0.1, r: 0.2 }); add(x, low(0.5, 120, 55, 0.12), 0, 0.8); return norm(x, 0.42); },
  paper: (r) => { const x = buf(0.42); for (let i = 0; i < 9; i++) { const y = sweep(0.08 + r() * 0.1, 1800 + r() * 1800, 4200 + r() * 2200, 0.9, r, hump(0.35)); add(x, y, r() * 0.28, 0.3 + r() * 0.7); } return norm(x, 0.36); },
  soft: (r) => { const x = buf(1.4); add(x, bellish(mtof(64 + Math.floor(r() * 5)), 1.4, 0.5), 0, 0.5); add(x, sweep(1, 300, 1200, 0.8, r, hump(0.5)), 0, 0.4); filter(x, 'lp', 2400); return norm(env(x, { a: 0.09, r: 0.4 }), 0.26); },
};
/** place the film's sound cues on a stereo pair; quieter or rarer when many land together */
export function layCues(L, R, cues, seed, put) {
  const r = rng(seed + 77), PR = { impact: 9, stamp: 9, hit: 7, flash: 6, bell: 8, riser: 5, whip: 5, whoosh: 4, glitch: 5, paper: 5, shutter: 5, count: 6, type: 5, sparkle: 5, thud: 5, ding: 5, click: 7, pop: 3, slide: 3, soft: 3, tick: 2 }, list = cues.filter((c) => SFX[c.k]).map((c) => ({ ...c, p: PR[c.k] || 3 })).sort((a, b) => a.t - b.t), keep = [];
  for (const c of list) { const q = keep.at(-1); if (q && c.t - q.t < 0.13) { if (c.p > q.p) keep[keep.length - 1] = c; continue; } keep.push(c); }
  const bank = new Map(); let side = 1; for (const c of keep) { const v = Math.floor(r() * 3), k = c.k + v; if (!bank.has(k)) bank.set(k, SFX[c.k](rng(seed + v * 13 + c.k.length))); const x = bank.get(k), lead = { whoosh: 0.27, whip: 0.15, riser: 0.8, slide: 0.05 }[c.k] || 0; side = -side; put(L, R, x, Math.max(0, c.t - lead), 0.85 + r() * 0.2, ['whoosh', 'whip', 'slide', 'pop', 'paper'].includes(c.k) ? side * 0.28 : 0); } return keep.length;
}
