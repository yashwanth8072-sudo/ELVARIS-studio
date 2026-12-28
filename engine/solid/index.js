// The 3D cast: every person, organ and cutaway a script can ask for by name ("3d man walking", "3d heart cutaway"...).
// Each one is posed for the moment, rendered to a picture and handed to the stage like any other object.
import { clamp } from '../core.js';
import { person, pose, shell, skull, LOOKS_OF, B, SLV, once, inPlace } from './people.js';
import * as body from './body.js';
import { THINGS, PROPS } from './things.js';
import { orb } from './mesh.js';
import { render, toCanvas, chain, move, rx, ry, rz, size, mul } from './render.js';

const { sin, cos, abs, max, min, PI } = Math, S1 = (t, f, a, o = 0) => sin(t * f + o) * a;
/** the camera all standing people share with the 3D places: eye height and distance in metres */
export const EYE_LEVEL = 1.15, DISTANCE = 4, TALL = 2.3 / 1.76, FEET = 0.94;

// ── poses: arms [forward, out, twist] (twist < 0 turns the hand inwards), elbows, legs, knees ─────────────────────────
const calm = (t) => ({ chest: [S1(t, 1.7, 0.012), 0, 0], hip: [0, 0.1, S1(t, 0.8, 0.008)], head: [S1(t, 0.9, 0.02), S1(t, 0.6, 0.09) - 0.06, 0], armR: [0.03, 0.1, -0.15], armL: [0.05, 0.12, -0.15], elbowR: 0.24, elbowL: 0.3, legR: [0, 0.05], legL: [0, 0.07], look: [S1(t, 0.6, 0.35), 0] });
const stride = (t, f, a, k) => { const s = sin(t * f), c = cos(t * f); return { legR: [s * a, 0.02], legL: [-s * a, 0.02], kneeR: 0.12 + max(0, c) * k, kneeL: 0.12 + max(0, -c) * k, footR: -0.1 + s * 0.2, footL: -0.1 - s * 0.2 }; };
export const POSES = {
  '': (t) => calm(t),
  talking: (t) => ({ ...calm(t), talk: 1, armR: [0.52 + S1(t, 2.7, 0.14), 0.2, -0.35 + S1(t, 2.1, 0.2)], elbowR: 1.35 + S1(t, 3.1, 0.22), armL: [0.4 + S1(t, 2.3, 0.12, 2), 0.18, -0.4], elbowL: 1.25 + S1(t, 2.6, 0.25, 1), head: [S1(t, 2.2, 0.05), S1(t, 1.1, 0.13), S1(t, 1.6, 0.03)] }),
  walking: (t) => ({ ...stride(t, 5.6, 0.48, 0.85), hip: [0.03, 0.72, 0], chest: [0, S1(t, 5.6, 0.12), 0], head: [0, -0.3, 0], armR: [-S1(t, 5.6, 0.5), 0.08, 0], armL: [S1(t, 5.6, 0.5), 0.08, 0], elbowR: 0.45, elbowL: 0.45 }),
  running: (t) => ({ ...stride(t, 10.5, 0.92, 1.65), hip: [0.2, 0.78, 0], chest: [0.05, S1(t, 10.5, 0.24), 0], head: [-0.16, -0.3, 0], armR: [-S1(t, 10.5, 0.95), 0.12, 0], armL: [S1(t, 10.5, 0.95), 0.12, 0], elbowR: 1.6, elbowL: 1.6, gripR: 1, gripL: 1, mood: 'worry', dy: abs(cos(t * 10.5)) * 0.07 }),
  pointing: (t) => ({ ...calm(t), mood: 'happy', armL: [0.42 + S1(t, 2, 0.04), 1.28, 0], elbowL: 0.12, gripL: 2, handL: [0, 0, 0], hip: [0, 0.12, 0], head: [0, 0.28, 0], look: [0.5, 0], armR: [-0.1, 0.32, -0.9], elbowR: 1.25 }),
  thinking: (t) => ({ ...calm(t), armR: [0.98, 0.02, -0.55], elbowR: 2.33 + S1(t, 1.4, 0.03), gripR: 1, armL: [0.45, 0.02, -1.05], elbowL: 1.45, head: [0.02, 0.16, 0.09 + S1(t, 0.8, 0.03)], look: [0.55, 0.75], brow: 1 }),
  shocked: (t) => ({ ...calm(t), mood: 'shock', chest: [-0.1, 0, 0], armR: [0.8 + S1(t, 15, 0.015), 0.34, 0.12], armL: [0.8 + S1(t, 15, 0.015, 1), 0.34, 0.12], elbowR: 2.12, elbowL: 2.12, look: [0, 0], head: [-0.05, 0, S1(t, 13, 0.008)] }),
  happy: (t) => ({ ...calm(t), mood: 'happy', armR: [0.15, 2.5 + S1(t, 7, 0.08), 0.9], armL: [0.15, 2.5 - S1(t, 7, 0.08), 0.9], elbowR: 0.5, elbowL: 0.5, gripR: 1, gripL: 1, dy: max(0, sin(t * 7)) * 0.07, chest: [-0.08, 0, 0] }),
  headache: (t) => ({ ...calm(t), mood: 'hurt', armR: [0.25, 1.85, 1.25], armL: [0.25, 1.85, 1.25], elbowR: 2.32, elbowL: 2.32, head: [0.16 + S1(t, 2, 0.04), S1(t, 2.4, 0.07), 0], spine: [0.08, 0, 0], asleep: sin(t * 1.1) > -0.2 }),
  'stomach ache': (t) => ({ ...calm(t), mood: 'hurt', armR: [0.42, 0.05, -1.05], armL: [0.36, 0.05, -1.05], elbowR: 1.42, elbowL: 1.5, spine: [0.2 + S1(t, 2, 0.03), 0, 0], chest: [0.16, 0, 0], head: [0.05, 0.1, 0], legR: [0.18, 0.03], legL: [0.18, 0.03], kneeR: 0.3, kneeL: 0.3, footR: -0.12, footL: -0.12 }),
  sitting: (t) => ({ ...calm(t), hip: [0, 0.5, 0], spine: [-0.05, 0, 0], legR: [1.5, 0.1], legL: [1.5, 0.1], kneeR: 1.5, kneeL: 1.5, armR: [0.5, 0.06, -0.3], armL: [0.5, 0.06, -0.3], elbowR: 0.95, elbowL: 0.95, head: [0, -0.25, 0], dy: -0.405, free: 1, prop: 'chair' }),
  sleeping: (t) => ({ hip: [0, 0, PI / 2], dx: -0.12, dy: -0.27, chest: [0.1 + S1(t, 1.5, 0.015), 0, 0], legR: [0.55, 0], legL: [0.38, 0], kneeR: 0.95, kneeL: 0.75, armR: [1.0, 0, -0.4], armL: [0.75, 0, -0.3], elbowR: 1.5, elbowL: 1.2, head: [0.12, 0, 0], asleep: 1, free: 1, prop: 'bed' }),
  eating: (t) => { const u = 0.5 + 0.5 * sin(t * 2.6); return { ...calm(t), talk: 1, armR: [0.78 + u * 0.22, 0.12, -0.42], elbowR: 1.55 + u * 0.62, armL: [0.62 + u * 0.22, 0.12, -0.42], elbowL: 1.6 + u * 0.6, look: [0, -0.4], head: [0.08, 0, 0], prop: 'burger' }; },
  phone: (t) => ({ ...calm(t), armR: [0.62, 0.05, -0.5], elbowR: 1.62, armL: [0.3, 0.05, -0.9], elbowL: 1.5 + S1(t, 6, 0.03), head: [0.3, 0.02, 0], look: [S1(t, 2.2, 0.2), -0.7], prop: 'phone' }),
  falling: (t) => ({ hip: [-0.5 + S1(t, 2.4, 0.15), 0.6, 0.9 + S1(t, 1.7, 0.2)], armR: [1.9 + S1(t, 8, 0.3), 0.8, 0], armL: [1.5 + S1(t, 7, 0.35, 2), 1.0, 0], elbowR: 0.5, elbowL: 0.6, legR: [0.8 + S1(t, 6, 0.3), 0.2], legL: [-0.1 + S1(t, 6.5, 0.3, 2), 0.25], kneeR: 0.9, kneeL: 0.6, mood: 'shock', free: 1, dy: 0.05, air: 1 }),
};
/** lets the lowest shoe rest on the floor, and small bodies lie and sit on furniture of the usual size */
function stand(p, o = {}) { const z = o.size || 1; if (p.prop === 'chair') return { ...p, dy: (0.49 + 0.055 * z) / z - 0.95 }; if (p.prop === 'bed') return { ...p, dx: (-0.82 + 0.7 * z) / z, dy: (0.47 + 0.21 * z) / z - 0.95 }; if (p.free) return p; const M = pose(p, o); let low = 9; for (const i of [B.footL, B.footR]) { const F = inPlace(M, i), s = i === B.footL ? 1 : -1; for (const z of [-0.085, 0.14]) low = min(low, F[4] * 0.1 * s + F[6] * z + F[7]); } return { ...p, dy: (p.dy || 0) * 2 - low / z }; }

function propParts(p, M) {
  if (!p.prop) return []; const list = once(`prop|${p.prop}`, PROPS[p.prop]); let m = null; if (p.prop === 'chair') m = ry(p.hip[1]);
  if (p.prop === 'phone') m = chain(M[B.handR], move(0.035, -0.09, 0.02), rz(0.2), ry(PI / 2)); if (p.prop === 'burger') { const a = M[B.handR], b = M[B.handL], q = (H) => [0.03 * 0, -0.075, 0.03].reduce((o, v, k) => o.map((r, i) => r + H[i * 4 + k] * v), [H[3], H[7], H[11]]), u = q(a), v = q(b); m = chain(move((u[0] + v[0]) / 2, (u[1] + v[1]) / 2 + 0.01, (u[2] + v[2]) / 2 + 0.015), rx(0.3), size(p.small || 1)); }
  return list.map((mesh) => ({ mesh, m }));
}
/** the see-through person: skeleton and organs inside, one organ can be picked out */
function xray(p, t, pick) {
  const M = pose(p), place = M.map((_, i) => inPlace(M, i)); place[SLV.R] = chain(M[5], rz(0.72), move(0.17, -1.415, 0.012)); place[SLV.L] = chain(M[8], rz(-0.72), move(-0.17, -1.415, 0.012)); const over = { brain: 0, heart: 2, lungs: 2 }[pick], parts = body.skeleton().map((mesh, i) => ({ mesh, bones: place, ...(i === over ? { ghost: { a: 0.16, rim: 0.5 } } : {}) })), beat = pulse(t);
  for (const k of Object.keys(body.ORGAN)) { if (pick && pick !== k && ['lungs', 'liver', 'guts'].includes(k)) continue; const o = body.SEAT[k], bone = { brain: 4, heart: 2, lungs: 2, guts: 0 }[k] ?? 1, s = (k === 'heart' ? 1 + beat * 0.07 : k === 'lungs' ? 1 + S1(t, 1.8, 0.025) : 1) * (pick === k ? 1.12 + S1(t, 5, 0.03) : 1); if (pick === 'brain' || !(k === 'brain')) parts.push({ mesh: body.ORGAN[k](), m: chain(place[bone], move(...o), size(s)) }); }
  const g = { a: 0.1, rim: 0.95 }, sh = shell('man'), arms = M.slice(); for (const i of [6, 9]) arms[i] = mul(M[i], move(0, 0.28, 0)); for (const i of [7, 10]) arms[i] = mul(M[i], move(0, 0.53, -0.008)); parts.push({ mesh: sh.body, bones: place, ghost: g }, { mesh: sh.head, bones: place, ghost: g }); for (const a of sh.arms) for (const mesh of a) parts.push({ mesh, bones: arms, ghost: g }); return { parts, place };
}
const pulse = (t) => { const u = (t * 1.15) % 1; return u < 0.16 ? sin((u / 0.16) * PI) : u > 0.24 && u < 0.4 ? sin(((u - 0.24) / 0.16) * PI) * 0.55 : 0; };
const turn = (t, base = 0, a = 0.35) => ry(base + sin(t * 0.7) * a);

// ── how each member is framed ────────────────────────────────────────────────────────────────────────────────────────
const upright = (who, name, more = {}) => ({ solid: 1, person: 1, view: { w: 2.5, up: 2.35, down: 0.42, k: 1, ...more }, make(t) { const p = stand(POSES[name](t), LOOKS_OF[who]), q = person(who, p, t); q.parts.push(...propParts({ ...p, small: LOOKS_OF[who].size }, q.M)); return q; } });
const close = (who, mood) => ({ solid: 1, bust: 1, make: (t) => person(who, { ...calm(t), hip: [0, 0.16, 0], head: [S1(t, 1.3, 0.03), S1(t, 0.8, 0.1) - 0.04, S1(t, 0.9, 0.02)], ...(mood ? { mood, look: [0, 0] } : { talk: 1 }) }, t, { fine: 1 }), ...portrait(LOOKS_OF[who]), fade: 1 });
const portrait = (o) => { const z = o.size || 1, tall = o.hat || o.space || o.cut === 'afro' || o.cut === 'bun' ? 0.76 : 0.62; return { at: [0, z * (tall > 0.7 ? 1.61 : 1.56) + (o.old ? -0.012 : 0)], tall: tall * z * (o.head || 1) }; };
/** things around 0: tall = metres (or units) that fill the frame from top to bottom */
const thing = (tall, make, more = {}) => ({ solid: 1, tall, at: [0, 0], make: (t) => ({ parts: make(t) }), ...more });
const part = (mesh, m) => ({ mesh, m });
const XR = { brain: [1.58, 0.72], heart: [1.33, 0.86], lungs: [1.33, 0.86], stomach: [1.2, 0.86], liver: [1.2, 0.86], kidneys: [1.14, 0.86], intestines: [1.05, 0.9] };
const flowing = (t) => { const out = []; for (let i = 0; i < 15; i++) { const v = 0.2 + ((i * 37) % 11) * 0.012, x = ((((i * 0.618 + t * v) % 1) + 1) % 1) * 2.2 - 1.1, y = ((i * 0.37) % 1) * 0.36 - 0.18 + S1(t, 1.3, 0.02, i), z = -0.13 + ((i * 0.53) % 1) * 0.24; out.push(part(body.redCell(), chain(move(x, y, z), rx(t * 0.9 + i * 1.7), rz(t * 0.6 + i)))); } const x = ((t * 0.13 + 0.45) % 1) * 2.1 - 1.05; out.push(part(body.whiteCell(), chain(move(x, 0.03 + S1(t, 0.9, 0.03), 0.02), ry(t * 0.7), rx(t * 0.4)))); return out; };

export const SOLID = {};
const named = (k) => (k === 'phone' ? 'using phone' : k), FRAME = { sleeping: { k: 0.94, w: 2.9 }, happy: { k: 0.92 }, falling: { k: 0.95, down: 0.6, w: 2.9 }, sitting: { k: 1.12 } };
export const PEOPLE = Object.keys(LOOKS_OF), POSE_NAMES = [...Object.keys(POSES).filter(Boolean).map(named), 'face', 'shocked face'];
for (const who of PEOPLE) { for (const k of Object.keys(POSES)) SOLID[`3d ${who}${k ? ` ${named(k)}` : ''}`] = upright(who, k, FRAME[k]); SOLID[`3d ${who} face`] = close(who); SOLID[`3d ${who} shocked face`] = close(who, 'shock'); }
Object.assign(SOLID, {
  '3d x ray body': { solid: 1, person: 1, view: { w: 2.2, up: 2.1, down: 0.3, k: 1 }, make: (t) => xray(stand({ ...calm(t), hip: [0, S1(t, 0.7, 0.45), 0] }), t) },
  '3d x ray body walking': { solid: 1, person: 1, view: { w: 2.2, up: 2.1, down: 0.3, k: 1 }, make: (t) => xray(stand(POSES.walking(t)), t) },
  '3d skeleton': { solid: 1, person: 1, view: { w: 2.2, up: 2.1, down: 0.3, k: 1 }, make: (t) => { const p = stand({ ...calm(t), hip: [0, S1(t, 0.7, 0.5), 0] }), M = pose(p), place = M.map((_, i) => inPlace(M, i)); return { parts: body.skeleton().map((mesh) => ({ mesh, bones: place })) }; } },
  '3d skull': thing(0.3, (t) => [{ mesh: body.skeleton()[0], m: chain(turn(t, -0.3), move(0, -1.645, 0)) }]),
  '3d brain': thing(0.18, (t) => [part(body.brain(), chain(turn(t, 0.75, 0.5), move(0, 0.012, 0)))]),
  '3d heart': thing(0.235, (t) => [part(body.heart(), chain(turn(t, -0.1), move(0, -0.024, 0), size(1 + pulse(t) * 0.06, 1 + pulse(t) * 0.04, 1 + pulse(t) * 0.06)))]),
  '3d lungs': thing(0.36, (t) => [part(body.lungs(), chain(turn(t, 0, 0.3), move(0, -0.035, 0), size(1 + S1(t, 2, 0.04), 1 + S1(t, 2, 0.02), 1 + S1(t, 2, 0.05))))]),
  '3d stomach': thing(0.29, (t) => [part(body.stomach(), chain(turn(t, 0, 0.35), move(0, -0.008, 0), size(1 + S1(t, 2.4, 0.02), 1 - S1(t, 2.4, 0.02), 1)))]),
  '3d eyeball': thing(0.86, (t) => [part(body.eye(), chain(ry(-0.62 + S1(t, 0.8, 0.4)), rx(S1(t, 0.6, 0.12)), move(0, 0, 0.1)))]),
  '3d tooth': thing(1.02, (t) => [part(body.tooth(0), turn(t, 0.2, 0.7))]),
  '3d virus': thing(1.05, (t) => [part(body.virus(), chain(ry(t * 0.5), rx(t * 0.3), size(1 + S1(t, 2, 0.015))))]),
  '3d blood cells': thing(0.62, (t) => Array.from({ length: 9 }, (_, i) => part(body.redCell(), chain(move(sin(i * 2.4) * 0.2 * (0.4 + (i % 3) * 0.4) + S1(t, 0.8, 0.02, i), cos(i * 2.4) * 0.2 * (0.4 + (i % 3) * 0.4) + S1(t, 0.9, 0.02, i * 2), -0.1 + (i % 4) * 0.07), rx(t * 0.8 + i * 1.3), rz(t * 0.5 + i))))),
  '3d head cutaway': thing(0.42, (t) => { const f = () => skull(LOOKS_OF.man).f, tube = body.headCut(once('head shape', () => neckOn(f()))), m = chain(ry(-1.22 + S1(t, 0.7, 0.2)), move(0, -1.605, -0.01)); return [part(tube, m), part(body.headHair(), m)]; }),
  '3d skin cutaway': thing(1.34, (t) => { const m = chain(rx(0.16), ry(-0.3 + S1(t, 0.6, 0.18)), move(0, -0.13, 0)); return [part(body.skinBlock(), m), part(body.skinHairs(), m)]; }, { wide: 1 }),
  '3d blood vessel cutaway': thing(1.5, (t) => [part(body.vessel()), ...flowing(t)], { wide: 1.6 }),
  '3d stomach cutaway': thing(0.29, (t) => { const m = chain(turn(t, 0, 0.16), move(0, -0.008, 0)); return [part(body.stomachCut(), m), part(body.acid(), m), ...[0, 1, 2, 3].map((i) => part(once(`bite${i}`, () => orb(0, 0, 0, [0.0085 - i * 0.001, 0.006, 0.006], ['#8a4b2b', '#c98a3f', '#7fae45', '#b5402e'][i], { seg: 12, rings: 8 })), chain(m, move(0.005 + i * 0.015, -0.015 + S1(t, 2, 0.003, i * 2), 0.006), rz(t * 0.6 + i))))]; }),
  '3d tooth cutaway': thing(1.12, (t) => { const m = chain(turn(t, 0.1, 0.18), move(0, 0.05, 0)); return [part(body.tooth(1), m), part(body.gum(1), m)]; }, { wide: 1 }),
  '3d ground cutaway': thing(1.5, (t) => { const m = chain(rx(0.22), ry(-0.32 + S1(t, 0.6, 0.16)), move(0, 0.08, 0)); return [part(body.ground(), m), part(body.blades(), m)]; }, { wide: 1.35 }),
});
for (const [name, d] of Object.entries(THINGS)) SOLID[`3d ${name}`] = { solid: 1, thing: 1, tall: d.tall, at: d.at, floor: d.floor, make: (t) => ({ parts: d.parts(t) }) };
export const OBJECT_NAMES = Object.keys(THINGS);
const neckOn = (f) => { const neck = (x, y, z) => { const t = clamp((y - 1.38) / 0.22), r = 0.052, dx = x, dz = z + 0.018 - 0.012 * t; return Math.hypot(dx, dz) - r; }; return (x, y, z) => { const a = f(x, y, z), b = max(neck(x, y, z), y - 1.6), k = 0.02, h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }; };
for (const [k, [y, tall]] of Object.entries(XR)) SOLID[`3d x ray ${k}`] = { solid: 1, bust: 1, at: [0, y], tall, fade: 1, make: (t) => xray({ ...calm(t), hip: [0, S1(t, 0.7, 0.25), 0], head: [0, 0, 0] }, t, k === 'intestines' ? 'guts' : k) };
export const SOLID_NAMES = Object.keys(SOLID);

/** draw one member: (x, y) = 0,0 is the middle of its box, r half the box. Standing people have their feet near the box's floor */
function paint(c, S, id, r, t) {
  const d = SOLID[id], q = clamp(S.k * (S.view || 1), 0.3, 1.7), T = S.turn, yaw = T ? T.yaw * (d.bust ? 0.75 : 1) : 0, eye = T ? T.eye : EYE_LEVEL, R = Math.round(r * 2) / 2, key = `solid|${id}`, low = d.floor && S.low ? 1 : 0, old = S.cache.get(key); const long = d.bust && S.bleed ? 1 : 0; let v = old && old.t === t && old.R === R && old.q === q && old.long === long && old.low === low && old.yaw === yaw && old.eye === eye ? old : null;
  if (!v) {
    let w, h, cam, ox, oy; const { parts, place } = d.make(t);
    if (d.person) { const V = d.view, p = TALL * R * V.k; w = V.w * p; h = (V.up + V.down) * p; ox = -w / 2; oy = FEET * R - V.up * p; cam = { eye: [0, eye, DISTANCE], f: p * DISTANCE * q, cx: (w / 2) * q, cy: (V.up - eye) * p * q, yaw }; }
    else { const p = (R * 2 * (d.bust ? 1.18 : 1)) / d.tall, far = d.tall * (d.bust ? 3.4 : 3); w = R * 2 * (d.wide ? 1.6 * d.wide : 1.25) * (d.bust ? 1.35 : 1); h = R * 2 * (d.bust ? 1.24 : 1.2); if (long) { w *= 1.25; } ox = -w / 2; oy = -h / 2; cam = { eye: [d.at[0], low ? d.tall * 0.41 : d.at[1], far], f: p * far * q, cx: (w / 2) * q, cy: (h / 2) * q, yaw }; const lift = ((eye - EYE_LEVEL) / DISTANCE) * (d.bust ? 0.5 : 1); cam.eye[1] += lift * far; cam.cy -= lift * cam.f; if (long) h += R * 1.7; }
    const pic = render(parts, cam, Math.ceil(w * q), Math.ceil(h * q)); v = { t, R, q, long, low, yaw, eye, cv: pic && toCanvas(S.env.createCanvas, pic), x: ox + (pic?.x || 0) / q, y: oy + (pic?.y || 0) / q, w: (pic?.w || 0) / q, h: (pic?.h || 0) / q, feet: d.person && place && !POSES_FREE.test(id) ? [B.footL, B.footR].map((i) => { const F = place[i], s = i === B.footL ? 1 : -1; return [F[0] * 0.1 * s + F[2] * 0.03 + F[3], F[4] * 0.1 * s + F[6] * 0.03 + F[7], F[8] * 0.1 * s + F[10] * 0.03 + F[11]]; }) : null };
    // a portrait or an X-ray of the chest fades out instead of ending in a hard edge
    if (v.cv && d.fade && !long) { const x = v.cv.getContext('2d'), H = v.cv.height, g = x.createLinearGradient(0, H * 0.8, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)'); x.globalCompositeOperation = 'destination-out'; x.fillStyle = g; x.fillRect(0, H * 0.8, v.cv.width, H * 0.2 + 1); }
    S.cache.set(key, v);
  }
  if (v.feet) { const p = TALL * R * d.view.k; for (const [fx, y, fz] of v.feet) { const x = fx * cos(yaw) - fz * sin(yaw), z = fx * sin(yaw) + fz * cos(yaw), k = DISTANCE / (DISTANCE - z), a = clamp(1 - y * 5) * 0.62; c.save(); c.translate(x * p * k, FEET * R + eye * (k - 1) * p); c.scale(1, 0.26); S.glow(c, p * 0.03, 0, p * 0.2, '#1a1c22', a); c.restore(); } }
  if (low && v.cv) { c.save(); c.translate(v.x + v.w / 2, v.y + v.h - v.w * 0.07); c.scale(1, 0.2); S.glow(c, 0, 0, v.w * 0.62, '#1a1c22', 0.6); c.restore(); }
  if (v.cv) c.drawImage(v.cv, v.x, v.y, v.w, v.h);
}
const POSES_FREE = /sleeping|falling|sitting/;
for (const id of SOLID_NAMES) { SOLID[id].k = 1; SOLID[id].draw = (c, S, r, t) => paint(c, S, id, r, t); }

const WHO = [['old woman', /grand ?(ma|mother|mom)|granny|(old|elderly) (woman|lady)/], ['old man', /grand ?(pa|father|dad)|(old|elderly) (man|person)|elder/], ['doctor', /doctor|nurse|surgeon|medic /], ['scientist', /scientist|professor|researcher|inventor/], ['chef', /chef| cook |baker/], ['police officer', /police|cop |officer|guard/], ['firefighter', /fire ?(fighter|man)/], ['builder', /builder|construction|worker|plumber|mechanic/], ['farmer', /farmer/], ['businessman', /business ?man|boss|banker|lawyer|manager/], ['astronaut', /astronaut|space ?man|cosmonaut/], ['king', / king |emperor/], ['caveman', /cave ?man|neanderthal|prehistoric (man|human)|stone age/], ['young woman', /young woman|teenage girl/], ['young man', /young man|teenage|student/], ['girl', / girl|daughter/], ['boy', / boy|child| kid| son /], ['woman', /woman|lady|female|mother|wife/], ['man', / man | men |person|people|human|male|father|husband|guy/]];
/** other words for the modelled things */
const ALSO = { car: /automobile|taxi|vehicle/, airplane: /plane|aircraft|jet /, ship: /boat|liner|titanic/, television: / tv /, 'light bulb': /bulb|lamp/, 'mobile phone': /phone/, laptop: /computer|notebook/, padlock: / lock /, 'razor blade': /razor/, 'gold bars': /gold bar|bullion/, 'stack of money': /money|cash|dollar|bank ?note/, pill: /medicine|tablet|capsule/, syringe: /needle|injection|vaccine/, 'bottle of water': /bottle/, 'glass of water': /glass|cup of water/, 'cup of coffee': /coffee|mug|cup /, 'slice of pizza': /pizza/, 'ice cube': / ice /, bomb: /dynamite|explosive/, dog: /puppy/, cat: /kitten/, house: / home /, snake: /serpent|cobra|python/ };
/** the member a loose description means: "3d man running away", "3d old lady on her phone", "3d taxi" */
export function solidFor(words) {
  const s = ` ${words} `; if (!/ 3 ?d /.test(s)) return ''; const is = (r) => r.test(s), x = is(/x ?ray|see through|transparent/), cut = is(/cut|cross section|inside|slice|section|layers/), who = WHO.find(([, r]) => is(r))?.[0];
  const organ = is(/brain/) ? 'brain' : is(/heart/) ? 'heart' : is(/lung|breath/) ? 'lungs' : is(/stomach(?! ache)|belly|digest/) ? 'stomach' : is(/liver/) ? 'liver' : is(/kidney/) ? 'kidneys' : is(/intestin|gut|bowel/) ? 'intestines' : ''; if (x) return organ ? `3d x ray ${organ}` : is(/walk/) ? '3d x ray body walking' : '3d x ray body';
  if (!who && !(cut && is(/ground|tooth|teeth|skin/))) { const thing = OBJECT_NAMES.find((n) => s.includes(` ${n} `) || s.includes(` ${n}s `)) || Object.keys(ALSO).find((n) => is(ALSO[n])); if (thing) return `3d ${thing}`; }
  if (is(/skin|hair|pore/)) return '3d skin cutaway'; if (is(/vessel|vein|artery|blood ?stream/)) return '3d blood vessel cutaway'; if (is(/ground|soil|underground|earth/)) return '3d ground cutaway'; if (is(/tooth|teeth/)) return cut ? '3d tooth cutaway' : '3d tooth'; if (is(/ head /) && (cut || !who)) return '3d head cutaway'; if (is(/skeleton|bones/)) return '3d skeleton'; if (is(/skull/)) return '3d skull'; if (is(/virus|germ|microbe/)) return '3d virus'; if (is(/blood|cell/)) return '3d blood cells'; if (is(/eye ?ball| eye /) && !who) return '3d eyeball';
  if (organ && !is(/ache|pain/)) return organ === 'stomach' && cut ? '3d stomach cutaway' : ['brain', 'heart', 'lungs', 'stomach'].includes(organ) ? `3d ${organ}` : `3d x ray ${organ}`;
  const shock = is(/shock|scare|surpris|afraid|scream|terrif/), act = is(/face|close/) ? (shock ? 'shocked face' : 'face') : is(/ache|sick|pain|ill /) ? (is(/head/) ? 'headache' : 'stomach ache') : is(/run|chas|escap/) ? 'running' : is(/walk/) ? 'walking' : is(/fall|drop/) ? 'falling' : is(/sleep|asleep|bed|lying/) ? 'sleeping' : is(/ sit|chair/) ? 'sitting' : is(/eat|burger|food/) ? 'eating' : is(/phone|text|scroll/) ? 'using phone' : is(/point|show/) ? 'pointing' : is(/think|wonder|confus/) ? 'thinking' : shock ? 'shocked' : is(/happy|cheer|celebrat|win|smil|jump/) ? 'happy' : is(/talk|speak|explain|say/) ? 'talking' : ''; return `3d ${who || 'man'}${act ? ` ${act}` : ''}`;
}
/** in a 3D look, everyday pictures of people and organs become their 3D versions */
const PLAIN = { man: '', person: '', 'person-standing': '', 'man-standing': '', 'person-walking': 'walking', 'man-walking': 'walking', 'person-running': 'running', 'man-running': 'running', 'person-in-bed': 'sleeping', 'sleeping-face': 'sleeping', 'thinking-face': 'thinking', 'person-shrugging': 'thinking', 'man-shrugging': 'thinking', 'person-raising-hand': 'happy', 'man-raising-hand': 'happy', 'exploding-head': 'headache', 'face-screaming-in-fear': 'shocked face', 'face-with-open-mouth': 'shocked face', 'busts-in-silhouette': 'talking' }, PLAIN_W = { woman: '', 'woman-standing': '', 'woman-walking': 'walking', 'woman-running': 'running', 'woman-shrugging': 'thinking', 'woman-raising-hand': 'happy' }, ORG = { brain: '3d brain', 'anatomical-heart': '3d heart', lungs: '3d lungs', tooth: '3d tooth', eye: '3d eyeball', eyes: '3d eyeball', skull: '3d skull', microbe: '3d virus', stomach: '3d stomach' };
const PLAIN_T = { boy: 'boy', girl: 'girl', child: 'boy', 'old-man': 'old man', 'old-woman': 'old woman', 'older-person': 'old man', 'health-worker': 'doctor', scientist: 'scientist', cook: 'chef', 'police-officer': 'police officer', guard: 'police officer', firefighter: 'firefighter', 'construction-worker': 'builder', farmer: 'farmer', 'office-worker': 'businessman', student: 'young man', astronaut: 'astronaut', 'person-with-crown': 'king', automobile: 'car', 'oncoming-automobile': 'car', bus: 'bus', airplane: 'airplane', rocket: 'rocket', ship: 'ship', 'passenger-ship': 'ship', titanic: 'ship', house: 'house', toilet: 'toilet', bed: 'bed', chair: 'chair', television: 'television', clock: 'clock', 'mantelpiece-clock': 'clock', 'light-bulb': 'light bulb', 'mobile-phone': 'mobile phone', laptop: 'laptop', key: 'key', locked: 'padlock', 'kitchen-knife': 'knife', hammer: 'hammer', dagger: 'sword', razor: 'razor blade', magnet: 'magnet', battery: 'battery', coin: 'coin', 'gold-bars': 'gold bars', 'dollar-banknote': 'stack of money', pill: 'pill', syringe: 'syringe', 'hot-beverage': 'cup of coffee', hamburger: 'burger', pizza: 'slice of pizza', 'red-apple': 'apple', banana: 'banana', egg: 'egg', ice: 'ice cube', 'deciduous-tree': 'tree', 'full-moon': 'moon', moon: 'moon', bomb: 'bomb', dna: 'dna', robot: 'robot', dog: 'dog', cat: 'cat', shark: 'shark', snake: 'snake', spider: 'spider' };
export function solidOf(name) { name = name.replace(/ /g, '-'); if (ORG[name]) return ORG[name]; if (Object.hasOwn(PLAIN_T, name)) return `3d ${PLAIN_T[name]}`; for (const [T, w] of [[PLAIN, 'man'], [PLAIN_W, 'woman']]) if (Object.hasOwn(T, name)) return `3d ${w}${T[name] ? ` ${T[name]}` : ''}`; return ''; }
