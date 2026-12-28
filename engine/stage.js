// The stage: what every scene draws with. It knows the frame size, the look, the safe zones, and how to fetch and draw
// illustrations, cards, labels and headings in the style of the current look.
import { TAU, clamp, lerp, seg, E, pop, ease, rng, hash, wob, mix, alpha, rgb, inkOn, contrast, rr, circle, poly, star } from './core.js';
import { fontOf, width, fit, block } from './text.js';
import { treat, sprite, softBlur } from './treat.js';
import { LOOKS } from './looks.js';
import { SPECIALS } from './specials.js';
import { solidOf, EYE_LEVEL, TALL, DISTANCE } from './solid/index.js';

export const SIZES = { short: [1080, 1920], long: [1920, 1080] };
const BUCKET = [140, 240, 380, 560, 800, 1000];

export function makeStage({ env, lib, look = 'aurora', format = 'short', k = 1, seed = 1, lang = 'en', opts = {} }) {
  const short = format !== 'long', [W, H] = SIZES[short ? 'short' : 'long'], L = { id: look, ...LOOKS[look] || LOOKS.aurora };
  const box = short ? { x: 70, y: 262, w: 940, h: 900 } : { x: 130, y: 96, w: 1660, h: 760 }; box.cx = box.x + box.w / 2; box.cy = box.y + box.h / 2; box.b = box.y + box.h; box.r = box.x + box.w;
  const cache = new Map(), mc = env.createCanvas(8, 8).getContext('2d'), deva = lang === 'hi';
  const S = { env, lib, L, W, H, k, short, box, seed, lang, opts, ground: short ? 1150 : 830, u: short ? 1 : 0.86, mc, cache, head: deva ? 'EL Poppins' : L.head, body: deva ? 'EL Poppins Semi' : L.body, num: L.num };
  S.dark = !!L.dark; S.pal = [L.accent, L.accent2, L.good, L.danger, mix(L.accent, L.accent2, 0.5), mix(L.accent, L.ink, 0.45)];
  S.rnd = (key) => rng(hash(seed + '|' + key));

  // ── cached drawing surfaces, in design units ─────────────────────────────────────────────────────────────────────
  S.layer = (key, w, h, draw, q = 1) => { let v = key && cache.get(key); if (v) return v; const r = Math.max(0.25, k * q), cv = env.createCanvas(Math.max(1, Math.ceil(w * r)), Math.max(1, Math.ceil(h * r))), c = cv.getContext('2d'); c.scale(r, r); draw(c, w, h); v = { cv, w, h }; if (key) cache.set(key, v); return v; };
  S.put = (c, l, x = 0, y = 0, w = l.w, h = l.h) => c.drawImage(l.cv, x, y, w, h);
  S.forget = (prefix) => { for (const key of cache.keys()) if (key.startsWith(prefix)) cache.delete(key); };
  /** a soft round light of any colour */
  S.glow = (c, x, y, r, color, a = 1) => { if (a <= 0 || r <= 0) return; const l = S.layer('glow' + color, 128, 128, (g) => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [p, v] of [[0, 1], [0.18, 0.78], [0.4, 0.36], [0.66, 0.1], [1, 0]]) q.addColorStop(p, alpha(color, v)); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }, 1 / k); const ga = c.globalAlpha; c.globalAlpha = ga * clamp(a); c.drawImage(l.cv, x - r, y - r, r * 2, r * 2); c.globalAlpha = ga; };

  // ── illustrations ────────────────────────────────────────────────────────────────────────────────────────────────
  /** make sure an object is ready to draw at `size` design units; returns a handle for S.obj */
  S.need = async (query, size = 500) => {
    let f = typeof query === 'object' && query ? query : lib.find(query); if (!f) return null; if (L.solid) { const s = solidOf(f.name || f.special); if (s) f = { special: s }; }
    if (f.special) { const sp = SPECIALS[f.special]; if (sp.prepare) { const key = 'prep' + f.special; if (!cache.has(key)) cache.set(key, await sp.prepare(S)); } if (sp.solid && !cache.has('warm' + f.special)) { cache.set('warm' + f.special, 1); sp.draw(env.createCanvas(8, 8).getContext('2d'), S, 24, 0); }   // models are built here, not in the middle of a shot
      return { special: f.special, k: sp.k || 1, still: sp.person || sp.bust || sp.floor ? 1 : 0, person: sp.person, bust: sp.bust, floor: sp.floor, solid: sp.solid }; }
    const px = Math.min(1000, size * k), n = BUCKET.find((b) => b >= px * 0.92) || 1000, key = `obj|${f.name}|${n}`; let sp = cache.get(key);
    if (!sp) { const base = await env.loadObject(f.name, n); if (!base) return null; sp = treat(env.createCanvas, base, n, L); cache.set(key, sp); }
    return { name: f.name, sp };
  };
  S.obj = (c, h, x, y, size, o = {}, t = 0) => {
    if (!h || size <= 1 || o.a === 0) return; if (S.turn && !S.turn.still && (h.person || (h.floor && S.low))) [x, y, size] = S.around(x, y, size, h.person);
    if (h.special) { c.save(); c.globalAlpha *= clamp(o.a ?? 1); c.translate(x, y); if (o.rot) c.rotate(o.rot); c.scale(o.sx ?? 1, o.sy ?? 1); SPECIALS[h.special].draw(c, S, (size / 2) * h.k, t); c.restore(); } else sprite(c, h.sp, x, y, size, o);
  };
  /** a contact shadow that sits an object on the ground */
  S.contact = (c, x, y, w, a = 0.4) => { if (L.lineArt) return; c.save(); c.translate(x, y); c.scale(1, 0.16); S.glow(c, 0, 0, w * 0.62, S.dark ? '#000000' : mix(L.ink, '#000000', 0.3), a); c.restore(); };

  /** where feet belong for a person of this size, so that smaller people simply stand further back in the 3D places */
  S.feet = (z) => { const base = S.ground + 36, R = short ? 330 : 270; return base - EYE_LEVEL * TALL * (R - z / 2); };

  /** when the camera circles the scene, whoever stands beside the middle moves across the picture and nearer or further away */
  S.around = (x, y, z, person = 1) => {
    const { yaw, eye } = S.turn, R = short ? 330 : 270, p = TALL * R, D = DISTANCE, base = S.ground + 36, s = person ? z / (2 * R) : 1, X = (x - W / 2) / (p * s), Z = D * (1 - 1 / s), C = Math.cos(yaw), q = Math.sin(yaw), s2 = D / Math.max(1, D - (X * q + Z * C)), z2 = (z * s2) / s, low = z * 0.47;
    return [W / 2 + p * s2 * (X * C - Z * q), y + low - (base + p * EYE_LEVEL * (s - 1)) + (base + p * eye * (s2 - 1)) - z2 * 0.47, z2];
  };

  // ── type ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  S.fit = (text, o) => fit(mc, text, { family: S.head, ...o });
  S.text = (c, f, x, y, o = {}) => block(c, f, x, y, { fill: L.ink, ...o });
  S.w = (text, family, size, sp = 0) => width(mc, text, family, size, sp);
  S.up = (s) => (deva || ['EL Playfair', 'EL Sketch', 'EL Caveat', 'EL Elite'].includes(S.head) ? String(s) : String(s).toUpperCase());
  /** keep type readable on any picture: outline in the opposite tone */
  S.halo = (size) => ({ stroke: L.lineArt ? L.bg[1] : S.dark ? alpha(L.bg[0], 0.85) : alpha(L.id === 'pop' ? '#ffffff' : L.bg[0], 0.9), sw: size * (L.id === 'pop' ? 0.2 : 0.14) });

  // ── cards, in the material of the look ───────────────────────────────────────────────────────────────────────────
  S.card = (c, x, y, w, h, { fill = L.card, a = 1, r, tone, tilt = 0, flat = 0 } = {}) => {
    c.save(); c.globalAlpha *= a; if (tilt) { c.translate(x + w / 2, y + h / 2); c.rotate(tilt); c.translate(-x - w / 2, -y - h / 2); }
    const st = L.cardStyle, R = r ?? { glass: 30, file: 5, paper: 8, comic: 24, outline: 0, chalk: 14, gilt: 3, soft: 34, tube: 26, print: 12 }[st];
    const soft = (col, al, dy, grow, n = 6) => { for (let i = n; i > 0; i--) { rr(c, x - (grow * i) / n, y - (grow * i) / n + dy, w + (2 * grow * i) / n, h + (2 * grow * i) / n, R + (grow * i) / n); c.fillStyle = alpha(col, al / n); c.fill(); } };
    if (st === 'glass') { if (!flat) soft('#000000', 0.5, 14, 26); rr(c, x, y, w, h, R); c.fillStyle = alpha(fill, 0.86); c.fill(); const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, alpha(L.ink, 0.13)); g.addColorStop(0.5, alpha(L.ink, 0.02)); c.fillStyle = g; c.fill(); c.lineWidth = 2.5; c.strokeStyle = tone || alpha(L.ink, 0.26); c.stroke(); }
    else if (st === 'file' || st === 'paper') { if (!flat) soft('#000000', S.dark ? 0.75 : 0.36, 12, 20); rr(c, x, y, w, h, R); c.fillStyle = fill; c.fill(); c.save(); c.clip(); const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(70,45,15,.16)'); c.fillStyle = g; c.fillRect(x, y, w, h); c.restore(); if (st === 'paper') { rr(c, x + 11, y + 11, w - 22, h - 22, Math.max(2, R - 4)); c.lineWidth = 2; c.strokeStyle = alpha(tone || L.line, 0.55); c.stroke(); } else if (tone) { c.fillStyle = tone; c.fillRect(x, y, w, 9); } }
    else if (st === 'comic') { if (!flat) { rr(c, x + 12, y + 14, w, h, R); c.fillStyle = L.ink; c.fill(); } rr(c, x, y, w, h, R); c.fillStyle = fill; c.fill(); c.lineWidth = 7; c.strokeStyle = L.ink; c.stroke(); if (tone) { c.save(); rr(c, x + 3.5, y + 3.5, w - 7, h - 7, R - 3); c.clip(); c.fillStyle = tone; c.fillRect(x, y, w, 18); c.restore(); } }
    else if (st === 'outline') { c.fillStyle = alpha(fill, 0.92); c.fillRect(x, y, w, h); c.lineWidth = 3; c.strokeStyle = tone || L.ink; c.strokeRect(x, y, w, h); c.lineWidth = 6; for (const [px, py, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) { c.beginPath(); c.moveTo(px + sx * 26, py); c.lineTo(px, py); c.lineTo(px, py + sy * 26); c.stroke(); } }
    else if (st === 'chalk') { rr(c, x, y, w, h, R); c.fillStyle = alpha(fill, 0.75); c.fill(); const q = rng(hash('c' + Math.round(w) + Math.round(h))); c.strokeStyle = alpha(tone || L.ink, 0.85); c.lineCap = 'round'; for (let p = 0; p < 2; p++) { c.lineWidth = p ? 2.2 : 4.4; const j = () => (q() - 0.5) * 9; c.beginPath(); c.moveTo(x + j(), y + j()); c.quadraticCurveTo(x + w / 2, y + j(), x + w + j(), y + j()); c.quadraticCurveTo(x + w + j(), y + h / 2, x + w + j(), y + h + j()); c.quadraticCurveTo(x + w / 2, y + h + j(), x + j(), y + h + j()); c.quadraticCurveTo(x + j(), y + h / 2, x + j(), y + j()); c.stroke(); } }
    else if (st === 'gilt') { if (!flat) soft('#000000', 0.7, 14, 24); rr(c, x, y, w, h, R); c.fillStyle = alpha(fill, 0.95); c.fill(); const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#7a5a20'); g.addColorStop(0.35, '#f7dc97'); g.addColorStop(0.6, '#a97c2e'); g.addColorStop(1, '#f1d084'); c.strokeStyle = tone || g; c.lineWidth = 3.5; c.stroke(); rr(c, x + 10, y + 10, w - 20, h - 20, 1); c.lineWidth = 1.4; c.globalAlpha *= 0.7; c.stroke(); }
    else if (st === 'soft') { if (!flat) soft(S.dark ? '#000000' : '#26364a', S.dark ? 0.4 : 0.2, 16, 30); rr(c, x, y, w, h, R); c.fillStyle = S.dark ? alpha(fill, 0.93) : fill; c.fill(); if (tone) { c.save(); c.clip(); c.fillStyle = tone; c.fillRect(x, y, 12, h); c.restore(); } }
    else if (st === 'tube') { rr(c, x, y, w, h, R); c.fillStyle = alpha(fill, 0.88); c.fill(); const col = tone || L.accent2; for (const [lw, al] of [[22, 0.1], [12, 0.2], [6, 0.55]]) { c.lineWidth = lw; c.strokeStyle = alpha(col, al); c.stroke(); } c.lineWidth = 2.6; c.strokeStyle = mix(col, '#ffffff', 0.6); c.stroke(); }
    else { if (!flat) { rr(c, x + 11, y + 12, w, h, R); c.fillStyle = tone || L.accent; c.fill(); } rr(c, x, y, w, h, R); c.fillStyle = fill; c.fill(); c.lineWidth = 5; c.strokeStyle = L.key || L.ink; c.stroke(); }
    c.restore();
  };
  /** the quiet colour for everything that is not the point of a chart */
  S.quiet = L.id === 'pop' ? '#8d8a97' : S.dark ? mix(L.ink, L.bg[1], 0.6) : mix(L.ink, L.card, 0.52);
  /** where a line coming from direction (dx, dy) first touches the object, as a fraction of its half size */
  S.touch = (h, dx, dy) => { if (!h?.sp) return 0.45; const key = `hit|${h.name}`; let m = cache.get(key); if (!m) { const n = 72, cv = env.createCanvas(n, n), c = cv.getContext('2d'); sprite(c, h.sp, n / 2, n / 2, n * 0.98, {}); m = c.getImageData(0, 0, n, n).data; cache.set(key, m); } const l = Math.hypot(dx, dy) || 1; for (let r = 1.3; r > 0; r -= 0.03) { const x = Math.round(36 + (dx / l) * r * 36), y = Math.round(36 + (dy / l) * r * 36); if (x >= 0 && y >= 0 && x < 72 && y < 72 && m[(y * 72 + x) * 4 + 3] > 120) return Math.max(0, r - 0.12); } return 0; };
  /** ink that reads on a card of this look */
  S.cardInk = L.cardInk; S.cardSub = mix(L.cardInk, L.card, 0.32);

  S.tagSize = (text, { size = 44, max = 420, lines = 2, strong = 0 } = {}) => { const f = S.fit(text || '', { family: strong ? S.head : S.body, w: max, size: size * (short ? 1 : 1.12), min: 24, lines, lh: 1.14 }); return [f.width + f.size * 1.04, f.height + f.size * 0.6]; };
  /** short label under or beside an object */
  S.tag = (c, text, x, y, { size = 44, max = 420, fill, ink, a = 1, grow = 1, lines = 2, strong = 0 } = {}) => {
    if (!text || grow <= 0 || a <= 0) return 0; const f = S.fit(text, { family: strong ? S.head : S.body, w: max, size: size * (short ? 1 : 1.12), min: 24, lines, lh: 1.14 }), px = f.size * 0.52, py = f.size * 0.3, w = f.width + px * 2, h = f.height + py * 2;
    c.save(); c.globalAlpha *= a; c.translate(x, y); c.scale(grow, grow); const st = L.cardStyle, bg = fill || { glass: L.ink, file: L.card, paper: L.accent, comic: '#ffffff', outline: L.bg[1], chalk: L.bg[1], gilt: L.accent, soft: S.dark ? L.ink : L.cardInk, tube: L.card, print: L.key }[st];
    const fg = ink || (fill ? inkOn(fill) : { glass: L.bg[0], file: L.cardInk, paper: '#fff8e6', comic: L.ink, outline: L.ink, chalk: L.ink, gilt: '#1b1206', soft: S.dark ? L.bg[0] : '#ffffff', tube: L.ink, print: '#fbf0d2' }[st]);
    if (st === 'paper') { const d = h * 0.36; c.fillStyle = mix(bg, '#000000', 0.3); poly(c, [[-w / 2 - d, -h / 2 + 10], [-w / 2 + 14, -h / 2 + 10], [-w / 2 + 14, h / 2 + 10], [-w / 2 - d, h / 2 + 10], [-w / 2 - d * 0.45, 10]]); c.fill(); poly(c, [[w / 2 + d, -h / 2 + 10], [w / 2 - 14, -h / 2 + 10], [w / 2 - 14, h / 2 + 10], [w / 2 + d, h / 2 + 10], [w / 2 + d * 0.45, 10]]); c.fill(); c.fillStyle = bg; c.fillRect(-w / 2, -h / 2, w, h); }
    else if (st === 'outline') { c.fillStyle = bg; c.fillRect(-w / 2, -h / 2, w, h); c.lineWidth = 2.5; c.strokeStyle = L.ink; c.strokeRect(-w / 2, -h / 2, w, h); }
    else if (st === 'chalk') { c.fillStyle = alpha(bg, 0.7); c.fillRect(-w / 2, -h / 2, w, h); c.strokeStyle = alpha(L.accent, 0.95); c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(-w / 2 + 8, h / 2 - 2); c.quadraticCurveTo(0, h / 2 + 7, w / 2 - 8, h / 2 - 5); c.stroke(); }
    else if (st === 'tube') { rr(c, -w / 2, -h / 2, w, h, h / 2); c.fillStyle = alpha(bg, 0.92); c.fill(); c.lineWidth = 7; c.strokeStyle = alpha(fill || L.accent, 0.3); c.stroke(); c.lineWidth = 2.6; c.strokeStyle = mix(fill || L.accent, '#ffffff', 0.35); c.stroke(); }
    else if (st === 'file') { c.rotate(-0.012); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(-w / 2 + 5, -h / 2 + 7, w, h); c.fillStyle = bg; c.fillRect(-w / 2, -h / 2, w, h); }
    else { const r = { glass: h / 2, comic: 16, gilt: 3, soft: h / 2, print: 6 }[st] ?? 12; if (st === 'comic') { rr(c, -w / 2 + 6, -h / 2 + 7, w, h, r); c.fillStyle = L.ink; c.fill(); } rr(c, -w / 2, -h / 2, w, h, r); c.fillStyle = bg; c.fill(); if (st === 'comic') { c.lineWidth = 5; c.strokeStyle = L.ink; c.stroke(); } }
    S.text(c, f, 0, 0, { fill: fg }); c.restore(); return w;
  };
  /** the heading of a scene, with the finish each look calls for */
  S.title = (c, text, t, { x = box.cx, y = box.y + (short ? 62 : 50), w = box.w, size = short ? 82 : 76, lines = 2, at = 0, out = 1e9 } = {}) => {
    if (!text) return 0; const f = S.fit(S.up(text), { w: w * 0.94, size, min: 34, lines, lh: 1.06 }), u = ease(t, at, at + 0.45, E.out5), a = u * (1 - seg(t, out, out + 0.2)); if (a <= 0) return f.height; c.save(); c.globalAlpha *= a; const st = L.cardStyle, by = y + f.height / 2;
    if (st === 'comic' || st === 'print') { c.translate(x, y); c.rotate(-0.022); c.translate(-x, -y); }
    const h = S.halo(f.size); S.text(c, f, x, y + (1 - u) * 24, { fill: L.ink, stroke: h.stroke, sw: h.sw });
    const uw = Math.min(w * 0.94, f.width) * ease(t, at + 0.15, at + 0.6, E.out);
    if (st === 'chalk') { c.strokeStyle = L.accent; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - uw / 2, by + 14); c.quadraticCurveTo(x, by + 24, x + uw / 2, by + 8); c.stroke(); }
    else if (st === 'gilt' || st === 'paper') { const d = uw * 0.32; c.strokeStyle = L.accent; c.fillStyle = L.accent; c.lineWidth = 3; c.beginPath(); c.moveTo(x - d, by + 20); c.lineTo(x - 18, by + 20); c.moveTo(x + 18, by + 20); c.lineTo(x + d, by + 20); c.stroke(); poly(c, [[x, by + 11], [x + 9, by + 20], [x, by + 29], [x - 9, by + 20]]); c.fill(); }
    else if (st === 'soft' || st === 'glass' || st === 'tube' || st === 'outline') { c.fillStyle = L.accent; if (st === 'tube') { c.fillStyle = alpha(L.accent, 0.3); rr(c, x - uw * 0.17 - 5, by + 9, uw * 0.34 + 10, 18, 9); c.fill(); c.fillStyle = L.accent; } rr(c, x - uw * 0.17, by + 14, uw * 0.34, 8, st === 'outline' ? 0 : 4); c.fill(); }
    c.restore(); return f.height + 30;
  };
  /** a small line of context (place, date, source) */
  S.small = (c, text, x, y, { size = 40, max = box.w * 0.9, fill = L.sub, a = 1, align = 'center', lines = 2, halo = 1 } = {}) => { if (!text || a <= 0) return; const f = S.fit(text, { family: S.body, w: max, size, min: 24, lines, lh: 1.2 }), h = S.halo(f.size); c.save(); c.globalAlpha *= a; S.text(c, f, x, y, { fill, align, stroke: halo ? h.stroke : undefined, sw: h.sw }); c.restore(); return f; };
  return S;
}
