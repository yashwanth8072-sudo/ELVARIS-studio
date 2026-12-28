// The 3D world of the stickman look: a place with real depth, drawn from wherever the camera stands, in which flat drawn
// characters and objects stand upright like paper figures and always face the viewer.
import { TAU, clamp, seg, smooth, rng, hash, rgb } from '../core.js';
import { makeCamera, makeBrush, blend, scale } from './space.js';
import { WORLDS, makePlace } from './places.js';
import { local } from '../cast.js';

export const WORLD_NAMES = Object.keys(WORLDS);
/** the place a scene plays in: its own, else the one before it; '' when that place only exists as a painted backdrop */
export const worldOf = (place, before) => { const p = place || before || 'rainy street'; return WORLDS[p] ? p : ''; };
/** night turns to gold in the last part of a film */
const dawn = (S, t) => (S.duration ? smooth(seg(t, S.duration * 0.55, S.duration * 0.88)) : 0.25);

/** which way a flat figure shows itself. face = the direction it looks in, way = the direction it walks in, both on the ground */
export function turned(cam, x, z, { face = 0, way = null, thin = 0.42 } = {}) {
  const dx = cam.eye[0] - x, dz = cam.eye[2] - z, l = Math.hypot(dx, dz) || 1, wide = (v) => clamp(Math.abs(v) * 6, thin, 1);
  if (way) { const s = (cam.right[0] * way[0] + cam.right[2] * way[1]) / (Math.hypot(...way) || 1), to = (dx * way[0] + dz * way[1]) / l; return { flip: (s < 0 ? -1 : 1) * wide(s), back: thin > 0.5 && to < -0.75 }; }
  const v = (Math.sin(face) * dx + Math.cos(face) * dz) / l; return { flip: wide(v), back: v < 0 };
}
/** tones: sky top, sky low, far, mid, near, light. actors: [{ x, z, r, draw(c, cam), shadow }] */
export function makeWorld(S, name, tones) {
  const P = makePlace(name, tones.map((c) => rgb(c)), hash(`${S.seed}|${name}`)), { W, H } = S, q = rng(hash(`w${S.seed}${name}`)), fogged = blend(P.low, P.top, 0.35), line = scale(P.top, 0.28);
  const stars = Array.from({ length: 150 * P.stars }, () => [q() * TAU, q() ** 1.4 * 1.25 + 0.04, 1 + q() ** 5 * 3.4, q() * 9]), drops = Array.from({ length: 260 }, () => [q(), q(), q(), q()]); let mirror = null;

  function sky(B, t) {
    const { c, cam } = B, hz = cam.horizon, reach = Math.max(500, cam.f * 0.9), css = (v) => `rgb(${v.map((n) => n | 0).join(',')})`, g = c.createLinearGradient(0, hz - reach, 0, hz + 20); g.addColorStop(0, css(B.tone(P.top))); g.addColorStop(0.7, css(B.tone(blend(P.top, P.low, 0.6)))); g.addColorStop(1, css(B.haze)); c.fillStyle = g; c.fillRect(-80, -80, W + 160, H + 160);
    const aim = (a, up) => { let d = a - cam.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); return Math.abs(d) > 1.2 ? null : [S.W / 2 + Math.tan(d) * cam.f, hz - Math.tan(up) * cam.f / Math.cos(d)]; }, rain = P.weather === 'rain' ? 0.35 : 1;
    c.fillStyle = '#ffffff'; for (const [a, up, r, k] of stars) { const p = aim(a, up); if (!p || p[1] < -10 || p[0] < -10 || p[0] > W + 10) continue; c.globalAlpha = (0.35 + 0.35 * Math.sin(t * 1.4 + k)) * rain * (1 - B.warm * 0.7); c.fillRect(p[0], p[1], r, r); } c.globalAlpha = 1;
    const m = aim(0.3, 0.42); if (m) { const r = cam.f * 0.052, col = css(B.tone(blend(P.light, [255, 255, 255], 0.35))); S.glow(c, m[0], m[1], r * 6, B.warm > 0.4 ? '#ffb24a' : '#8fb0ff', 0.42 * (rain + 0.2)); c.fillStyle = col; c.globalAlpha = 0.55 + 0.45 * rain; c.beginPath(); c.arc(m[0], m[1], r, 0, TAU); c.fill(); c.globalAlpha = 1; }
    if (B.warm > 0) S.glow(c, W / 2, hz, Math.max(W, 1200) * 0.9, '#ff9a2e', 0.55 * B.warm);
    if (P.roofed) { c.fillStyle = B.color(P.roofed, 14); c.fillRect(-80, -80, W + 160, hz + 80); }
    if (P.bolts) { const n = Math.floor(t / 2.7), u = (t / 2.7) % 1; if (u < 0.13) { const r = rng(n * 31 + 5), a = 1 - u / 0.13; c.fillStyle = `rgba(214,228,255,${0.3 * a})`; c.fillRect(-80, -80, W + 160, H + 160); let x = W * (0.15 + r() * 0.7), y = -20; const pts = [[x, y]]; while (y < hz) { x += (r() - 0.5) * 130; y += (hz + 20) / 9; pts.push([x, y]); } c.lineJoin = 'round'; for (const [w, k] of [[24, 0.22], [7, 1]]) { c.lineWidth = w; c.strokeStyle = `rgba(240,246,255,${k * a})`; c.beginPath(); pts.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](...p)); c.stroke(); } } }
  }
  function ground(B, t) {
    const { c, cam } = B, top = Math.max(-80, cam.horizon); if (top < H + 80) { c.fillStyle = B.level(P.ground, P.level); c.fillRect(-80, top - 1, W + 160, H + 82 - top); }
    if (P.waves) waves(B, t); for (const p of P.patches) { c.beginPath(); if (B.trace(p.points)) { c.fillStyle = B.level(p.c, p.y); c.fill(); } }
    for (const [x, z, r] of P.crater || []) for (const [k, s] of [[1.2, 1.25], [1, 0.72]]) { c.beginPath(); if (B.trace(Array.from({ length: 18 }, (_, i) => [x + Math.cos((i / 18) * TAU) * r * k, 0, z + Math.sin((i / 18) * TAU) * r * k]))) { c.fillStyle = B.level(scale(P.ground, s)); c.fill(); } }
  }
  /** crests that roll towards the shore */
  function waves(B, t) { const { c, cam } = B, w = P.waves; if (w.x) { c.save(); c.beginPath(); if (!B.trace([[w.x - w.w / 2, 0, w.z + w.d / 2], [w.x + w.w / 2, 0, w.z + w.d / 2], [w.x + w.w / 2, 0, w.z - w.d / 2], [w.x - w.w / 2, 0, w.z - w.d / 2]])) { c.restore(); return; } c.clip(); } c.lineCap = 'round'; for (const [x0, z0, k, o] of drops) { const x = w.x + (x0 - 0.5) * w.w * 0.8, z = w.z + w.d * 0.45 - z0 * w.d * 0.8, p = cam.point([x + Math.sin(t * 0.8 + o * 9) * 0.5, 0, z]); if (!p || p[2] < 2) continue; const l = (0.5 + k) * p[3]; c.strokeStyle = B.color(P.light, p[2] * 1.3, 0.2 + 0.25 * Math.sin(t * 1.3 + o * 20) ** 2); c.lineWidth = clamp(p[3] * 0.05, 1, 9); c.beginPath(); c.moveTo(p[0] - l, p[1]); c.quadraticCurveTo(p[0], p[1] - l * 0.16, p[0] + l, p[1]); c.stroke(); } if (w.x) c.restore(); }
  /** wet ground shows lamps as long streaks and people upside down */
  function reflect(B, actors) {
    const { c, cam } = B, wet = P.wet; if (!wet) return; const r = Math.max(0.12, S.k * 0.3); mirror ||= S.env.createCanvas(Math.ceil(W * r), Math.ceil(H * r)); const x = mirror.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, mirror.width, mirror.height); x.setTransform(r, 0, 0, r, 0, 0);
    for (const a of actors) { const p = cam.point([a.x, 0, a.z]); if (!p) continue; x.save(); x.translate(0, 2 * p[1]); x.scale(1, -1); a.draw(x, cam, p); x.restore(); }
    c.save(); c.beginPath(); c.rect(-80, cam.horizon, W + 160, H + 200 - cam.horizon); c.clip(); for (const l of P.lamps) { const p = cam.point([l.x, 0, l.z]); if (!p || p[2] > 60) continue; const h = l.y * p[3]; c.save(); c.translate(p[0], p[1] + h * 0.55); c.scale(0.14, 1); S.glow(c, 0, 0, h * 0.8, '#ffcf7a', 0.4 * wet * Math.exp(-p[2] * 0.03)); c.restore(); } c.globalAlpha = 0.26 * wet; c.drawImage(mirror, 0, 0, W, H); c.restore();
  }
  function weather(B, t) {
    const { c, cam } = B, e = cam.eye, kind = P.weather; if (!kind) return; const R = 9, span = 18, wrap = (v, o) => { const k = (((v - o) / span) % 1 + 1) % 1; return o + (k - 0.5) * span; };
    if (kind === 'rain') { const fade = 1 - B.warm * 0.85; if (fade <= 0.02) return; c.lineCap = 'round'; for (const near of [0, 1]) { c.beginPath(); for (let i = near; i < drops.length; i += 2) { const [a, b, d, v] = drops[i], y = 7 - ((b + t * (1.25 + v * 0.3)) % 1) * 7.4, x = wrap(a * span - y * 0.12, e[0]), z = wrap(d * span, e[2]), p = cam.point([x, y, z]), o = cam.point([x + 0.05, y + 0.42, z]); if (!p || !o || (p[2] < 3.4) !== !!near || p[2] < 0.8) continue; c.moveTo(p[0], p[1]); c.lineTo(o[0], o[1]); } c.lineWidth = near ? 3.4 : 1.9; c.strokeStyle = `rgba(190,212,255,${(near ? 0.3 : 0.42) * fade})`; c.stroke(); }
      c.lineWidth = 2; for (let i = 0; i < 70; i++) { const [a, b, d] = drops[i], u = (t * 1.6 + b * 7) % 1, n = Math.floor(t * 1.6 + b * 7), x = e[0] + (((a + n * 0.618) % 1) - 0.5) * 14, z = e[2] - 2 - ((d + n * 0.317) % 1) * 13, p = cam.point([x, 0, z]); if (!p) continue; const r = 0.16 * u * p[3], k = clamp((cam.ahead(p[2] - 0.2) - p[1]) / (0.2 * p[3]), 0.05, 0.8); c.strokeStyle = `rgba(200,220,255,${0.45 * (1 - u) * fade})`; c.beginPath(); c.ellipse(p[0], p[1], r, r * (Number.isFinite(k) ? k : 0.3), 0, 0, TAU); c.stroke(); } return; }
    const rise = kind === 'embers' ? -1 : kind === 'motes' ? -0.12 : 1; for (let i = 0; i < (kind === 'snow' ? 260 : 90); i++) { const [a, b, d, v] = drops[i], u = (((b + t * rise * (0.06 + v * 0.06)) % 1) + 1) % 1, p = cam.point([wrap(a * span + Math.sin(t * 0.7 + v * 20) * 0.5, e[0]), 6 - u * 6.2, wrap(d * span, e[2] - R * 0.4)]); if (!p || p[2] < 1) continue; if (kind === 'snow') { c.fillStyle = `rgba(240,246,255,${0.5 + v * 0.4})`; c.beginPath(); c.arc(p[0], p[1], (0.012 + v * 0.018) * p[3], 0, TAU); c.fill(); } else S.glow(c, p[0], p[1], (kind === 'embers' ? 0.07 : 0.05) * (0.6 + v) * p[3], kind === 'embers' ? '#ff8a3c' : '#ffe2a0', 0.8 * Math.abs(Math.sin(t * (0.8 + v) + a * 20))); }
  }

  return {
    name, place: P, inside: P.inside, narrow: P.narrow,
    /** one frame. view = { eye, target, f, cx, cy }, focus = how far away the subject stands */
    draw(c, t, view, actors = [], { focus = 0, dim = 0 } = {}) {
      const cam = makeCamera(view), live = P.locals.map((o) => { const [x, z] = o.at(t), v = turned(cam, x, z, { face: o.face, way: o.way, thin: 0.8 }); return { x, z, a: o.edge(t), draw(c, cm, p) { if (p[2] > 40 || p[0] < -1.5 * p[3] || p[0] > W + 1.5 * p[3]) return; c.save(); c.translate(p[0], p[1] - 0.471 * o.size * p[3]); c.scale(v.flip, 1); S.back = v.back; local(c, S, (o.size / 2) * p[3], t, o.i, o.pose, { wet: P.weather === 'rain' && !B.dry, dark: o.dark }); S.back = false; c.restore(); } }; }), B = makeBrush({ c, cam, S, t, light: P.light, fog: P.inside ? scale(P.near, 0.55) : fogged, density: P.density, warm: dawn(S, t) * (P.inside ? 0.6 : 0.8), line });
      if (P.inside) { c.fillStyle = B.color(P.ground, 6); c.fillRect(-80, -80, W + 160, H + 160); } else { sky(B, t); for (const f of P.ring) f(B); } B.dry = B.warm > 0.6; ground(B, t); reflect(B, [...live.filter((a) => cam.distance(a.x, a.z) < 14 && (!focus || cam.view([a.x, 0, a.z])[2] > focus * 0.72)), ...actors]);
      c.save(); c.globalCompositeOperation = 'lighter'; for (const l of P.lamps) B.spot(l.x, l.z, l.r, '#ffb653', l.soft ? 0.22 : 0.34); c.restore();
      const far = (o) => (o.near ? o.near(cam) : cam.distance(o.x, o.z)); for (const [, o] of P.shell.map((o) => [far(o), o]).sort((a, b) => b[0] - a[0])) o.draw(B);
      for (const a of actors) if (a.shadow !== 0) B.spot(a.x, a.z, a.shadow || 0.62, '#01030c', 0.75 * (a.a ?? 1));
      for (const a of live) if (cam.distance(a.x, a.z) < 26) B.spot(a.x, a.z, 0.5, '#01030c', 0.6 * a.a);
      const things = [...P.props.map((o) => [cam.view([o.x, 0, o.z])[2], o, 0]), ...actors.map((o) => [cam.view([o.x, 0, o.z])[2], o, 1]), ...live.map((o) => [cam.view([o.x, 0, o.z])[2], o, 3]), ...P.lamps.filter((l) => !l.soft).map((l) => [cam.view([l.x, 0, l.z])[2], l, 2])].filter(([d]) => d > -1.5).sort((a, b) => b[0] - a[0]);
      for (const [d, o, kind] of things) {
        if (kind === 1 && !o.extra) { const p = cam.point([o.x, 0, o.z]); if (p) o.draw(c, cam, p); continue; }
        const clear = focus ? smooth(seg(d, focus * 0.5, focus * 0.8)) : smooth(seg(d, 0.8, 2)); if (clear <= 0.02) continue; c.globalAlpha = clear;   // nothing may stand between the camera and its subject
        if (kind === 2) B.glow(o.x, o.y, o.z, o.r * 0.62, '#ffc56a', 0.75 * clear * (0.94 + 0.06 * Math.sin(t * 7 + o.z))); else if (kind === 3 || kind === 1) { const p = cam.point([o.x, 0, o.z]); c.globalAlpha = clear * (o.a ?? 1); if (p && p[2] > 0.8) o.draw(c, cam, p); } else o.draw(B); c.globalAlpha = 1;
      }
      for (const [x, y, r] of P.beams || []) { const a = cam.point([x, y, 0]), b = cam.point([x * 0.1, 0, 0]); if (!a || !b) continue; const g = c.createLinearGradient(a[0], a[1], b[0], b[1]); g.addColorStop(0, 'rgba(255,226,160,.42)'); g.addColorStop(1, 'rgba(255,226,160,.03)'); c.fillStyle = g; c.beginPath(); c.moveTo(a[0] - 0.12 * a[3], a[1]); c.lineTo(a[0] + 0.12 * a[3], a[1]); c.lineTo(b[0] + r * 0.8 * b[3], b[1]); c.lineTo(b[0] - r * 0.8 * b[3], b[1]); c.fill(); }
      weather(B, t); if (dim > 0) { c.fillStyle = `rgba(5,9,24,${dim})`; c.fillRect(-80, -80, W + 160, H + 160); } return cam;
    },
  };
}
