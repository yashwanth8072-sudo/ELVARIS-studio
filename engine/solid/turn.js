// The moving camera of the 3D places. A place is far too heavy to model afresh for every frame, so it is pictured from a few points along
// the way, with the depth of every pixel. Any view between two of them is worked out by moving each pixel to where the camera would see it.
import { clamp, lerp, hash, rng } from '../core.js';
import { DISTANCE, EYE_LEVEL } from './sets.js';

const { floor, ceil, abs, sin, cos, min, max, PI } = Math, DEG = PI / 180, STEP = 11 * DEG, RISE = 0.45;
const pool = {}, take = (key, T, n) => { let a = pool[key]; if (!a || a.length < n) a = pool[key] = new T(ceil(n * 1.1)); return a; };
const slow = (u) => u * u * (3 - 2 * u), glide = (u) => lerp(u, slow(u), 0.55), land = (u) => 1 - (1 - u) ** 3;

/** the ways a camera can move round a scene: angles in degrees, height of the lens in metres */
export const MOVES = {
  'turn left': 'the camera circles to the left', 'turn right': 'the camera circles to the right', 'big turn': 'a wide sweep round the subject', rise: 'the camera climbs and looks down', sink: 'the camera drops to a low, heroic angle', swoop: 'the camera flies in from the side and settles', still: 'no turning',
};
export const moveOf = (m) => { const s = String(m || '').toLowerCase(); return MOVES[s] ? s : /still|none|static|fixed/.test(s) ? 'still' : /big|wide|orbit|circle|around|round|360|sweep/.test(s) ? 'big turn' : /left/.test(s) ? 'turn left' : /right/.test(s) ? 'turn right' : /rise|crane|above|top|over|up/.test(s) ? 'rise' : /sink|low|down|hero/.test(s) ? 'sink' : /swoop|fly|spin|rotat|turn/.test(s) ? 'swoop' : ''; };
/** where the camera is at every moment u (0..1) of a shot: { yaw, eye }. reach 1 = one subject, smaller when several stand side by side */
export function makeMove(kind, d, seed, { reach = 1, power = 1 } = {}) {
  const r = rng(hash(`turn|${seed}`)), way = kind === 'turn left' ? -1 : kind === 'turn right' ? 1 : r() < 0.5 ? -1 : 1, k = reach * min(1.35, power), span = (a, v) => min(a, v * d) * k * DEG, E = EYE_LEVEL;
  if (kind === 'still' || !k) return null;
  if (kind === 'big turn') { const a = span(76, 21); return { a, e: 0.35, at: (u) => ({ yaw: way * a * (glide(u) - 0.5), eye: E + 0.35 * slow(u) * k }) }; }
  if (kind === 'rise' || kind === 'sink') { const a = span(30, 8), up = kind === 'rise', lo = up ? E - 0.15 : E + 0.75 * k, hi = up ? E + 1.0 * k : E - 0.6; return { a, e: abs(hi - lo), at: (u) => ({ yaw: way * a * (glide(u) - 0.5), eye: lerp(lo, hi, glide(u)) }) }; }
  if (kind === 'swoop') { const a = span(52, 30), q = min(0.9, 1.5 / d); return { a, e: 0.5, at: (u) => { const v = land(clamp(u / q)); return { yaw: way * (a * (1 - v) - 7 * DEG * k * u), eye: E + 0.5 * k * (1 - v) }; } }; }
  const a = span(46, 13); return { a, e: 0.15, at: (u) => ({ yaw: way * a * (glide(u) - 0.5), eye: E + 0.15 * sin(u * PI) }) };
}
/** when the script asks for nothing, every shot gets its own way of moving, never the same twice in a row */
export function pickMove(seed, i, prev, { calm = 0, first = 0 } = {}) { const L = calm ? ['turn left', 'turn right', 'turn left', 'turn right', 'rise', 'sink'] : ['turn left', 'turn right', 'big turn', 'rise', 'swoop', 'big turn', 'sink']; if (first) return 'swoop'; const r = hash(`${seed}|move|${i}`) % L.length; return L[r] === prev ? L[(r + 1) % L.length] : L[r]; }

/** places that only open to the front allow a small turn */
export const REACH = { body: 0.28, underground: 0.36 };
/** the moments of the move at which the place is pictured: evenly spaced along the way, not in time */
function stops(move) { const N = 240, L = [0]; let a = move.at(0); for (let i = 1; i <= N; i++) { const b = move.at(i / N); L.push(L[i - 1] + Math.hypot((b.yaw - a.yaw) / STEP, (b.eye - a.eye) / RISE)); a = b; } const n = max(1, ceil(L[N])), out = [0]; let i = 0; for (let j = 1; j < n; j++) { while (L[i] < (L[N] * j) / n) i++; out.push(i / N); } return [...out, 1]; }
/** pixels right beside something nearer carry a trace of its colour: marked with a minus, they are used only when no other picture helps */
function rims({ depth: D, w, h }, r) { r = max(1, Math.round(r)); const O = new Float32Array(D), near = (o, p) => D[p] > D[o] * 1.2 + 0.003; for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o++) if ((x >= r && near(o, o - r)) || (x + r < w && near(o, o + r)) || (y >= r && near(o, o - r * w)) || (y + r < h && near(o, o + r * w))) O[o] = -D[o]; return O; }
/** a place seen by a camera that follows a move: draw(c, u) paints the view at moment u of the shot */
export function makeTurn(S, kit, LW, move) {
  const r = S.k < 0.6 ? 1 : 0.85, res = S.k * r, q = r * (S.k < 0.6 ? 0.95 : 1.15), marks = stops(move), n = marks.length - 1, keys = new Map(), W = ceil(LW * res), H = ceil(S.H * res), cv = S.env.createCanvas(W, H), c = cv.getContext('2d'), id = c.createImageData(W, H), out = new Uint32Array(id.data.buffer); let last = -1;
  const view = (u) => move.at(u), key = (j) => { let k = keys.get(j); if (k) { keys.delete(j); keys.set(j, k); return k; } const v = view(marks[j]); { const p = kit.shoot(v, q, 0.05, 0.07); k = { ...v, w: p.w, h: p.h, f: p.f, cx: p.cx, feet: p.feet, data: p.data, depth: rims(p, 13 * S.k * q) }; }; keys.set(j, k); if (keys.size > 3) keys.delete(keys.keys().next().value); return k; };
  const ppm = kit.ppm * res, f = ppm * DISTANCE, cx = W / 2, feet = kit.feet * res;
  /** where the view T finds, for each of its pixels, the depth that picture K knows about */
  function forward(K, T, Z) {
    const { w, h, depth: D, f: kf, cx: kx, feet: ky } = K, d = T.yaw - K.yaw, C = cos(d), s = sin(d), de = K.eye - T.eye, cyK = ky - (kf / DISTANCE) * K.eye, cyT = feet - ppm * T.eye; Z.fill(0, 0, W * H);
    for (let y = 0, o = 0; y < h; y++) { const Y0 = (cyK - y - 0.5) / kf; for (let x = 0; x < w; x++, o++) { const z = abs(D[o]); if (!z) continue; const X0 = (x + 0.5 - kx) / kf, m = DISTANCE * z - 1, zq = DISTANCE * z - (X0 * s + m * C); if (zq <= 0.05) continue; const i = 1 / zq, X = cx + f * (X0 * C - m * s) * i - 0.5, Y = cyT - f * (Y0 + de * z) * i - 0.5, v = z * i, a = floor(X), b = floor(Y); if (a < -1 || b < -1 || a >= W || b >= H) continue; const p = b * W + a, l = a >= 0, r = a + 1 < W; if (b >= 0) { if (l && Z[p] < v) Z[p] = v; if (r && Z[p + 1] < v) Z[p + 1] = v; } if (b + 1 < H) { if (l && Z[p + W] < v) Z[p + W] = v; if (r && Z[p + W + 1] < v) Z[p + W + 1] = v; } } }
  }
  /** a function that looks up the colour K saw at pixel (x, y) of T, whose depth is v */
  function lookup(K, T, col) {
    const { w, h, data: P, depth: D, f: kf, cx: kx, feet: ky } = K, d = K.yaw - T.yaw, C = cos(d), s = sin(d), de = T.eye - K.eye, cyK = ky - (kf / DISTANCE) * K.eye, cyT = feet - ppm * T.eye;
    return (x, y, v) => { const X0 = (x + 0.5 - cx) / f, m = DISTANCE * v - 1, zq = DISTANCE * v - (X0 * s + m * C); if (zq <= 0.05) return 0; const i = 1 / zq, X = min(w - 1.001, max(0, kx + kf * (X0 * C - m * s) * i - 0.5)), Y = min(h - 1.001, max(0, cyK - kf * ((cyT - y - 0.5) / f + de * v) * i - 0.5)), a = X | 0, b = Y | 0, g = X - a, e = Y - b, o = b * w + a, zz = D[(e < 0.5 ? o : o + w) + (g < 0.5 ? 0 : 1)], z = abs(zz), good = zz < 0 ? 1 : 2; if (abs(z - v * i) > 0.06 * z + 0.002) return 0; const z0 = abs(D[o]), z1 = abs(D[o + 1]), z2 = abs(D[o + w]), z3 = abs(D[o + w + 1]); if (max(z0, z1, z2, z3) - min(z0, z1, z2, z3) > 0.12 * z + 0.002) { const p = ((e < 0.5 ? o : o + w) + (g < 0.5 ? 0 : 1)) * 4; col[0] = P[p]; col[1] = P[p + 1]; col[2] = P[p + 2]; return good; } const p = o * 4, r = p + w * 4, A = (1 - g) * (1 - e), B = g * (1 - e), F = (1 - g) * e, G = g * e; col[0] = P[p] * A + P[p + 4] * B + P[r] * F + P[r + 4] * G; col[1] = P[p + 1] * A + P[p + 5] * B + P[r + 1] * F + P[r + 5] * G; col[2] = P[p + 2] * A + P[p + 6] * B + P[r + 2] * F + P[r + 6] * G; return good; };
  }
  function paint(u) {
    let j = 0; while (j < n - 1 && u > marks[j + 1]) j++; const A = key(j), B = key(j + 1), T = view(u), mixB = slow(clamp((u - marks[j]) / (marks[j + 1] - marks[j]))), ZA = take('ZA', Float32Array, W * H), ZB = take('ZB', Float32Array, W * H), ca = [0, 0, 0], cb = [0, 0, 0]; forward(A, T, ZA); forward(B, T, ZB); const la = lookup(A, T, ca), lb = lookup(B, T, cb); const SKY = 1 / 4000;
    for (let y = 0, o = 0; y < H; y++) { let gap = -1; for (let x = 0; x < W; x++, o++) {
      const a = ZA[o], b = ZB[o]; let v = max(a, b, SKY), ha = a >= v * 0.96 && la(x, y, a), hb = b >= v * 0.96 && lb(x, y, b); if (!ha && !hb) { v = min(a || b, b || a) || SKY; ha = la(x, y, a || v); hb = lb(x, y, b || v); if (!ha && !hb) { ha = la(x, y, v); hb = lb(x, y, v); } }
      if (ha !== hb && ha && hb) { if (ha > hb) hb = 0; else ha = 0; } if (ha && hb) { const m = mixB, i = 1 - m; out[o] = 0xff000000 | ((ca[2] * i + cb[2] * m) << 16) | ((ca[1] * i + cb[1] * m) << 8) | (ca[0] * i + cb[0] * m); } else if (ha || hb) { const q = ha ? ca : cb; out[o] = 0xff000000 | (q[2] << 16) | (q[1] << 8) | q[0]; } else { if (gap < 0) gap = x; out[o] = 0; continue; }
      if (gap >= 0) { const l = gap ? o - (x - gap) - 1 : o, zl = max(ZA[l], ZB[l]), zr = max(a, b), from = gap && zl <= zr ? out[l] : out[o]; for (let p = o - (x - gap); p < o; p++) out[p] = from; gap = -1; }
    } if (gap >= 0) { const from = gap ? out[o - W + gap - 1] : y ? out[o - W * 2] : 0xffe2e6e8; for (let p = o - W + gap; p < o; p++) out[p] = from; } }
    c.putImageData(id, 0, 0);
  }
  return { view, draw(g, u) { u = clamp(u); if (u !== last) { paint(u); last = u; } g.drawImage(cv, -(LW - S.W) / 2, 0, LW, S.H); } };
}
