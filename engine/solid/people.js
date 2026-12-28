// The people of the 3D looks: a man and a woman with everyday clothes, modelled once and then posed like puppets.
// Rest pose: standing, arms hanging, facing the viewer. Joints sit where a real person of 1.76 m has them.
import { clamp } from '../core.js';
import { egg, ball, rod, tube, brick, join, cut, both, mirror, bump, grow, build, orb, noise3, mixc, hexc } from './mesh.js';
import { mul, move, rx, ry, rz, chain, I34 } from './render.js';

const { abs, sin, cos, max, min, hypot, PI } = Math, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const B = { pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4, armR: 5, foreR: 6, handR: 7, armL: 8, foreL: 9, handL: 10, legR: 11, shinR: 12, footR: 13, legL: 14, shinL: 15, footL: 16 };
/** where every joint is; [parent, x, y, z]. L is the side with x > 0 */
const JOINT = [[-1, 0, 0.95, 0], [0, 0, 1.08, 0], [1, 0, 1.24, 0], [2, 0, 1.475, -0.015], [3, 0, 1.555, 0], [2, -0.17, 1.415, -0.012], [5, -0.17, 1.135, -0.012], [6, -0.17, 0.885, -0.004], [2, 0.17, 1.415, -0.012], [8, 0.17, 1.135, -0.012], [9, 0.17, 0.885, -0.004], [0, -0.088, 0.92, 0], [11, -0.093, 0.505, 0.008], [12, -0.097, 0.085, -0.02], [0, 0.088, 0.92, 0], [14, 0.093, 0.505, 0.008], [15, 0.097, 0.085, -0.02]];
const REST = 0.72;                                     // sleeves are modelled with the arms half raised, so shoulders bend well

/** angles per joint → one matrix per bone, for points given in the rest pose */
export function pose(p, w = 1) {
  const M = [], hip = p.hip || [0, 0, 0], at = (i, r) => { const [par, x, y, z] = JOINT[i], o = par < 0 ? [x, y, z] : [x - JOINT[par][1], y - JOINT[par][2], z - JOINT[par][3]]; if (i === 5 || i === 8) o[0] *= w; return chain(par < 0 ? I34 : M[par], move(o[0] + (par < 0 ? p.dx || 0 : 0), o[1] + (par < 0 ? p.dy || 0 : 0), o[2] + (par < 0 ? p.dz || 0 : 0)), r); }, bend = (v = [0, 0, 0]) => chain(ry(v[1] || 0), rx(v[0] || 0), rz(v[2] || 0)), limb = (v = [0, 0, 0], s) => chain(rz(s * (v[1] || 0)), rx(-(v[0] || 0)), ry(s * (v[2] || 0)));
  M[0] = at(0, bend(hip)); M[1] = at(1, bend(p.spine)); M[2] = at(2, bend(p.chest)); M[3] = at(3, bend(p.neck)); M[4] = at(4, bend(p.head));
  for (const [s, k, a, l] of [[-1, 'R', 5, 11], [1, 'L', 8, 14]]) { M[a] = at(a, limb(p['arm' + k] || [0, 0.09, 0], s)); M[a + 1] = at(a + 1, rx(-(p['elbow' + k] ?? 0.22))); M[a + 2] = at(a + 2, limb(p['hand' + k], s)); M[l] = at(l, limb(p['leg' + k] || [0, 0.03, 0], s)); M[l + 1] = at(l + 1, rx(p['knee' + k] || 0)); M[l + 2] = at(l + 2, rx(-(p['foot' + k] || 0))); }
  return M;
}
/** matrices for meshes modelled around the origin of their joint, and for those modelled in place */
const inPlace = (M, i) => mul(M[i], move(-JOINT[i][1], -JOINT[i][2], -JOINT[i][3]));
const sleeve = (M, i, s, w) => chain(M[i], rz(-s * REST), move(-JOINT[i][1] * w, -JOINT[i][2], -JOINT[i][3]));

// ── head ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const EYE = { x: 0.0315, y: 1.648, z: 0.0745, r: 0.0152 };
/** open = mouth 0..1, smile -1..1 */
function skull(o, open = 0, smile = 0) {
  const w = o.fem ? 0.95 : 1, y = 1.645, jaw = -0.012 * open, k = [
    egg(0, y + 0.034, -0.012, 0.0765 * w, 0.088, 0.097), egg(0, y - 0.036 + jaw * 0.5, 0.02, 0.0585 * w, 0.082, 0.07), ball(0, y - 0.1 + jaw, 0.057, o.fem ? 0.019 : 0.023), mirror(ball(0.033 * w, y - 0.072 + jaw * 0.7, 0.024, o.fem ? 0.017 : 0.025)), mirror(ball(0.033 * w, y - 0.03 + smile * 0.003, 0.053, 0.0255)), rod([-0.034, y + 0.025, 0.074], [0.034, y + 0.025, 0.074], o.fem ? 0.011 : 0.0135)];
  const nose = join(0.012, rod([0, y + 0.012, 0.087], [0, y - 0.024, 0.107], 0.0075, 0.0112), mirror(ball(0.0115, y - 0.028, 0.095, 0.0085))), sm = smile * 0.006, mw = 0.021 + abs(smile) * 0.004 - open * 0.004, my = y - 0.062;
  const lips = join(0.004, mirror(rod([0.004, my + 0.0042, 0.0935], [mw, my + sm, 0.079], 0.0056, 0.003)), mirror(rod([0, my - 0.0072 + jaw * 1.5, 0.0905], [mw * 0.86, my - 0.003 + sm + jaw * 0.7, 0.0785], o.fem ? 0.0074 : 0.0066, 0.0035)));
  let f = join(0.03, ...k); f = join(0.009, join(0.016, f, nose), lips); f = cut(0.016, f, mirror(ball(EYE.x, y + 0.004, 0.103, 0.0205)));
  if (open <= 0.05) f = cut(0.004, f, mirror(rod([0, my - 0.0012, 0.1], [mw, my + sm - 0.0008, 0.082], 0.0012, 0.0008)));
  const ear = mirror(cut(0.008, egg(0.078 * w, y - 0.004, -0.012, 0.0115, 0.031, 0.019), egg(0.09 * w, y, -0.008, 0.01, 0.02, 0.011)));
  return { f: join(0.008, f, ear), my, jaw, y, w };
}
function headMeshes(o, face, cell) {
  const { open = 0, smile = 0, brow = 0 } = face, { f, my, jaw, y, w } = skull(o, open, smile), skin = hexc(o.skin), lip = hexc(o.lip), blush = mixc(skin, [0.86, 0.38, 0.3], 0.22), dark = [0.11, 0.025, 0.025];
  const inside = open > 0.05 ? egg(0, my - 0.001 + jaw * 0.75, 0.08, 0.0145 + open * 0.001, 0.0035 + open * 0.0125, 0.034) : null, neck = tube([[0, 1.4, -0.018, 0.062], [0, 1.49, -0.014, o.fem ? 0.041 : 0.05], [0, 1.6, -0.008, o.fem ? 0.04 : 0.05]]), all = inside ? cut(0.003, join(0.014, f, neck), inside) : join(0.014, f, neck);
  const color = (X, Y, Z) => { const ax = abs(X), dy = Y - my - jaw * 0.6, l = 1 - ss(0.75, 1.12, hypot(ax / 0.0255, dy / (0.0105 + open * 0.013))); let c = mixc(skin, blush, (1 - ss(0.012, 0.04, hypot(ax - 0.042, Y - y + 0.03))) * 0.9 + (1 - ss(0.006, 0.018, hypot(X, Y - y + 0.026))) * 0.5); if (Z > 0.06) c = mixc(c, lip, l * 0.85); if (inside && inside(X, Y, Z) < 0.0012 && Z < 0.083) c = dark; if (o.stubble && Y < y - 0.03 && Z > -0.02) c = mixc(c, [0.42, 0.35, 0.32], 0.16 * ss(y - 0.035, y - 0.07, Y)); return c; };
  const bone = (X, Y) => [B.head, B.neck, ss(1.49, 1.575, Y)], out = [{ mesh: build(all, [-0.105, 1.4, -0.12, 0.105, 1.8, 0.13], cell, { color, bone, gloss: 0.3, skin: 1, ao: 0.03 }) }]; out[0].mesh.mat = (X, Y, Z, a, b, c, col) => (col[1] < 0.02 ? 0 : 0.3);
  // hair follows the skull: a hairline in front, over the ears, and down the back
  const hc = hexc(o.hair), strand = (X, Y, Z) => sin(Math.atan2(X, Z + 0.03) * 52 + noise3(X * 24, Y * 16, Z * 24, 3) * 4) * 0.0008 + noise3(X * 40, Y * 18, Z * 40, 5) * 0.003;
  let hair; if (o.long) { const cap = grow(egg(0, y + 0.034, -0.014, 0.079, 0.091, 0.1), 0.0125), fall = join(0.03, mirror(tube([[0.068, y + 0.05, 0.012, 0.03], [0.084, y - 0.03, 0.002, 0.029], [0.088, y - 0.12, 0.004, 0.027], [0.08, y - 0.185, 0.016, 0.014]], 0.02)), egg(0, y - 0.06, -0.066, 0.092, 0.135, 0.046)), clear = join(0.02, egg(0, y - 0.04, 0.098, 0.062, 0.104, 0.082), ball(0, y - 0.17, 0.06, 0.055)); hair = bump(cut(0.012, join(0.03, cap, fall), clear), strand); }
  else { const top = join(0.03, grow(egg(0, y + 0.034, -0.013, 0.0765, 0.088, 0.097), 0.0055), egg(0.012, y + 0.102, 0.012, 0.054, 0.034, 0.078), egg(0.016, y + 0.106, 0.056, 0.036, 0.02, 0.026)), line = (X, Y, Z) => (y + 0.079 - max(0, 0.07 - Z) * 0.62 - max(0, 0.02 - Z) * 0.75 - ss(0.03, 0.055, abs(X)) * 0.006 * (Z > 0.03) + sin(X * 260 + 2) * 0.0012 - Y) * 0.7; hair = bump(cut(0.006, both(top, line), mirror(egg(0.082, y - 0.004, -0.006, 0.02, 0.034, 0.024))), (X, Y, Z) => sin(X * 190 + Z * 60 + noise3(X * 30, Y * 30, Z * 30, 3) * 5) * 0.0009 * ss(y + 0.06, y + 0.09, Y) + noise3(X * 90, Y * 40, Z * 90, 5) * 0.0011); }
  out.push({ mesh: build(hair, o.long ? [-0.14, y - 0.22, -0.14, 0.14, 1.84, 0.12] : [-0.11, y - 0.09, -0.135, 0.11, 1.84, 0.11], cell * 1.1, { color: (X, Y, Z) => mixc(hc, hc.map((v) => v * 1.25 + 0.01), 0.5 + 0.5 * sin(Math.atan2(X, Z + 0.03) * 52 + noise3(X * 24, Y * 16, Z * 24, 3) * 4)), bone: () => [B.head, B.head, 1], gloss: 0.3, ao: 0.03 }) });
  // brows lie on the skin: a band of the face, seen from the front
  const bx = [[0.0135, 0.0225 + brow * 0.0068 + (face.worry ? 0.006 : 0), o.fem ? 0.0024 : 0.0042], [0.031, 0.0285 + brow * 0.0075, o.fem ? 0.0024 : 0.0038], [0.0485, 0.021 + brow * 0.005 - (face.worry ? 0.003 : 0), 0.0012]], line = tube(bx.map(([a, b, q]) => [a, y + b, 0, q]), 0.008), arch = (X, Y, Z) => max(line(abs(X), Y, 0), 0.04 - Z);
  out.push({ mesh: build(both(grow(f, 0.0021), arch), [-0.06, y + 0.008, 0.045, 0.06, y + 0.052, 0.11], min(cell * 0.55, 0.0017), { color: hc.map((v) => v * 0.8), bone: () => [B.head, B.head, 1], gloss: 0.05, ao: 0 }) });
  if (open > 0.25) out.push({ mesh: build(both(egg(0, my + 0.0035, 0.066, 0.017, 0.006, 0.02), (a, b) => b - my - 0.006), [-0.02, my - 0.004, 0.044, 0.02, my + 0.012, 0.09], 0.0016, { color: [0.95, 0.94, 0.9], bone: () => [B.head, B.head, 1], gloss: 0.6, ao: 0 }) });
  void w; return out;
}
/** eyes and lids are moved every frame, so they look around and blink */
const eyeball = (iris) => { const m = orb(0, 0, 0, 1, '#f4f1ec', { seg: 32, rings: 40, gloss: 0.85, cast: 0 }), c = hexc(iris); for (let i = 0; i < m.n; i++) { const z = m.P[i * 3 + 1], a = Math.acos(clamp(z, -1, 1)), q = a < 0.2 ? [0.02, 0.02, 0.025] : a < 0.24 ? c.map((v) => v * 0.45) : a < 0.44 ? mixc(c.map((v) => min(1, v * 1.35)), c, (a - 0.24) / 0.2) : a < 0.49 ? c.map((v) => v * 0.35) : [0.95, 0.93, 0.91]; m.C.set(q.map((v) => v ** 2.2), i * 3); m.A[i] = 0.92; } return m; };
const lidMesh = (skin) => { const m = orb(0, 0, 0, 1, skin, { seg: 28, rings: 12, from: PI / 2, gloss: 0.25, skin: 1, cast: 0 }); m.two = 1; return m; };
const lash = (r, w, col) => { const m = orb(0, 0, 0, 1, col, { seg: 28, rings: 3, from: PI / 2 - w, to: PI / 2 + w, gloss: 0.1, cast: 0 }); m.two = 1; return m; };

// ── body ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
function bodyShapes(o) {
  const F = o.fem, w = F ? 0.88 : 1, torso = join(0.09, egg(0, 1.32, -0.005, 0.158 * w, 0.17, 0.108), egg(0, 1.12, 0, F ? 0.118 : 0.145, 0.16, F ? 0.09 : 0.104), egg(0, 0.95, -0.006, F ? 0.158 : 0.152, 0.115, 0.108), mirror(rod([0.02, 1.445, -0.018], [0.142 * w, 1.408, -0.014], 0.046, 0.052)), mirror(ball(F ? 0.066 : 0.072, F ? 1.292 : 1.325, 0.058, F ? 0.058 : 0.052)));
  const leg = mirror(join(0.03, rod([0.084, 0.9, 0], [0.092, 0.505, 0.008], 0.08, 0.056), rod([0.092, 0.505, 0.004], [0.097, 0.09, -0.016], 0.056, 0.048))); return { torso, leg, w };
}
const byHeight = (y) => (y > 1.16 ? [B.chest, B.spine, ss(1.16, 1.26, y)] : [B.spine, B.pelvis, ss(1.0, 1.1, y)]);
const legOf = (x, y) => { const l = x > 0 ? B.legL : B.legR; return y > 0.66 ? [B.pelvis, l, max(ss(0.8, 0.985, y), (1 - ss(0, 0.03, abs(x))) * ss(0.76, 0.86, y))] : [l, l + 1, ss(0.44, 0.57, y)]; };
const ORDER = 17;                                     // extra bones for sleeves, which have their own rest pose
export const SLV = { R: ORDER, L: ORDER + 1 };
function clothes(o, cell) {
  const { torso, leg, w } = bodyShapes(o), folds = (x, y, z) => (sin(y * 44 + noise3(x * 9, y * 5, z * 9, 1) * 5 + x * 13) * 0.0016 + noise3(x * 17, y * 12, z * 17, 2) * 0.004) * (0.5 + ss(1.26, 1.0, y)), sx = 0.17 * w, dir = [sin(REST), -cos(REST)], L = o.sleeve || 0.17, S = (l) => [sx + dir[0] * l, 1.415 + dir[1] * l, -0.012], hem = o.hem ?? 0.875;
  const arm = mirror(rod(S(-0.01), S(L), 0.06 * (o.fem ? 0.88 : 1), (L > 0.2 ? 0.05 : 0.061) * (o.fem ? 0.9 : 1))), end = mirror((x, y) => (x - sx) * dir[0] + (y - 1.415) * dir[1] - L), top = join(0.045, (x, y, z) => torso(x, y, z) - 0.0125 - 0.013 * ss(1.08, 0.92, y), both(arm, end)), collar = cut(0.014, bump(top, folds), tube([[0, 1.62, 0.03, 0.068], [0, 1.475, o.vneck ? 0.05 : 0.004, 0.066], [0, 1.44, o.vneck ? 0.085 : 0.02, o.vneck ? 0.05 : 0.04]])), shirt = both(collar, (x, y) => hem - y + sin(x * 21) * 0.003), sc = hexc(o.shirt);
  const boneShirt = (x, y) => { const s = x > 0 ? 'L' : 'R', t = (abs(x) - sx) * dir[0] + (y - 1.415) * dir[1]; const k = ss(-0.055, 0.07, t) * ss(-0.105, -0.06, (abs(x) - sx) * -dir[1] + (y - 1.415) * dir[0]); return k > 0.001 ? [SLV[s], B.chest, k] : byHeight(y); };
  const pants = bump(both(join(0.035, grow(egg(0, 0.95, -0.006, o.fem ? 0.156 : 0.15, 0.115, 0.106), 0.007), leg), (x, y) => 0.075 - y), (x, y, z) => noise3(x * 13, y * 9, z * 13, 4) * 0.005 + sin(y * 60 + x * 20) * 0.002 * (ss(0.3, 0.1, y) + ss(0.09, 0.02, abs(y - 0.5)))), pc = hexc(o.pants);
  const shoe = mirror(join(0.02, rod([0.097, 0.05, -0.052], [0.1, 0.044, 0.06], 0.04, 0.036), rod([0.1, 0.036, 0.05], [0.106, 0.031, 0.128], 0.038, 0.032), rod([0.097, 0.04, -0.03], [0.097, 0.1, -0.022], 0.038, 0.042))), flat = both(shoe, (x, y) => -y), kc = hexc(o.shoe);
  return [{ mesh: build(shirt, [-0.42, 0.85, -0.17, 0.42, 1.5, 0.17], cell * 1.4, { color: (x, y, z) => mixc(sc, sc.map((v) => v * 0.86), 0.5 + 0.3 * noise3(x * 70, y * 70, z * 70, 6)), bone: boneShirt, gloss: 0.04, ao: 0.06 }) },
    { mesh: build(pants, [-0.21, 0.06, -0.15, 0.21, 1.08, 0.15], cell * 1.9, { color: (x, y, z) => mixc(pc, pc.map((v) => min(1, v * 1.25 + 0.02)), 0.4 + 0.35 * noise3(x * 60, y * 40, z * 60, 8)), bone: legOf, gloss: 0.05, ao: 0.06 }) },
    { mesh: build(flat, [-0.16, -0.004, -0.11, 0.16, 0.16, 0.18], cell * 1.2, { color: (x, y) => (y < 0.021 ? [0.93, 0.92, 0.89] : kc), bone: (x, y) => [x > 0 ? B.footL : B.footR, x > 0 ? B.shinL : B.shinR, 1 - ss(0.085, 0.13, y)], gloss: 0.18, ao: 0.03 }) }];
}
/** one arm around its shoulder at 0, hanging down; s = side. grip: 0 loose, 1 fist, 2 pointing */
function armMeshes(o, s, grip, cell) {
  const k = o.fem ? 0.9 : 1.1, skin = hexc(o.skin), nail = mixc(skin, [0.95, 0.66, 0.6], 0.4), limb = join(0.02, rod([0, 0, 0], [0, -0.28, 0], 0.045 * k, 0.038 * k), rod([0, -0.28, 0], [0, -0.53, 0.008], 0.0385 * k, 0.026 * k), egg(s * 0.004, -0.35, 0.002, 0.037 * k, 0.075, 0.038 * k)), y = -0.53, palm = join(0.016, rod([0, y, 0.008], [0, y - 0.045, 0.01], 0.022 * k, 0.026 * k), brick(0, y - 0.052, 0.011, 0.0145 * k, 0.034, 0.034 * k, 0.012));
  const fingers = [0, 1, 2, 3].map((i) => { const z = 0.037 - i * 0.0175, len = [0.066, 0.074, 0.069, 0.054][i], c = grip === 1 || (grip === 2 && i) ? 1.75 : 0.16 + i * 0.07, r = (0.0088 - (i === 3) * 0.0013) * k; let a = c * 0.55, px = 0, py = y - 0.082; const P = [[px, py, z * k + 0.004, r]]; for (const u of [0.45, 0.32, 0.23]) { px -= s * sin(a) * len * u; py -= cos(a) * len * u; P.push([px, py, z * k * 0.96 + 0.004, r * 0.93]); a += c * 0.8; } return tube(P); });
  const th = grip === 1 || grip === 2 ? [[0, y - 0.022, 0.034 * k, 0.012 * k], [-s * 0.022, y - 0.06, 0.042 * k, 0.0105 * k], [-s * 0.034, y - 0.08, 0.018 * k, 0.0092 * k]] : [[0, y - 0.018, 0.03 * k, 0.012 * k], [-s * 0.012, y - 0.05, 0.053 * k, 0.0105 * k], [-s * 0.018, y - 0.079, 0.06 * k, 0.009 * k]], hand = join(0.007, palm, ...fingers, tube(th, 0.006)), b = s < 0 ? 5 : 8;
  return [{ mesh: build(limb, [-0.06, -0.545, -0.06, 0.06, 0.05, 0.06], cell * 1.5, { color: skin, bone: (x, q) => (q > -0.4 ? [b, b + 1, ss(-0.335, -0.225, q)] : [b + 1, b + 1, 1]), gloss: 0.25, skin: 1, ao: 0.04 }), arm: s }, { mesh: build(hand, [-0.075, y - 0.17, -0.045, 0.075, y + 0.022, 0.085], cell * 0.85, { color: (x, q) => mixc(skin, nail, ss(y - 0.12, y - 0.16, q) * 0.5), bone: (x, q) => [b + 1, b + 2, ss(y - 0.02, y + 0.012, q)], gloss: 0.28, skin: 1, ao: 0.02 }), arm: s }];
}

export const LOOKS_OF = {
  man: { skin: '#d9a184', lip: '#b8705f', hair: '#3a2a20', iris: '#5d7f8f', shirt: '#4f7ea6', pants: '#3b4252', shoe: '#5a4636', stubble: 1, hem: 0.885 },
  woman: { fem: 1, skin: '#c98d6c', lip: '#a8524c', hair: '#2b1b16', iris: '#6a4a30', shirt: '#cf7f4e', pants: '#4a5d78', shoe: '#e4dfd6', long: 1, vneck: 1, sleeve: 0.2, hem: 0.9 },
};
const kept = new Map(), once = (key, fn) => { let v = kept.get(key); if (!v) kept.set(key, (v = fn())); return v; };
const FACES = { calm: {}, happy: { smile: 1, open: 0.35, brow: 0.3 }, shock: { open: 1, brow: 1.4, smile: -0.2 }, talk: { open: 0.5, brow: 0.35 }, hurt: { smile: -1, open: 0.3, worry: 1 }, worry: { smile: -0.8, worry: 1, brow: 0.5 } };

/** the meshes and matrices of one person: who = man | woman, p = pose, grips and mood; fine = close to the camera */
export function person(who, p, t, { fine = 0, ghost = null } = {}) {
  const o = LOOKS_OF[who] || LOOKS_OF.man, cell = fine ? 0.0027 : 0.0046, w = o.fem ? 0.88 : 1, M = pose(p, w), place = M.map((_, i) => inPlace(M, i)); place[SLV.R] = sleeve(M, 5, -1, w); place[SLV.L] = sleeve(M, 8, 1, w); void ghost;
  const face = p.talk ? (sin(t * 17) + sin(t * 11.3) > 0.1 ? 'talk' : 'calm') : p.mood || 'calm', key = `${who}|${cell}`, parts = [];
  for (const q of once(`${key}|head|${face}`, () => headMeshes(o, FACES[face], cell))) parts.push({ mesh: q.mesh, bones: place });
  for (const q of once(`${key}|cloth`, () => clothes(o, 0.0062))) parts.push({ mesh: q.mesh, bones: place });
  const arms = M.slice(); for (const i of [6, 9]) arms[i] = mul(M[i], move(0, 0.28, 0)); for (const i of [7, 10]) arms[i] = mul(M[i], move(0, 0.53, -0.008));
  for (const [s, g] of [[-1, p.gripR || 0], [1, p.gripL || 0]]) for (const q of once(`${key}|arm|${s}|${g}`, () => armMeshes(o, s, g, 0.0054))) parts.push({ mesh: q.mesh, bones: arms });
  // eyes: r is the ball, lids turn around it
  const H = place[B.head], wide = ['shock'].includes(face) ? 0.3 : 0, bl = p.asleep ? 1 : max((t + 0.9) % 3.7 < 0.13 ? 1 : 0, 0), up = p.asleep ? 1 : bl, look = p.look || [0, 0], ball1 = once(`${who}|eye`, () => eyeball(o.iris)), lid = once(`${who}|lid`, () => lidMesh(o.skin)), rim = once(`${who}|lash`, () => lash(1, o.fem ? 0.075 : 0.05, o.fem ? '#1b1210' : '#4a2f26'));
  for (const s of [-1, 1]) { const at = chain(H, move(s * EYE.x, EYE.y, EYE.z)), r = EYE.r, z = (k) => [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0], open = -0.48 - wide + up * 1.26, low = PI + 0.36 + (wide ? 0.08 : 0) - up * 0.1; parts.push({ mesh: ball1, m: chain(at, ry(look[0] * 0.4), rx(PI / 2 - look[1] * 0.35), z(r)) }, { mesh: lid, m: chain(at, rx(open), z(r * 1.075)) }, { mesh: rim, m: chain(at, rx(open), z(r * 1.095)) }, { mesh: lid, m: chain(at, rx(low), z(r * 1.06)) }); }
  return { parts, M, place };
}
/** a plain see-through body for X-ray pictures */
export function shell(who, cell = 0.011) { const o = LOOKS_OF[who] || LOOKS_OF.man; return once(`${who}|shell`, () => { const { torso, leg } = bodyShapes(o), { f } = skull(o), neck = tube([[0, 1.4, -0.018, 0.062], [0, 1.6, 0, 0.054]]), foot = mirror(join(0.02, rod([0.097, 0.045, -0.045], [0.103, 0.034, 0.11], 0.036, 0.028), rod([0.097, 0.04, -0.03], [0.097, 0.12, -0.02], 0.034, 0.042))), dir = [sin(REST), -cos(REST)], S = (l) => [0.17 + dir[0] * l, 1.415 + dir[1] * l, -0.012]; return { body: build(join(0.04, torso, leg, neck, foot, mirror(rod(S(-0.01), S(0.17), 0.055, 0.044))), [-0.42, 0, -0.16, 0.42, 1.6, 0.18], cell, { color: [0.45, 0.75, 0.95], gloss: 0.4, ao: 0, cast: 0, bone: (x, y) => { const t = (abs(x) - 0.17) * dir[0] + (y - 1.415) * dir[1], k = ss(-0.055, 0.07, t) * ss(-0.105, -0.06, (abs(x) - 0.17) * -dir[1] + (y - 1.415) * dir[0]); if (k > 0.001) return [x > 0 ? SLV.L : SLV.R, B.chest, k]; if (y > 1.0) return byHeight(y); if (y < 0.13) return [x > 0 ? B.footL : B.footR, x > 0 ? B.shinL : B.shinR, 1 - ss(0.085, 0.13, y)]; return legOf(x, y); } }), head: build(f, [-0.105, 1.5, -0.12, 0.105, 1.79, 0.13], cell * 0.6, { color: [0.45, 0.75, 0.95], gloss: 0.4, ao: 0, cast: 0, bone: () => [B.head, B.head, 1] }), arms: [-1, 1].map((s) => armMeshes({ ...o, skin: '#73bff2' }, s, 0, 0.0062).map((q) => { q.mesh.cast = 0; q.mesh.skin = 0; return q.mesh; })) }; }); }
export { once, inPlace, JOINT, ss, skull };
