// The scenes that are played inside the 3D world instead of in front of it: one character, a group, a duel and a change.
// Everybody has a place on the ground in metres; the camera decides where that is on the frame.
import { clamp, lerp, seg, pop, circle, alpha } from '../core.js';
import { actor, burstLines, EVENTS } from '../actors.js';
import { SPECIALS } from '../specials.js';
import { passerBy } from '../cast.js';
import { hero, setting } from '../scenes/objects.js';
import { heading, show } from '../scenes/base.js';
import { planShots, shotAt, aim } from './shots.js';
import { turned } from './index.js';

const BIG = /house|home|castle|building|tower|skyscraper|church|mosque|temple|pyramid|colosseum|stadium|factory|hospital|school|bank|store|ship$|titanic|mount|volcano|bridge|tree|ferris|taj|big-ben|statue|great-wall|tent|submarine|wind-turbine/, MIDDLE = /automobile|car$|taxi|bus|truck|ambulance|engine|tractor|boat|canoe|horse|elephant|door|bed|couch|bicycle|motorcycle|rocket|airplane|helicopter|person|man|woman|t-rex|bear|lion|throne|chest/, WALKS = /walking|charging/;
/** how tall a card is in metres, and whether it is one of the cast */
function measure(h, alone) {
  if (!h) return null; const sp = h.special && SPECIALS[h.special]; if (sp?.cast) return { cast: 1, size: 2 / (sp.fit || 1), tall: 1.95, wide: /shield|shelter/.test(h.special) ? 1.7 : /charging/.test(h.special) ? 1.7 : 1.25, crowd: h.special === 'stickman crowd' };
  const n = h.name || h.special, size = BIG.test(n) ? 3.6 : MIDDLE.test(n) ? 2 : alone ? 1.7 : 0.9; return { size, tall: size + 0.1, wide: size, big: size > 3 };
}
const needs = async (S, F, px) => { const n = Math.max(1, F.items.length), h = await Promise.all(F.items.slice(0, 5).map((I) => (I.icon ? S.need(I.icon, px) : null))); return h.map((x) => ({ h: x, m: measure(x, n === 1) })); };
/** when somebody arrives: the cast stands in the world from the start unless the story brings them in on a word */
const arrival = (I, m, i) => (m.cast ? (i && I.at && I.t > 0.6 ? I.t : -0.4) : I.t);

/** one flat figure or object at (x, z), ready for the world to draw */
function stand(S, F, I, p, i, t, { x, z, t0, dim = 1, way = null }) {
  const { h, m } = p, motion = EVENTS.has(I.motion) ? I.motion : m.cast ? 'still' : I.motion || 'float', here = clamp((t - t0) / 0.4); return { x, z, a: here * dim, shadow: here > 0 ? m.size * (m.cast ? 0.3 : 0.4) : 0, draw(c, cam, q) { const z1 = m.size * q[3], v = m.cast ? turned(cam, x, z, { way }) : { flip: 1 }; S.back = !!v.back; actor(c, S, h, q[0], q[1] - z1 * (m.cast ? 0.471 : 0.53), z1, t, { t0, enter: m.cast ? 'fade' : 'pop', motion, act: I.act, d: F.d, k: i * 2, dim, flip: (I.flip ? -1 : 1) * v.flip }); S.back = false; }, top: (cam) => cam.point([x, m.tall + 0.12, z]) };
}
/** a crowd is many people with room between them, walking past at different depths */
function crowd(S, t, { x = 0, z = -2.2, lim = 5.6 }) {
  return Array.from({ length: 11 }, (_, i) => { const way = i % 3 === 1 ? -1 : 1, v = 0.55 + ((i * 37) % 10) * 0.035, u = ((((i * 0.618 + (t * v * way) / (lim * 2)) % 1) + 1) % 1) * 2 - 1, px = x + u * lim, a = clamp((1 - Math.abs(u)) * 7); return { x: px, z: z - (i % 5) * 0.95, a, extra: 1, shadow: 0.5 * a, draw(c, cam, q) { c.save(); c.translate(q[0], q[1] - 0.471 * 1.85 * q[3]); c.scale(way * (cam.right[0] < 0 ? -1 : 1), 1); passerBy(c, S, 0.925 * q[3], t + i * 1.7, i); c.restore(); } }; });
}
const spread = (n, narrow) => ({ 1: [[0, 0]], 2: [[-0.82, 0.1], [0.82, -0.15]], 3: [[0, 0.35], [-1.25, -0.45], [1.25, -0.6]], 4: [[-0.55, 0.4], [0.75, 0.2], [-1.6, -0.8], [1.75, -0.95]], 5: [[0, 0.45], [-1.15, 0], [1.15, -0.1], [-2, -1.1], [2, -1.2]] })[n].map(([x, z]) => [narrow ? x * 0.95 : x, z]);
/** the space a group takes, so the camera can fit it */
function bounds(list) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9, h = 0; for (const { x, z, w, tall } of list) { a = Math.min(a, x - w / 2); b = Math.max(b, x + w / 2); c = Math.min(c, z - 0.2); d = Math.max(d, z + 0.2); h = Math.max(h, tall); } return { x: (a + b) / 2, z: (c + d) / 2, w: b - a, depth: d - c, h, y: 0 }; }

/** group scenes: hero and setting */
function plays(flat) {
  return {
    async prepare(S, F, q) {
      const P = await needs(S, F, S.short ? 620 : 560), on = P.map((p, i) => ({ ...p, i })).filter((p) => p.h), one = on.length === 1, first = on[0], walk = first?.m.cast && WALKS.test(first.h.special) ? (/charging/.test(first.h.special) ? 3 : 1.05) : 0, room = !!q.world.inside, people = on.filter((p) => !p.m.crowd), S3 = spread(Math.max(1, Math.min(5, people.length)), S.short);
      people.forEach((p, j) => { let [x, z] = S3[j] || [0, 0]; if (F.type === 'hero' && !one) [x, z] = j ? [[-1.0, -0.3], [1.1, -0.25], [0.7, 0.55]][j - 1] : [0, 0]; if (p.m.big) z -= 3; p.at = [x, z]; });
      const track = walk && people.length === 1 && !room ? walk : 0, group = bounds(people.length ? people.map((p) => ({ x: p.at[0], z: p.at[1], w: p.m.wide, tall: p.m.tall })) : [{ x: 0, z: -3.2, w: 3.6, tall: 1.9 }]); if (on.some((p) => p.m.crowd) && people.length) { group.w = Math.max(group.w, 2.3); group.h += 0.15; }
      return { on, people, walk, track, group, shots: planShots({ seed: S.seed, i: F.i, d: F.d, cuts: q.punches, icon: first?.h.special || '', walking: track }), empty: {} };
    },
    actors(S, F, D, t, world) {
      const out = [], go = D.track * (t - F.d / 2); for (const p of D.on) { const I = F.items[p.i], t0 = arrival(I, p.m, p.i); if (p.m.crowd) { out.push(...crowd(S, t, { z: D.people.length ? -1.9 : -1.4, lim: world.narrow ? 2.8 : world.inside ? 4.6 : 5.6 })); continue; } if (t < t0) continue; let [x, z] = p.at; if (D.track) z -= go; else if (D.walk && p === D.on[0]) x -= 1.5 * (1 - clamp(t / F.d)); const a = stand(S, F, I, p, p.i, t, { x, z, t0, way: p === D.on[0] && D.walk ? (D.track ? [0, -1] : [1, 0]) : null }); a.item = I; a.t0 = t0; out.push(a); } return out;
    },
    view(S, F, D, t, world, o) {
      let g = D.group; const j = shotAt(D.shots, t), cast = D.people.filter((p) => p.m.cast && arrival(F.items[p.i], p.m, p.i) <= t); if (j % 2 && D.people.length > 1 && cast.length) { const p = cast[(j >> 1) % cast.length]; g = { x: p.at[0], z: p.at[1], w: 1.7, depth: 0.4, h: 1.95, y: 0 }; }   // every other angle belongs to one of them
      if (D.track) g = { ...g, z: g.z - D.track * (t - F.d / 2) - 0.25 }; else if (D.walk && D.people.length === 1) g = { ...g, x: g.x - 1.5 * (1 - clamp(t / F.d)) }; return aim(S, world, D.shots, t, g, { ...o, bare: S.wordless, title: F.v.title, walking: D.track });
    },
    over(c, S, F, D, t, cam, actors) { for (const a of actors) if (a.item?.label) { const p = a.top(cam); if (p) S.tag(c, a.item.label, clamp(p[0], 190, S.W - 190), Math.max(S.box.y + (F.v.title ? 190 : 30), p[1] - 24), { size: 42, max: S.short ? 340 : 400, grow: pop(t, Math.max(0, a.t0) + 0.3) }); } flat.draw(c, S, { ...F, items: [], place: F.world }, { rest: [], h: [], z: 0, en: [], big: 0, side: 1 }, t); },
  };
}
/** two against each other: the camera meets one, then the other, then steps back to show both */
const duel = {
  async prepare(S, F) { const on = await needs(S, F, S.short ? 620 : 560), tb = clamp(F.items[1]?.t || 1, 0.9, Math.max(0.9, F.d * 0.6)), both = Math.min(tb + Math.max(0.9, (F.d - tb) * 0.4), F.d - 0.9), quick = F.d < 3 || both <= tb; return { on, tb, both, quick, X: [-1.05, 1.05], shots: quick ? [{ id: F.d >= 2.8 ? 'circle' : 'push', from: 0, to: F.d + 0.6, side: 1 }] : [{ id: 'orbit', from: 0, to: tb, side: 1 }, { id: 'low', from: tb, to: both, side: -1 }, { id: F.d - both > 2.2 ? 'circle' : 'pull', from: both, to: F.d + 0.6, side: 1 }], win: F.items.findIndex((q) => /win|best|yes/i.test(q.note || '')) }; },
  actors: (S, F, D, t) => D.on.map((p, i) => { if (!p.h) return null; const won = D.win >= 0 ? seg(t, Math.max(D.tb + 0.9, F.d * 0.68), Math.max(D.tb + 1.2, F.d * 0.68 + 0.3)) : 0, a = stand(S, F, F.items[i], p, i, t, { x: D.X[i], z: i ? -0.2 : 0.1, t0: -0.4, dim: D.win >= 0 && D.win !== i ? 1 - 0.45 * won : 1 }); a.item = F.items[i]; a.i = i; a.won = won; return a; }).filter(Boolean),
  view(S, F, D, t, world, o) { const j = D.quick ? 2 : shotAt(D.shots, t), g = j < 2 ? { x: D.X[j], z: 0, w: 1.7, depth: 0.4, h: 1.95 } : { x: 0, z: 0, w: 3.5, depth: 0.6, h: 2.1 }; return aim(S, world, D.shots, t, g, { ...o, bare: S.wordless, title: F.v.title }); },
  over(c, S, F, D, t, cam, actors) { for (const a of actors) { const p = a.top(cam), I = a.item, text = [I.label, Number(I.value) ? show(I.value, F.v.unit) : ''].filter(Boolean).join(' · '), at = a.i && !D.quick ? D.tb : 0.1; if (!p || t < at || p[0] < -60 || p[0] > S.W + 60) continue; const y = Math.max(S.box.y + (F.v.title ? 190 : 30), p[1] - 24); if (text) S.tag(c, text, clamp(p[0], 220, S.W - 220), y, { size: 46, max: S.short ? 420 : 520, strong: 1, grow: pop(t, at + 0.15) }); if (D.win === a.i && a.won > 0) S.tag(c, F.t.winner, clamp(p[0], 220, S.W - 220), y - 84, { size: 42, fill: S.L.good, strong: 1, grow: a.won }); } heading(c, S, F, t); },
};
/** one becomes the other in a burst of light while the camera circles */
const change = {
  async prepare(S, F, q) { const on = await needs(S, F, S.short ? 620 : 560), tb = clamp(F.items[1]?.t || 0, 0.7, Math.max(0.7, F.d - 0.7)); return { on, tb, group: bounds(on.filter((p) => p.h).map((p) => ({ x: 0, z: 0, w: Math.max(1.6, p.m.wide), tall: p.m.tall })).concat(on.some((p) => p.h) ? [] : [{ x: 0, z: 0, w: 1.6, tall: 1.9 }])), shots: planShots({ seed: S.seed, i: F.i, d: F.d, cuts: q.punches }) }; },
  actors(S, F, D, t) { const i = t < D.tb ? 0 : 1, p = D.on[i]; if (!p?.h) return []; const a = stand(S, F, F.items[i], p, i, t, { x: 0, z: 0, t0: i ? D.tb - 0.35 : -0.4 }); a.item = F.items[i]; a.t0 = i ? D.tb : 0; return [a]; },
  view: (S, F, D, t, world, o) => aim(S, world, D.shots, t, D.group, { ...o, bare: S.wordless, title: F.v.title }),
  over(c, S, F, D, t, cam, actors) { const p = cam.point([0, 1, 0]), u = seg(t, D.tb - 0.3, D.tb + 0.6); if (p && u > 0 && u < 1) { const k = Math.sin(u * Math.PI); S.glow(c, p[0], p[1], p[3] * 2.2, S.L.accent, k); burstLines(c, p[0], p[1], p[3] * 0.8, p[3] * 2.1, u, S.L.accent, 18, 10); circle(c, p[0], p[1], p[3] * lerp(0.4, 2.4, u)); c.lineWidth = 10 * (1 - u); c.strokeStyle = alpha(S.L.accent, 1 - u); c.stroke(); } for (const a of actors) if (a.item.label) { const q = a.top(cam); if (q) S.tag(c, a.item.label, clamp(q[0], 200, S.W - 200), Math.max(S.box.y + (F.v.title ? 190 : 30), q[1] - 24), { size: 46, max: S.short ? 460 : 560, strong: 1, grow: pop(t, a.t0 + 0.25) }); } heading(c, S, F, t); },
};
export const PLAYED = { hero: plays(hero), setting: plays(setting), versus: duel, change };
export const isPlayed = (type) => Object.hasOwn(PLAYED, type);
