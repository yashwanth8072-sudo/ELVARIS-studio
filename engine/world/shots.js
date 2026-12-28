// How the camera moves through the 3D world. A shot says where the camera starts and ends around its subject; the distance
// is worked out from the size of the group, so whatever the angle, everybody stays in the frame and clear of the captions.
import { clamp, lerp, smooth, hash, wob } from '../core.js';

// az = degrees around the subject (0 = in front), h = height of the camera in metres, k = distance, 1 = the group fills the frame
export const SHOTS = {
  orbit: { az: [-44, 40], h: [1.7, 1.35], k: [1.06, 1] },
  push: { az: [24, -8], h: [2.1, 1.25], k: [1.9, 0.92] },
  crane: { az: [26, -18], h: [5.2, 1.2], k: [1.55, 1] },
  low: { az: [-30, 26], h: [0.28, 0.42], k: [1.02, 0.9] },
  pull: { az: [-24, 16], h: [1.2, 2.5], k: [0.94, 1.55] },
  rise: { az: [34, -20], h: [0.45, 4], k: [1, 1.45] },
  sweep: { az: [52, -30], h: [2.6, 1.1], k: [1.35, 0.96] },
  // turn = these go around the subject: once all the way, or from behind to the face
  circle: { turn: 1, az: [-28, 332], h: [1.35, 1.6], k: [1.12, 1] },
  spiral: { turn: 1, az: [-40, 320], h: [0.45, 3.4], k: [1, 1.38] },
  descend: { turn: 1, az: [-20, 340], h: [4.4, 1.2], k: [1.5, 1] },
  reveal: { turn: 1, az: [188, 14], h: [2.3, 1.25], k: [1.35, 0.98] },
};
const ROUND = ['circle', 'spiral', 'descend'], FULL_TURN = 3.1;   // seconds a full turn needs before it feels rushed
export const TRACKS = { beside: { az: [70, 48], h: [1.5, 1.2], k: [1.18, 1] }, below: { az: [46, 66], h: [0.3, 0.5], k: [0.98, 0.94] }, above: { az: [58, 40], h: [3.4, 1.8], k: [1.5, 1.1] }, around: { turn: 1, az: [62, 422], h: [1.3, 1.9], k: [1.2, 1.1] } };
const ORDER = Object.keys(SHOTS).filter((k) => !SHOTS[k].turn), TRACK = Object.keys(TRACKS).filter((k) => !TRACKS[k].turn);
/** poses that ask for a certain way of filming */
const WISH = [[/victorious/, ['low', 'rise', 'orbit']], [/tired|sad/, ['push', 'crane', 'orbit']], [/crowd/, ['crane', 'sweep', 'pull']], [/shield|shelter|shadow/, ['low', 'orbit', 'push']]];

/** the shots of one scene. Most scenes long enough for it are one full turn around the subject; the others cut to a new angle
 * at every phrase break in `cuts`, and every third short one comes round from behind */
export function planShots({ seed, i, d, cuts = [], icon = '', walking = 0 }) {
  if (d >= FULL_TURN && d <= 9 && i % 4 !== 3) return [{ id: walking ? 'around' : ROUND[(hash(`${seed}turn`) + i) % ROUND.length], from: 0, to: d + 0.6, side: hash(`${seed}|${i}|0`) % 2 ? 1 : -1 }];
  const edge = [0, ...cuts.filter((c) => c > 0.8 && d - c > 0.8), d + 0.6], wish = WISH.find(([r]) => r.test(icon))?.[1], start = hash(`${seed}shots`) % ORDER.length;
  return edge.slice(0, -1).map((from, j) => { const long = edge[j + 1] - from; if (long > 1.9 && !walking && (i + j) % 3 === 1) return { id: long >= FULL_TURN + 0.6 ? ROUND[(i + j) % 3] : 'reveal', from, to: edge[j + 1], side: hash(`${seed}|${i}|${j}`) % 2 ? 1 : -1 }; const list = walking ? TRACK : wish || ORDER, id = list[walking || wish ? (i + j) % list.length : (start + i * 3 + j) % list.length]; return { id, from, to: edge[j + 1], side: hash(`${seed}|${i}|${j}`) % 2 ? 1 : -1 }; });
}
export const shotAt = (shots, t) => shots.reduce((a, s, j) => (t >= s.from ? j : a), 0);

/** the angle on the way round; a lower strength turns less, and always ends where the face is seen */
const turnAt = (M, u, mode, power) => { const [a, b] = M.az, end = b % 360; if (mode === 'still') return Math.abs(end) > 60 && end < 300 ? 20 : end; return b - (b - a) * (1 - u) * clamp(power, 0, 1); };
/** group: { x, z, w, h, depth, y } in metres → the camera for time t of the scene */
export function aim(S, world, shots, t, group, { mode = 'slow', power = 1, title = 0, seed = 1, walking = 0, bare = 0 } = {}) {
  const s = shots[shotAt(shots, t)], M = (walking ? TRACKS : SHOTS)[s.id], len = s.to - s.from, raw = clamp((t - s.from) / len), u = mode === 'still' ? 0.5 : lerp(raw, smooth(raw), 0.45);
  const amp = mode === 'still' ? 0 : clamp(len / 3.4, 0.35, 1) * (mode === 'dynamic' ? 1.3 : 1) * clamp(power, 0, 1.4), at = ([a, b]) => { const m = lerp(a, b, 0.62); return m + (lerp(a, b, u) - m) * amp; };   // short shots move less, never faster
  const wideness = clamp((group.w - 1.8) / 1.6);   // a wide group is seen more from the front, so nobody hides behind anybody
  let az = M.turn ? s.side * turnAt(M, u, mode, power) : at(M.az) * (walking ? 1 : s.side * (1 - 0.45 * wideness)), h = Math.max(0.2, at(M.h)); const k = Math.max(0.92, 1 + (at(M.k) - 1) * (1 - 0.6 * wideness)), hand = mode === 'handheld' ? 1 : 0; az += wob(t * 0.8, seed) * 1.6 * hand; h += wob(t * 0.9, seed + 5) * 0.06 * hand;
  const f = S.short ? 1500 : 1350, tall = bare ? (S.short ? 960 : 760) : S.short ? (title ? 700 : 800) : title ? 560 : 640, wide = S.short ? 930 : 1240, a = (az * Math.PI) / 180, round = M.turn && mode !== 'still', seen = round ? Math.max(group.w, group.depth) : Math.abs(Math.cos(a)) * group.w + Math.abs(Math.sin(a)) * group.depth;   // on the way round the distance stays the same
  const want = (Math.max((f * group.h) / tall, (f * seen) / wide) + (round ? Math.max(group.w, group.depth) : Math.abs(Math.cos(a)) * group.depth + Math.abs(Math.sin(a)) * group.w) / 2) * k, target = [group.x, (group.y || 0) + group.h / 2, group.z], up = clamp((h - target[1]) / want, -0.6, 0.8), flat = want * Math.sqrt(1 - up * up);
  const eye = [target[0] + Math.sin(a) * flat, target[1] + up * want, target[2] + Math.cos(a) * flat], I = world.inside, lim = I ? I.x : 6; eye[0] = clamp(eye[0], -lim, lim); eye[1] = Math.max(0.2, eye[1]); if (I) { eye[1] = Math.min(I.high, eye[1]); eye[2] = clamp(eye[2], I.back, I.front); }
  const real = Math.hypot(eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]);   // a wall behind the camera makes the lens wider instead of the people bigger
  return { eye, target, f: f * clamp(real / want, 0.35, 1), cx: S.W / 2, cy: bare ? (S.short ? 1010 : 570) : S.short ? (title ? 800 : 765) : title ? 545 : 505, focus: real };
}
/** a slow flight along the lane, for scenes that show words or charts in front of the world */
export function drift(S, world, t, seed, mode = 'slow') {
  const q = hash(`d${seed}`) % 3, side = seed % 2 ? 1 : -1, u = mode === 'still' ? 0 : t * (mode === 'dynamic' ? 1.1 : 0.6), I = world.inside, z = I ? I.front - 1 - Math.min(5, u * 0.5) : 7 - u, x = side * (I || world.narrow ? 1.2 : 2) * Math.cos(u * 0.22), y = I ? 1.7 : [1.5, 2.6, 1.1][q] + u * 0.05;
  return { eye: [x, y, z], target: [-x * 0.7, y + (I ? -0.2 : 0.55), z - 9], f: S.short ? 1350 : 1250, cx: S.W / 2, cy: S.short ? 860 : 520, focus: 0 };
}
