// How things arrive, breathe, act and leave. Used by every scene.
import { TAU, clamp, lerp, seg, E, hash, rng, wob, rr, circle, alpha, mix } from './core.js';

const ENTER = {
  pop: (u) => ({ s: u <= 0 ? 0 : E.back(u, 2.1), a: clamp(u * 5) }),
  drop: (u) => ({ dy: -620 * (1 - E.bounce(u)), a: clamp(u * 6), rot: (1 - u) * 0.25 }),
  rise: (u) => ({ dy: 420 * (1 - E.out5(u)), a: clamp(u * 3) }),
  left: (u) => ({ dx: -900 * (1 - E.back(u, 1.2)), a: clamp(u * 5), rot: (1 - E.out(u)) * -0.35 }),
  right: (u) => ({ dx: 900 * (1 - E.back(u, 1.2)), a: clamp(u * 5), rot: (1 - E.out(u)) * 0.35 }),
  spin: (u) => ({ s: E.back(u, 1.4), rot: (1 - E.out(u)) * -4.2, a: clamp(u * 5) }),
  zoom: (u) => ({ s: lerp(2.3, 1, E.out5(u)), a: E.out(u) }),
  fade: (u) => ({ a: smoothstep(u), s: lerp(0.94, 1, E.out(u)) }),
  stretch: (u) => { const k = E.elastic(u); return { sx: 2 - k, sy: k, a: clamp(u * 6) }; },
};
const smoothstep = (u) => u * u * (3 - 2 * u);
const CALM = ['pop', 'rise', 'fade', 'pop', 'zoom'], LIVELY = ['pop', 'drop', 'left', 'right', 'spin', 'stretch', 'rise'];
export function pickEnter(S, key, { calm = false } = {}) { if (S.L.solid) return 'fade'; const L = calm || ['luxe', 'noir', 'cosmos', 'parchment'].includes(S.L.id) ? CALM : LIVELY; return L[Math.floor(S.rnd('enter' + key)() * L.length)]; }

/** what a thing does once it has arrived. u = seconds since arrival, d = seconds left on screen at arrival, z = size */
const ACT = {
  float: (u, d, z, k) => ({ dy: Math.sin(u * 1.7 + k) * z * 0.018, rot: Math.sin(u * 1.1 + k * 2) * 0.022 }),
  shake: (u, d, z) => ({ dx: Math.sin(u * 47) * z * 0.014, dy: Math.cos(u * 39) * z * 0.011, rot: Math.sin(u * 43) * 0.014 }),
  pulse: (u) => ({ s: 1 + 0.075 * Math.max(0, Math.sin(u * 5.2)) ** 2 }),
  spin: (u) => ({ rot: u * 1.5 }),
  grow: (u, d) => ({ s: lerp(0.62, 1.16, smoothstep(clamp(u / Math.max(0.8, d * 0.85)))) }),
  shrink: (u, d) => ({ s: lerp(1.12, 0.3, smoothstep(clamp(u / Math.max(0.8, d * 0.85)))) }),
  fall: (u, d, z) => ({ dy: lerp(-z * 0.35, z * 0.42, clamp(u / Math.max(0.8, d)) ** 1.6), rot: u * 0.35 }),
  rise: (u, d, z) => ({ dy: lerp(z * 0.24, -z * 0.3, smoothstep(clamp(u / Math.max(0.8, d)))) }),
  sink: (u, d, z) => { const k = smoothstep(clamp(u / Math.max(0.8, d))); return { dy: k * z * 0.36, rot: k * 0.3 }; },
  fly: (u, d, z) => ({ dx: lerp(-z * 0.5, z * 0.5, smoothstep(clamp(u / Math.max(0.8, d)))), dy: Math.sin(u * 2.4) * z * 0.05 - z * 0.05, rot: Math.sin(u * 1.8) * 0.05 }),
  walk: (u, d, z) => ({ dx: lerp(-z * 0.32, z * 0.32, clamp(u / Math.max(0.8, d))), dy: -Math.abs(Math.sin(u * 7)) * z * 0.05, rot: Math.sin(u * 7) * 0.05 }),
  bounce: (u, d, z) => { const h = Math.abs(Math.sin(u * 4.2)); return { dy: -h * z * 0.13, sy: 1 - (h < 0.14 ? (0.14 - h) * 0.9 : 0), sx: 1 + (h < 0.14 ? (0.14 - h) * 0.7 : 0) }; },
  swing: (u) => ({ rot: Math.sin(u * 2.6) * 0.2 }),
  glow: () => ({ glow: 1 }),
  still: () => ({}),
};
export const MOTIONS = [...Object.keys(ACT), 'explode', 'vanish'];
/** these happen at their spoken word; the object is already there */
export const EVENTS = new Set(['explode', 'vanish']);
const SAME = { rotate: 'spin', turn: 'spin', orbit: 'spin', hover: 'float', drift: 'float', idle: 'float', none: 'still', run: 'walk', march: 'walk', jump: 'bounce', hop: 'bounce', melt: 'shrink', disappear: 'vanish', fade: 'vanish', dissolve: 'vanish', blast: 'explode', burst: 'explode', break: 'explode', shatter: 'explode', crack: 'explode', shiver: 'shake', tremble: 'shake', rattle: 'shake', vibrate: 'shake', beat: 'pulse', throb: 'pulse', shine: 'glow', burn: 'glow', drop: 'fall', climb: 'rise', launch: 'rise', soar: 'fly', swim: 'fly', drown: 'sink', expand: 'grow', inflate: 'grow', sway: 'swing', wave: 'swing' };
export const motionOf = (m) => { const k = String(m || '').toLowerCase().trim().split(/[^a-z]+/).filter(Boolean); for (const w of k) { const b = [w, w.replace(/s$/, ''), w.replace(/ing$/, ''), w.replace(/ing$/, 'e'), w.replace(/(.)\1ing$/, '$1')].find((x) => MOTIONS.includes(x) || SAME[x]); if (b) return MOTIONS.includes(b) ? b : SAME[b]; } return ''; };

/** draw an object with entrance, behaviour and optional exit; returns its current box centre */
export function actor(c, S, h, x, y, size, t, { t0 = 0, len = 0.5, enter = 'pop', motion = 'float', end = 1e9, out = 0.25, d = 4, dim = 1, k = x * 0.01, ground = 0, rot = 0, flip = 1, act } = {}) {
  if (!h || t < t0) return null; if (h.still) { if (motion === 'float' || motion === 'bounce' || motion === 'swing') motion = 'still'; }   // 3D people move by themselves
  const u = clamp((t - t0) / len), e = u >= 1 ? {} : (ENTER[enter] || ENTER.pop)(u), late = Math.max(0, t - t0 - len * 0.7), m = (ACT[motion] || ACT.float)(late, Math.max(0.6, d - t0 - len), size, k); if (h.still && motion === 'walk') { m.dy = 0; m.rot = 0; } const ease = clamp(late * 2.4);
  const event = Math.max(0.45, (act ?? t0 + (d - t0) * 0.55) - t0 - len * 0.7);
  if (motion === 'vanish') { const v = clamp((late - event) / 0.5); if (v >= 1) return null; if (v > 0) { const q = E.in(v); burstLines(c, x, y, size * 0.5, size * 0.12, v, S.L.accent, 18, 8); S.glow(c, x, y, size * (0.7 - 0.5 * v), S.L.accent, 0.8 * (1 - v)); S.obj(c, h, x, y, size * (1 + 0.12 * Math.sin(v * 9)) * (1 - q), { rot: q * 2.6, a: 1 - q * 0.6 }, t); return [x, y]; } }
  if (motion === 'explode') { const at = event; if (late > at) { shatter(c, S, h, x, y, size, late - at); return [x, y]; } Object.assign(m, late > at - 0.45 ? ACT.shake(late, d, size * 1.4) : ACT.float(late, d, size, k)); }
  const big = ['grow', 'shrink'].includes(motion) ? (u < 1 ? (motion === 'grow' ? 0.62 : 1.12) : 1) : 1, ox = clamp((t - end) / out), px = x + (e.dx || 0) + (m.dx || 0) * ease, py = y + (e.dy || 0) + (m.dy || 0) * ease, s = (e.s ?? 1) * (u < 1 ? big : m.s ?? 1) * (1 - 0.35 * E.in(ox)), a = (e.a ?? 1) * (1 - ox) * dim; if (a <= 0 || s <= 0) return null;
  if (ground) S.contact(c, px, ground, size * 0.8 * s, 0.42 * a * clamp(1 + (py - y) / (size * 0.6)));
  if (m.glow || motion === 'glow') S.glow(c, px, py, size * (0.78 + 0.07 * Math.sin(t * 5)), S.L.accent, 0.75 * a);
  S.obj(c, h, px, py, size * s, { rot: rot + (e.rot || 0) + (m.rot || 0) * ease, sx: (e.sx || 1) * lerp(1, m.sx || 1, ease) * flip, sy: (e.sy || 1) * lerp(1, m.sy || 1, ease), a }, t); return [px, py];
}
/** break a sprite into pieces that fly apart */
export function shatter(c, S, h, x, y, size, u) {
  const flash = clamp(1 - u / 0.35), n = 5, q = S.rnd('shatter'); S.glow(c, x, y, size * (0.6 + u * 1.6), S.L.accent, flash); if (!h.sp) { S.obj(c, h, x, y, size * (1 + u * 2), { a: clamp(1 - u * 1.8) }, u); return; }
  const cv = h.sp.cv, w = cv.width / n, z = (size / h.sp.n) * w; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = Math.atan2(j - 2 + (q() - 0.5), i - 2 + (q() - 0.5)), v = size * (0.9 + q() * 1.5), g = u * u * size * 1.5, k = clamp(1.25 - u * 0.75); if (k <= 0) continue; c.save(); c.globalAlpha *= k; c.translate(x + (i - 2) * z + Math.cos(a) * v * u, y + (j - 2) * z + Math.sin(a) * v * u + g); c.rotate((q() - 0.5) * 9 * u); c.drawImage(cv, i * w, j * w, w, w, -z / 2, -z / 2, z, z); c.restore(); }
  c.strokeStyle = alpha(S.L.accent, flash); c.lineWidth = 12 * flash; circle(c, x, y, size * (0.4 + u * 2.2)); c.stroke();
}
/** a simple person for counting crowds */
export function person(c, x, y, h, color) { c.fillStyle = color; circle(c, x, y - h * 0.79, h * 0.17); c.fill(); rr(c, x - h * 0.2, y - h * 0.58, h * 0.4, h * 0.58, h * 0.16); c.fill(); }
export function burstLines(c, x, y, r0, r1, u, color, n = 14, w = 8) { if (u <= 0 || u >= 1) return; const a = lerp(r0, r1, E.out(u)), b = lerp(r0, r1, E.out(clamp(u * 1.5 - 0.5))); c.strokeStyle = alpha(color, 1 - u * u); c.lineWidth = w * (1 - u * 0.6); c.lineCap = 'round'; c.beginPath(); for (let i = 0; i < n; i++) { const g = (i / n) * TAU + 0.2; c.moveTo(x + Math.cos(g) * b, y + Math.sin(g) * b); c.lineTo(x + Math.cos(g) * a, y + Math.sin(g) * a); } c.stroke(); }
