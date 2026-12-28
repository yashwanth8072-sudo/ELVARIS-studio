// Scenes built around illustrations.
import { TAU, clamp, lerp, seg, E, ease, pop, wob, mix, alpha, rr, circle, poly, arrow, inkOn, rng, hash } from '../core.js';
import { actor, pickEnter, burstLines, person } from '../actors.js';
import { area, heading, show, needAll, nth, pops, muted } from './base.js';

const FLOATS = new Set(['space', 'sky', 'underwater', 'body', 'digital', 'ocean']);
const grounded = (F) => F.place && !FLOATS.has(F.place);

export const hero = {
  name: 'Hero', use: 'one big object, with up to 3 small companions', items: [1, 4],
  async prepare(S, F) { let big = S.short ? (F.items.length > 1 ? 560 : 660) : F.v.title ? 480 : 540; const main = await S.need(F.items[0]?.icon, big * 1.1); if (main?.solid && F.items.length === 1 && !(main.person && grounded(F))) big = S.short ? 860 : 700;   // organs, cutaways and portraits fill the frame
    return { big, main, rest: await needAll(S, F.items.slice(1, 4), 250), en: pickEnter(S, F.key), side: S.rnd('side' + F.key)() < 0.5 ? 1 : -1 }; },
  draw(c, S, F, D, t) {
    const a = area(S, F), it = F.items, g = grounded(F), m = it[0] || {}, bust = !!D.main?.bust && F.items.length === 1 && !m.label, y = bust ? S.H * (S.short ? 0.42 : 0.5) : g ? S.ground + 36 - D.big * 0.47 : a.cy - (m.label ? 34 : 0), lone = !D.rest.some(Boolean), x = S.short || lone ? a.cx : a.cx - D.side * 120;
    if (!F.place && !S.L.solid) burstLines(c, x, y, D.big * 0.42, D.big * 0.78, seg(t, (m.t || 0) + 0.12, (m.t || 0) + 0.75), S.L.accent, 16, 9);
    const spots = S.short ? [[-0.36, -0.33], [0.37, -0.27], [0.36, 0.3]] : [[0.3 * D.side, -0.24], [0.33 * D.side, 0.24], [-0.34 * D.side, -0.2]];
    const comp = (front) => D.rest.forEach((h, i) => { const I = it[i + 1], sx = a.cx + spots[i][0] * a.w * (S.short ? 1 : 1), sy = (g ? y : a.cy) + spots[i][1] * (S.short ? a.h : a.h * 1.05); if ((i === 2) !== front) return; actor(c, S, h, sx, sy, S.short ? 230 : 210, t, { t0: I.t, enter: 'pop', motion: I.motion, act: I.act, d: F.d, k: i * 2 }); S.tag(c, I.label, sx, sy + (S.short ? 146 : 132), { size: 38, max: 270, grow: pop(t, I.t + 0.18) }); });
    comp(false); S.bleed = bust; S.low = g ? 1 : 0; actor(c, S, D.main, x, y, D.big, t, { t0: m.t || 0, enter: D.en, motion: m.motion, act: m.act, d: F.d, len: 0.55, ground: g && !bust ? S.ground + 40 : 0, flip: m.flip ? -1 : 1 }); S.bleed = S.low = 0; comp(true);
    if (m.label) S.tag(c, m.label, x, g ? Math.max(a.y + 40, y - D.big * 0.56) : Math.min(a.b - 40, y + D.big * 0.5 + 58), { size: 50, max: a.w * 0.8, grow: pop(t, (m.t || 0) + 0.34), strong: 1 });
    heading(c, S, F, t);
  },
  cues: (F) => [{ t: F.items[0]?.t || 0, k: 'whoosh' }, ...pops(F).slice(1)],
};

export const setting = {
  name: 'Setting', use: 'establish where and when: title is the place stamp, text the date, items stand in the scene', items: [0, 5],
  async prepare(S, F) { const n = Math.max(1, F.items.length), z = (S.L.solid ? (S.short ? [640, 560, 460, 390, 340] : [530, 500, 450, 400, 360]) : S.short ? [560, 440, 350, 290, 250] : [450, 420, 370, 320, 280])[n - 1]; return { z, h: await needAll(S, F.items, z), en: F.items.map((_, i) => pickEnter(S, F.key + i)) }; },
  draw(c, S, F, D, t) {
    const g = grounded(F), n = F.items.length, y0 = g ? S.ground + 40 : S.box.cy + (S.short ? 120 : 60), slow = S.L.id === 'noir', side = S.L.solid ? (S.short ? (n > 2 ? 200 : 300) : n > 2 ? 420 : 620) : S.short ? 210 : 420;
    S.low = g ? 1 : 0; F.items.forEach((I, i) => { const x = nth(i, n, side, S.W - side) + (n === 1 && !(S.L.solid && !F.v.title) ? (S.short ? 0 : 260) : 0), z = D.z * (1 - 0.1 * (i % 2)), gy = S.L.solid ? S.feet(z) : y0, y = (g ? gy - z * 0.47 : y0 + (i % 2 ? -40 : 30)); actor(c, S, D.h[i], x, y, z, t, { t0: I.t, enter: D.en[i], motion: I.motion, act: I.act, d: F.d, ground: g ? gy : 0, k: i }); if (I.label) S.tag(c, I.label, x, y - z * 0.56, { size: 38, max: S.short ? 300 : 360, grow: pop(t, I.t + 0.3) }); });
    S.low = 0; if (!F.v.title) return; const type = slow ? clamp((t - 0.15) / Math.min(1.1, F.d * 0.4)) : 1, txt = S.up(F.v.title), cut = slow ? txt.slice(0, Math.ceil(txt.length * type)) : txt, f = S.fit(txt, { w: S.box.w * (S.short ? 0.98 : 0.6), size: S.short ? 104 : 96, min: 40, lines: 2, lh: 1.04 }), u = slow ? 1 : ease(t, 0.05, 0.5, E.out5), hl = S.halo(f.size), x = S.box.x + 14, y = S.box.y + 20 + f.height / 2; c.save(); c.globalAlpha *= clamp(u * 1.6); c.translate((u - 1) * 120, 0);
    c.fillStyle = S.L.accent; c.fillRect(x - 14, S.box.y + 22, 9, (f.height + (F.v.text ? 70 : 6)) * clamp(u)); S.text(c, slow ? { ...f, lines: S.fit(cut || ' ', { w: 1e5, size: f.size, min: f.size, lines: 1 }).lines.length && f.lines.length === 1 ? [{ text: cut }] : typed(f.lines, type) } : f, x + 14, y, { align: 'left', stroke: hl.stroke, sw: hl.sw }); S.small(c, F.v.text, x + 14, y + f.height / 2 + 34, { align: 'left', size: 44, a: ease(t, 0.35, 0.7), lines: 1, fill: S.dark ? S.L.ink : S.L.ink }); c.restore();
  },
  cues: (F) => [{ t: 0.05, k: F.look === 'noir' ? 'type' : 'whoosh' }, ...pops(F)],
};
const typed = (lines, u) => { const all = lines.reduce((a, l) => a + l.text.length, 0); let left = Math.ceil(all * u); return lines.map((l) => { const s = l.text.slice(0, Math.max(0, left)); left -= l.text.length; return { ...l, text: s }; }); };

export const versus = {
  name: 'Versus', use: 'two things compared: 2 items, optional value; note "winner" on the one that wins', items: [2, 2],
  async prepare(S, F) { return { h: await needAll(S, F.items, S.short ? 430 : 440, 2) }; },
  draw(c, S, F, D, t) {
    const L = S.L, [A, B] = F.items, W = S.W, H = S.H, m = S.short ? S.box.cy + 6 : W / 2, sk = 70, ca = L.lineArt ? L.bg[0] : S.dark ? mix(L.id === 'neon' ? L.accent : L.danger, L.bg[0], 0.52) : mix(L.accent, L.bg[1], 0.18), cb = L.lineArt ? L.bg[1] : mix(L.accent2, L.bg[S.dark ? 0 : 1], S.dark ? 0.62 : 0.18);
    const ua = F.i === 0 ? 1 : ease(t, 0, 0.32, E.out5), tb = Math.max(0.05, B.t - 0.12), ub = ease(t, tb, tb + 0.32, E.out5);
    const paint = (col, path) => { path(); c.fillStyle = col; c.fill(); c.save(); path(); c.clip(); c.strokeStyle = alpha(S.dark ? '#ffffff' : '#000000', 0.05); c.lineWidth = 34; c.beginPath(); for (let i = -4; i < 30; i++) { const o = i * 120 + ((t * 26) % 120); c.moveTo(o, 0); c.lineTo(o - 500, H); } c.stroke(); c.restore(); };
    paint(ca, () => { c.beginPath(); c.rect(-10, -10, W + 20, H + 20); }); if (ub > 0) paint(cb, () => (S.short ? poly(c, [[-10 + (1 - ub) * W, m + sk], [W + 10 + (1 - ub) * W, m - sk], [W + 10 + (1 - ub) * W, H + 10], [-10 + (1 - ub) * W, H + 10]]) : poly(c, [[m + sk + (1 - ub) * W, -10], [W + 20 + (1 - ub) * W, -10], [W + 20 + (1 - ub) * W, H + 10], [m - sk + (1 - ub) * W, H + 10]])));
    if (ub > 0) { c.strokeStyle = L.ink; c.lineWidth = S.L.id === 'pop' ? 12 : 7; c.globalAlpha = ub; c.beginPath(); S.short ? (c.moveTo(-10 + (1 - ub) * W, m + sk), c.lineTo(W + 10, m - sk)) : (c.moveTo(m + sk + (1 - ub) * W, -10), c.lineTo(m - sk + (1 - ub) * W, H + 10)); c.stroke(); c.globalAlpha = 1; }
    const win = [A, B].findIndex((q) => /win|best|yes/i.test(q.note || '')), tw = win >= 0 ? Math.max(B.t + 0.9, F.d * 0.68) : 1e9; [A, B].forEach((I, i) => {
      const u = i ? ub : ua; if (u <= 0) return; const lose = win >= 0 && win !== i ? 1 - 0.42 * seg(t, tw, tw + 0.3) : 1, boost = win === i ? 1 + 0.1 * pop(t, tw, 0.4) : 1, z = (S.short ? 390 : 400) * boost, x = S.short ? (i ? W * 0.72 : W * 0.28) : W * (i ? 0.75 : 0.25), y = S.short ? (i ? m + 262 : S.box.y + 218) : 330, tx = S.short ? (i ? W * 0.27 : W * 0.72) : x, ty = S.short ? y : 612, dir = (i ? 1 : -1) * (1 - u) * 500; c.save(); c.globalAlpha = lose;
      actor(c, S, D.h[i], x + dir, y, z, t, { t0: I.t, enter: 'pop', motion: I.motion, act: I.act, d: F.d, k: i * 3 }); const v = Number(I.value) ? show(I.value, F.v.unit) : '', f = S.fit(S.up(I.label), { w: S.short ? 470 : 640, h: 210, size: S.short ? 78 : 84, min: 34, lines: 2, lh: 1.04 }), hl = S.halo(f.size), cy = ty + (v && S.short ? -46 : 0); c.globalAlpha = lose * clamp(u); S.text(c, f, tx + dir * 0.5, cy, { fill: L.ink, stroke: hl.stroke, sw: hl.sw }); if (v) { const k = ease(t, I.t + 0.25, I.t + 1.05, E.out), num = show((Number(I.value) || 0) * k, F.v.unit), g = S.fit(k >= 1 ? v : num, { family: S.num, w: S.short ? 450 : 600, size: S.short ? 104 : 116, min: 40, lines: 1 }); S.text(c, g, tx, cy + f.height / 2 + 66, { fill: L.accent === ca ? L.ink : L.dark ? L.accent : L.ink, stroke: S.halo(g.size).stroke, sw: hl.sw }); } if (win === i && t > tw) S.tag(c, F.t.winner, x, y - z * 0.56, { size: 44, fill: L.good, grow: pop(t, tw), strong: 1 }); c.restore();
    });
    const k = pop(t, tb + 0.1, 0.45, 2.4); if (k > 0) { c.save(); c.translate(W / 2, S.short ? m : S.box.cy - 40); c.scale(k, k); c.rotate(-0.1 + wob(t, 3) * 0.03); circle(c, 0, 0, 84); c.fillStyle = L.ink; c.fill(); circle(c, 0, 0, 74); c.fillStyle = L.lineArt ? L.accent : L.danger; c.fill(); const f = S.fit('VS', { size: 78, w: 140 }); S.text(c, f, 0, 0, { fill: '#ffffff' }); c.restore(); }
  },
  cues: (F) => [{ t: 0, k: 'whoosh' }, { t: Math.max(0.05, (F.items[1]?.t || 1) - 0.12), k: 'whip' }, { t: Math.max(0.1, (F.items[1]?.t || 1)), k: 'impact' }],
};

export const change = {
  name: 'Before and after', use: 'one thing turns into another: items[0] before, items[1] after', items: [2, 2],
  async prepare(S, F) { return { h: await needAll(S, F.items, 600, 2) }; },
  draw(c, S, F, D, t) {
    const a = area(S, F), [A, B] = F.items, tb = Math.max(0.7, B.t), z = S.short ? 600 : 480, cy = a.cy - 36, u = seg(t, tb - 0.35, tb + 0.05), v = seg(t, tb, tb + 0.5), sh = u > 0 && u < 1 ? Math.sin(t * 60) * 12 * u : 0;
    if (t < tb + 0.04) actor(c, S, D.h[0], a.cx + sh, cy, z * (1 - 0.12 * E.in(u)), t, { t0: A.t, enter: 'pop', motion: A.motion, d: F.d }); if (v > 0) { S.glow(c, a.cx, cy, z * (0.7 + v), S.L.accent, 1 - v); burstLines(c, a.cx, cy, z * 0.4, z * 0.85, v, S.L.accent, 18, 11); actor(c, S, D.h[1], a.cx, cy, z, t, { t0: tb, enter: 'zoom', len: 0.35, motion: B.motion, d: F.d }); }
    const y = Math.min(a.b - 42, cy + z * 0.5 + 62); S.tag(c, A.label, a.cx, y, { size: 50, max: a.w * 0.8, grow: pop(t, A.t + 0.25) * (t < tb ? 1 : 0), strong: 1 }); S.tag(c, B.label, a.cx, y, { size: 50, max: a.w * 0.8, grow: pop(t, tb + 0.1), strong: 1, fill: S.L.accent }); heading(c, S, F, t);
  },
  cues: (F) => [{ t: F.items[0]?.t || 0, k: 'pop' }, { t: Math.max(0.2, (F.items[1]?.t || 1) - 0.8), k: 'riser' }, { t: Math.max(0.7, F.items[1]?.t || 1), k: 'impact' }],
};

export const flow = {
  name: 'Chain', use: 'cause and effect or steps: 2 to 5 items joined by arrows', items: [2, 5],
  async prepare(S, F) { const n = Math.min(5, F.items.length), z = S.short ? [0, 0, 330, 270, 215, 180][n] : [0, 0, 330, 290, 240, 205][n]; return { n, z, h: await needAll(S, F.items, z, 5) }; },
  draw(c, S, F, D, t) {
    const a = area(S, F), { n, z } = D, L = S.L, P = F.items.slice(0, n).map((_, i) => (S.short ? [i % 2 ? a.x + a.w * 0.72 : a.x + a.w * 0.28, nth(i, n, a.y + z * 0.55, a.b - z * 0.62)] : [nth(i, n, a.x + z * 0.62, a.r - z * 0.62), a.cy - 34]));
    for (let i = 1; i < n; i++) { const p = P[i - 1], q = P[i], u = ease(t, F.items[i].t - 0.3, F.items[i].t + 0.1), dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy), r = z * (S.short ? 0.62 : 0.6), k = Math.min(0.4, r / len); if (len * (1 - 2 * k) < 24) continue; c.strokeStyle = c.fillStyle = L.accent; if (S.L.id === 'pop' || S.L.id === 'retro') { c.save(); c.strokeStyle = c.fillStyle = L.key || L.ink; arrow(c, p[0] + dx * k, p[1] + dy * k, q[0] - dx * k, q[1] - dy * k, { w: 26, head: 64, t: u, bend: S.short ? (i % 2 ? -0.18 : 0.18) : 0 }); c.restore(); } arrow(c, p[0] + dx * k, p[1] + dy * k, q[0] - dx * k, q[1] - dy * k, { w: 13, head: 46, t: u, bend: S.short ? (i % 2 ? -0.18 : 0.18) : 0 }); }
    P.forEach(([x, y], i) => { const I = F.items[i], k = pop(t, I.t); if (k <= 0) return; const later = F.items[i + 1] && t > F.items[i + 1].t + 0.2 ? 0.8 : 1; if (!F.place) S.glow(c, x, y, z * 0.75 * k, L.accent, 0.28 * later); actor(c, S, D.h[i], x, y, z, t, { t0: I.t, enter: 'pop', motion: I.motion, act: I.act, d: F.d, k: i }); S.tag(c, I.label, x, y + z * 0.5 + (S.short ? 26 : 34), { size: 40, max: S.short ? 400 : a.w / n - 20, grow: pop(t, I.t + 0.16) }); }); heading(c, S, F, t);
  },
  cues: (F) => pops(F, 'pop'),
};

export const lens = {
  name: 'Close-up', use: 'a magnifier over items[0] reveals items[1] inside it', items: [2, 2],
  async prepare(S, F) { return { h: [await S.need(F.items[0]?.icon, 640), await S.need(F.items[1]?.icon, 400)], q: S.rnd('lens' + F.key)() < 0.5 ? -1 : 1 }; },
  draw(c, S, F, D, t) {
    const a = area(S, F), L = S.L, [A, B] = F.items, z = S.short ? 620 : 520, g = grounded(F), cy = g ? S.ground + 30 - z * 0.47 : a.cy, tb = Math.max(0.5, B.t - 0.1), u = ease(t, tb - 0.35, tb + 0.2, E.out), R = (S.short ? 236 : 215) * lerp(0.55, 1, ease(t, tb, tb + 0.4, E.back)), ex = a.cx + D.q * z * 0.12, ey = cy + z * 0.04, x = lerp(a.cx + D.q * a.w * 0.7, ex, u), y = lerp(a.b, ey, u);
    actor(c, S, D.h[0], a.cx - D.q * (S.short ? 30 : 60) * u, cy, z, t, { t0: A.t, enter: 'pop', motion: u > 0 ? 'still' : A.motion, d: F.d, dim: 1 - 0.25 * u, ground: g ? S.ground + 36 : 0 }); if (u <= 0) { heading(c, S, F, t); return; }
    c.save(); c.translate(x, y); c.rotate(D.q * 0.75); c.fillStyle = L.lineArt ? L.ink : mix(L.ink, L.accent, 0.3); rr(c, -21, R + 4, 42, R * 0.95, 20); c.fill(); if (!L.lineArt) { c.fillStyle = alpha('#000000', 0.25); rr(c, 2, R + 4, 19, R * 0.95, 12); c.fill(); } c.restore();
    c.save(); circle(c, x, y, R); c.clip(); const gr = c.createRadialGradient(x, y, 10, x, y, R); gr.addColorStop(0, mix(L.bg[1], L.accent2, 0.3)); gr.addColorStop(1, L.bg[0]); c.fillStyle = gr; c.fillRect(x - R, y - R, R * 2, R * 2); actor(c, S, D.h[1], x, y, R * 1.45, t, { t0: tb, enter: 'zoom', motion: B.motion, d: F.d }); c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.ellipse(x - R * 0.35, y - R * 0.5, R * 0.5, R * 0.2, -0.6, 0, TAU); c.fill(); c.restore(); circle(c, x, y, R); c.lineWidth = 24; c.strokeStyle = L.lineArt ? L.ink : mix(L.ink, L.accent, 0.3); c.stroke(); circle(c, x, y, R - 8); c.lineWidth = 5; c.strokeStyle = L.accent; c.stroke();
    S.tag(c, B.label, x, Math.max(a.y + 34, y - R - 54), { size: 48, max: a.w * 0.7, grow: pop(t, tb + 0.3), strong: 1 }); if (A.label && t < tb) S.tag(c, A.label, a.cx, a.b - 40, { size: 44, grow: pop(t, A.t + 0.3) }); heading(c, S, F, t);
  },
  cues: (F) => [{ t: F.items[0]?.t || 0, k: 'pop' }, { t: Math.max(0.3, (F.items[1]?.t || 1) - 0.4), k: 'whoosh' }, { t: Math.max(0.5, F.items[1]?.t || 1), k: 'sparkle' }],
};

const partSpots = (S) => (S.short ? [[-0.29, -0.4], [0.29, -0.31], [-0.29, 0.31], [0.29, 0.4], [0, -0.5]] : [[-0.33, -0.3], [0.33, -0.28], [-0.33, 0.28], [0.33, 0.3], [0, -0.46]]);
export const callouts = {
  name: 'Labelled parts', use: 'items[0] is the object; up to 5 more items are labels pointing at it', items: [2, 6],
  async prepare(S, F) { const h = await S.need(F.items[0]?.icon, 560), a = area(S, F), n = F.items.length - 1; return { h, touch: partSpots(S).slice(0, n).map(([x, y]) => S.touch(h, x * a.w, y * a.h * 0.95)) }; },
  draw(c, S, F, D, t) {
    const a = area(S, F), L = S.L, z = S.short ? 470 : 460, P = F.items.slice(1, 6), n = P.length, cy = a.cy; actor(c, S, D.h, a.cx, cy, z, t, { t0: F.items[0].t, enter: 'pop', motion: 'float', d: F.d }); const spots = partSpots(S).slice(0, n);
    P.forEach((I, i) => { const u = ease(t, I.t - 0.1, I.t + 0.25), [sx, sy] = [a.cx + spots[i][0] * a.w, cy + spots[i][1] * a.h * 0.95], dx = sx - a.cx, dy = sy - cy, dl = Math.hypot(dx, dy) || 1, r = D.touch[i] * z * 0.5, [px, py] = [a.cx + (dx / dl) * r, cy + (dy / dl) * r]; if (u <= 0) return; c.strokeStyle = L.id === 'pop' ? L.ink : L.accent; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(px, py); c.lineTo(lerp(px, sx, u), lerp(py, sy, u)); c.stroke(); circle(c, px, py, 13 * pop(t, I.t - 0.1)); c.fillStyle = L.accent; c.fill(); c.lineWidth = 4; c.strokeStyle = L.dark ? '#ffffff' : L.ink; c.stroke(); S.tag(c, I.label, sx, sy, { size: 42, max: S.short ? 370 : 460, grow: pop(t, I.t + 0.1), strong: 0 }); }); heading(c, S, F, t);
  },
  cues: (F) => pops(F, 'tick'),
};

export const orbit = {
  name: 'Hub', use: 'items[0] in the middle, up to 6 related items around it', items: [3, 7],
  async prepare(S, F) { return { h: await needAll(S, F.items, S.short ? 330 : 300, 7) }; },
  draw(c, S, F, D, t) {
    const a = area(S, F), L = S.L, n = Math.min(6, F.items.length - 1), rx = S.short ? a.w * 0.355 : a.w * 0.33, ry = S.short ? a.h * 0.345 : a.h * 0.34, cy = a.cy - 14; c.setLineDash([3, 20]); c.lineCap = 'round'; c.lineDashOffset = -t * 20; c.lineWidth = 5; c.strokeStyle = alpha(L.ink, 0.35); c.beginPath(); c.ellipse(a.cx, cy, rx, ry, 0, 0, TAU * ease(t, 0, 0.7)); c.stroke(); c.setLineDash([]);
    const z = (S.short ? [250, 230, 215, 200, 185, 170] : [230, 220, 205, 190, 175, 160])[n - 1]; for (let i = 0; i < n; i++) { const I = F.items[i + 1], g = -Math.PI / 2 + (i / n) * TAU + (n % 2 ? 0 : Math.PI / n) + t * 0.035, x = a.cx + Math.cos(g) * rx, y = cy + Math.sin(g) * ry, u = ease(t, I.t - 0.15, I.t + 0.15); if (u > 0) { c.strokeStyle = alpha(L.accent, 0.8); c.lineWidth = 6; c.beginPath(); c.moveTo(lerp(a.cx, x, 0.36), lerp(cy, y, 0.36)); c.lineTo(lerp(a.cx, x, lerp(0.36, 0.7, u)), lerp(cy, y, lerp(0.36, 0.7, u))); c.stroke(); } actor(c, S, D.h[i + 1], x, y - 12, z, t, { t0: I.t, enter: 'pop', motion: I.motion, act: I.act, d: F.d, k: i }); S.tag(c, I.label, x, y + z * 0.5 + 14, { size: 36, max: S.short ? 310 : 360, grow: pop(t, I.t + 0.15) }); }
    S.glow(c, a.cx, cy, 260, L.accent, 0.3); actor(c, S, D.h[0], a.cx, cy, S.short ? 300 : 260, t, { t0: F.items[0].t, enter: 'zoom', motion: F.items[0].motion, d: F.d }); heading(c, S, F, t);
  },
  cues: (F) => pops(F),
};

export const equation = {
  name: 'Equation', use: 'A + B = C with pictures: 2 to 4 items, note is the sign in front of the item (+, -, =, ×)', items: [2, 4],
  async prepare(S, F) { const n = Math.min(4, F.items.length), z = S.short ? [0, 0, 380, 290, 250][n] : [0, 0, 400, 340, 290][n]; return { n, z, h: await needAll(S, F.items, z, 4) }; },
  draw(c, S, F, D, t) {
    const a = area(S, F), L = S.L, { n, z } = D, stack = S.short && n > 2; F.items.slice(0, n).forEach((I, i) => { const x = stack ? (i === n - 1 ? a.cx : nth(i, n - 1, a.x + a.w * 0.24, a.x + a.w * 0.76)) : nth(i, n, a.x + z * 0.62, a.r - z * 0.62), y = stack ? (i === n - 1 ? a.y + a.h * 0.71 : a.y + a.h * 0.24) : a.cy - 30, zz = stack && i === n - 1 ? z * 1.35 : z; actor(c, S, D.h[i], x, y, zz, t, { t0: I.t, enter: i === n - 1 ? 'zoom' : 'pop', motion: I.motion, act: I.act, d: F.d, k: i }); S.tag(c, I.label, x, y + zz * 0.5 + 30, { size: 42, max: 400, grow: pop(t, I.t + 0.15) });
      if (i) { const sg = (I.note || '').trim().slice(0, 2) || (i === n - 1 ? '=' : '+'), px = stack ? (i === n - 1 ? a.cx : (nth(i - 1, n - 1, a.x + a.w * 0.24, a.x + a.w * 0.76) + x) / 2) : x - (a.w - z * 1.24) / (n - 1) / 2, py = stack && i === n - 1 ? a.y + a.h * 0.46 : y, k = pop(t, I.t - 0.12); if (k > 0) { c.save(); c.translate(px, py); c.scale(k, k); circle(c, 0, 0, 50); c.fillStyle = L.accent; c.fill(); if (L.id === 'pop' || L.id === 'retro') { c.lineWidth = 6; c.strokeStyle = L.ink; c.stroke(); } S.text(c, S.fit(sg, { family: 'EL Archivo Black', size: 72, w: 90 }), 0, 0, { fill: inkOn(L.accent) }); c.restore(); } } }); heading(c, S, F, t);
  },
  cues: (F) => F.items.map((i, k, A) => ({ t: i.t, k: k === A.length - 1 ? 'ding' : 'pop' })),
};

export const swarm = {
  name: 'Swarm', use: 'show how many: items[0] multiplies until the screen is full, value is the real count', items: [1, 1],
  async prepare(S, F) { const I = F.items[0], real = Number(I.value) || 60, n = Math.min(real, S.short ? 84 : 96), q = S.rnd('swarm' + F.key), cols = S.short ? 7 : 12, rows = Math.ceil((S.short ? 84 : 96) / cols), P = Array.from({ length: n }, (_, i) => [((i % cols) + 0.5 + (q() - 0.5) * 0.5) / cols, (Math.floor(i / cols) + 0.5 + (q() - 0.5) * 0.4) / rows, q()]).sort((p, r) => p[2] - r[2]); return { P, real, h: await S.need(I.icon, 170) }; },
  draw(c, S, F, D, t) {
    const I = F.items[0], L = S.L, n = D.P.length, t1 = Math.min(F.d * 0.78, I.t + 3.2), y0 = S.short ? 200 : 40, h = S.short ? 1330 : 1000; D.P.forEach(([x, y, r], i) => { const at = I.t + (t1 - I.t) * (i / n) ** 0.62, u = pop(t, at, 0.3); if (u > 0) S.obj(c, D.h, x * S.W, y0 + y * h + Math.sin(t * 3 + r * 9) * 8, (S.short ? 165 : 160) * u, { rot: (r - 0.5) * 0.7 + Math.sin(t * 2 + r * 20) * 0.08 }, t); });
    const k = ease(t, I.t, t1, E.out), f = S.fit(show(Math.round(D.real * k), F.v.unit), { family: S.num, w: S.box.w * 0.86, size: S.short ? 210 : 190, min: 70, lines: 1 }), y = S.box.cy, lab = I.label ? S.fit(I.label, { family: S.body, w: S.box.w * 0.8, size: 54, lines: 1 }) : null, w = Math.max(f.width || 0, lab?.width || 0, 300) + 110, hh = f.height + (lab ? lab.height + 24 : 0) + 60; S.card(c, S.box.cx - w / 2, y - hh / 2, w, hh, {}); S.text(c, f, S.box.cx, y - (lab ? lab.height / 2 + 6 : 0), { fill: S.cardInk }); if (lab) S.text(c, lab, S.box.cx, y + f.height / 2 + 4, { fill: S.cardSub });
  },
  cues: (F) => [{ t: F.items[0]?.t || 0, k: 'riser' }, { t: Math.min(F.d * 0.78, (F.items[0]?.t || 0) + 3.2), k: 'impact' }],
};

export const board = {
  name: 'Evidence board', use: 'clues pinned to a wall and joined with string: 2 to 6 items', items: [2, 6],
  async prepare(S, F) { const n = Math.min(6, F.items.length); return { n, h: await needAll(S, F.items, 250, 6), q: F.items.map((_, i) => (S.rnd('b' + F.key + i)() - 0.5) * 0.13) }; },
  draw(c, S, F, D, t) {
    const a = area(S, F), L = S.L, { n } = D, W = S.short ? 400 : 330, H = S.short ? 372 : 330, spots = S.short ? (n < 5 ? [[0.25, 0.24], [0.75, 0.29], [0.25, 0.76], [0.75, 0.8]] : [[0.25, 0.16], [0.75, 0.2], [0.25, 0.5], [0.75, 0.54], [0.25, 0.84], [0.75, 0.88]]) : [[0.13, 0.3], [0.38, 0.55], [0.62, 0.28], [0.87, 0.56], [0.13, 0.85], [0.62, 0.86]], sc = S.short ? (n > 4 ? 0.64 : n > 2 ? 0.92 : 1.05) : n > 4 ? 0.8 : 1; const P = F.items.slice(0, n).map((_, i) => (n === 2 ? (S.short ? [a.cx + (i ? 1 : -1) * a.w * 0.1, a.y + a.h * (i ? 0.76 : 0.25)] : [a.cx + (i ? 1 : -1) * a.w * 0.2, a.cy]) : [a.x + spots[i][0] * a.w, a.y + spots[i][1] * a.h + (S.short ? 14 : 0)]));
    P.forEach(([x, y], i) => { const I = F.items[i], u = clamp((t - I.t) / 0.28), k = lerp(1.7, 1, E.out(u)); if (u <= 0) return; c.save(); c.globalAlpha = clamp(u * 3); c.translate(x, y); c.rotate(D.q[i] + (1 - u) * 0.25); c.scale(k * sc, k * sc); S.card(c, -W / 2, -H / 2, W, H, { fill: L.id === 'noir' ? '#e6dfcd' : L.card }); const ph = H - 104; c.fillStyle = L.id === 'noir' ? '#20262d' : L.lineArt ? alpha(L.bg[1], 0.8) : S.dark ? mix(L.bg[1], L.accent2, 0.22) : mix(L.card, L.accent2, L.id === 'parchment' ? 0.45 : 0.3); c.fillRect(-W / 2 + 18, -H / 2 + 18, W - 36, ph); S.obj(c, D.h[i], 0, -H / 2 + 18 + ph / 2, ph * 0.86, {}, t); const f = S.fit(I.label, { family: S.body, w: W - 40, h: 70, size: 40, min: 24, lines: 2, lh: 1.05 }); S.text(c, f, 0, H / 2 - 44, { fill: L.id === 'noir' ? '#1c1a17' : S.cardInk }); c.restore(); });
    c.lineCap = 'round'; for (let i = 1; i < n; i++) { const u = ease(t, F.items[i].t + 0.15, F.items[i].t + 0.55); if (u <= 0) continue; const p = [P[i - 1][0], P[i - 1][1] - (H / 2 - 10) * sc], q = [P[i][0], P[i][1] - (H / 2 - 10) * sc], e = [lerp(p[0], q[0], u), lerp(p[1], q[1], u)]; for (const [w, col, o] of [[7, 'rgba(0,0,0,.4)', 7], [5.5, L.danger, 0]]) { c.lineWidth = w; c.strokeStyle = col; c.beginPath(); c.moveTo(p[0], p[1] + o); c.quadraticCurveTo((p[0] + e[0]) / 2, (p[1] + e[1]) / 2 + 26 + o, e[0], e[1] + o); c.stroke(); } }
    P.forEach(([x, y], i) => { const k = pop(t, F.items[i].t + 0.12, 0.25); if (k > 0) { const py = y - (H / 2 - 10) * sc; circle(c, x + 3, py + 5, 15 * k); c.fillStyle = 'rgba(0,0,0,.45)'; c.fill(); circle(c, x, py, 15 * k); c.fillStyle = L.danger; c.fill(); circle(c, x - 4, py - 5, 5 * k); c.fillStyle = 'rgba(255,255,255,.7)'; c.fill(); } }); heading(c, S, F, t);
  },
  cues: (F) => pops(F, 'thud'),
};
