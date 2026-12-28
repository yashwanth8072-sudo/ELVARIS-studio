// The stickman cast: a crowned hero with a red cape and a sword, and the plain stick people around him. All of them are one
// jointed figure in different poses, drawn on a 1024-unit sheet with the feet near y 936, so they always match each other.
import { TAU, lerp, mix, alpha, circle, poly, star } from './core.js';

const INK = '#0a0a0e', WHITE = '#fdfdfd', SKIN = { body: WHITE, line: INK }, SHADOW = { body: '#33427a', line: '#0a1024' };
const GOLD = ['#ffe27a', '#f3bd2b', '#b9801c'], RED = ['#e02b45', '#c5162f', '#7d0f22'], STEEL = ['#eef3f8', '#b9c5d1', '#8593a3'];
const EDGE = 11;                                       // half the width of the black outline

/** a limb or any open line, outlined: first in ink, then in the body colour */
function limb(c, pts, w, skin) { c.lineCap = c.lineJoin = 'round'; const path = () => { c.beginPath(); c.moveTo(...pts[0]); if (pts.length === 3) { const [a, b, d] = pts, k = 0.24; c.lineTo(lerp(b[0], a[0], k), lerp(b[1], a[1], k)); c.quadraticCurveTo(b[0], b[1], lerp(b[0], d[0], k), lerp(b[1], d[1], k)); c.lineTo(...d); } else for (const p of pts.slice(1)) c.lineTo(...p); }; return { ink() { path(); c.lineWidth = w + EDGE * 2; c.strokeStyle = skin.line; c.stroke(); }, fill() { path(); c.lineWidth = w; c.strokeStyle = skin.body; c.stroke(); } }; }
const blob = (c, x, y, rx, ry, skin, rot = 0) => ({ ink() { c.beginPath(); c.ellipse(x, y, rx + EDGE, ry + EDGE, rot, 0, TAU); c.fillStyle = skin.line; c.fill(); }, fill() { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fillStyle = skin.body; c.fill(); } });
/** parts that belong together share one outline */
const together = (parts) => { for (const p of parts) p.ink(); for (const p of parts) p.fill(); };
const shape = (c, path, fill, w = EDGE) => { path(); c.lineJoin = 'round'; c.lineWidth = w * 2; c.strokeStyle = INK; c.stroke(); c.fillStyle = fill; c.fill(); };

/** the cape hangs from the shoulders; blow = how far the wind carries it, spread = held open to the sides */
function cape(c, t, { blow = 1, spread = 0, hem = 815, hands } = {}) {
  const w = (k, a) => Math.sin(t * 2.6 + k) * a, L = 440 - 235 * blow - 120 * spread, R = 600 + 40 * (1 - blow) + 270 * spread, y = (k, a) => hem + w(k, a), m = (u) => lerp(L, R, u);
  const path = () => { c.beginPath(); c.moveTo(430, 440); if (hands) { c.quadraticCurveTo(330, 470, ...hands[0]); c.quadraticCurveTo(hands[0][0] - 30, 640, L - 14 + w(1.6, 16), y(0, 14) - 60); } else c.bezierCurveTo(lerp(360, 330, blow), 560, L - 6 + w(1, 8), hem - 190, L - 14 + w(1.6, 16), y(0, 14) - 60); c.quadraticCurveTo(L + 6, y(0.4, 12) - 6, m(0.12) + 4, y(0.5, 10) + 12); c.quadraticCurveTo(m(0.22), y(1, 16) - 74, m(0.36), y(1.4, 14) - 46); c.quadraticCurveTo(m(0.5), y(2, 14) + 26, m(0.66), y(2.6, 10) + 12); c.quadraticCurveTo(m(0.86), y(3, 10), m(1) + w(3, 6), y(3.4, 12) - 62); if (hands) { c.quadraticCurveTo(hands[1][0] + 30, 640, ...hands[1]); c.quadraticCurveTo(694, 470, 585, 440); } else c.bezierCurveTo(R + 14, hem - 210, 606, 540, 585, 440); c.closePath(); };
  shape(c, path, RED[2]); c.save(); path(); c.clip();
  c.fillStyle = RED[1]; c.beginPath(); c.moveTo(430, 430); c.bezierCurveTo(330, 560, L - 40, hem - 190, L - 60, hem + 40); c.lineTo(m(0.13), hem + 60); c.bezierCurveTo(m(0.12), hem - 110, m(0.36), 610, 470, 470); c.fill();
  c.fillStyle = RED[0]; c.beginPath(); c.moveTo(405, 470); c.bezierCurveTo(330, 590, L - 30, hem - 170, L - 60, hem); c.lineTo(L + 6 + w(1.6, 10), hem - 40); c.bezierCurveTo(L + 34, hem - 170, 350, 590, 425, 470); c.fill();
  c.fillStyle = alpha(RED[1], 0.75); for (const [u, k] of [[0.42, 0.1], [0.6, 0.06], [0.9, 0.07]]) { c.beginPath(); c.moveTo(lerp(m(u), 510, 0.6), 600); c.quadraticCurveTo(m(u - 0.03), hem - 110, m(u - k), hem + 50); c.lineTo(m(u + k), hem + 50); c.quadraticCurveTo(m(u + 0.04), hem - 120, lerp(m(u), 510, 0.6) + 12, 600); c.fill(); }
  c.lineCap = 'round'; c.lineWidth = 9; c.strokeStyle = INK; c.beginPath(); c.moveTo(m(0.12) + 2, hem + 6 + w(0.5, 10)); c.bezierCurveTo(m(0.13), hem - 90, m(0.3), 640, 420, 520); c.stroke(); c.restore();
}
function collar(c) {
  shape(c, () => { c.beginPath(); c.moveTo(384, 470); c.quadraticCurveTo(394, 408, 456, 398); c.quadraticCurveTo(496, 404, 498, 436); c.quadraticCurveTo(470, 448, 444, 434); c.quadraticCurveTo(404, 440, 384, 470); c.closePath(); }, RED[1]);
  shape(c, () => { c.beginPath(); c.moveTo(540, 434); c.quadraticCurveTo(542, 406, 574, 400); c.quadraticCurveTo(598, 410, 602, 444); c.quadraticCurveTo(566, 428, 540, 434); c.closePath(); }, RED[1]);
  c.lineCap = 'round'; c.lineWidth = 8; c.strokeStyle = RED[0]; c.beginPath(); c.moveTo(402, 440); c.quadraticCurveTo(424, 412, 464, 412); c.stroke();
}
/** x, y = the hand on the grip, a = the direction the blade points */
function sword(c, x, y, a, glow, S) {
  c.save(); c.translate(x, y); c.rotate(a); if (glow > 0) { S.glow(c, 330, 0, 330, '#ffc247', 0.5 * glow); S.glow(c, 500, 0, 150, '#fff0b8', 0.8 * glow); }
  shape(c, () => poly(c, [[60, -27], [472, -27], [528, 0], [472, 27], [60, 27]]), STEEL[1]); c.fillStyle = STEEL[0]; poly(c, [[60, -27], [472, -27], [528, 0], [60, 0]]); c.fill(); c.fillStyle = STEEL[2]; poly(c, [[60, 8], [480, 8], [500, 14], [472, 27], [60, 27]]); c.fill(); c.lineWidth = 5; c.strokeStyle = alpha(INK, 0.75); c.beginPath(); c.moveTo(66, 1); c.lineTo(500, 1); c.stroke();
  c.fillStyle = '#ffffff'; for (const p of [300, 334]) { poly(c, [[p, -24], [p + 15, -24], [p - 8, -4], [p - 23, -4]]); c.fill(); }
  shape(c, () => { c.beginPath(); c.rect(-62, -14, 110, 28); }, '#7a4320'); c.lineWidth = 6; c.strokeStyle = '#4b2611'; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-50 + i * 20, -14); c.lineTo(-40 + i * 20, 14); c.stroke(); }
  shape(c, () => circle(c, -76, 0, 18), GOLD[1]); c.fillStyle = GOLD[0]; circle(c, -80, -6, 7); c.fill(); shape(c, () => { c.beginPath(); c.moveTo(66, -66); c.quadraticCurveTo(40, -30, 40, 0); c.quadraticCurveTo(40, 30, 66, 66); c.lineTo(42, 68); c.quadraticCurveTo(12, 30, 12, 0); c.quadraticCurveTo(12, -30, 42, -68); c.closePath(); }, GOLD[1]); c.lineWidth = 6; c.strokeStyle = GOLD[0]; c.beginPath(); c.moveTo(50, -56); c.quadraticCurveTo(28, -28, 27, 0); c.stroke(); c.restore();
}
const CROWN = [[397, 236], [378, 138], [402, 166], [414, 188], [429, 180], [433, 162], [424, 146], [436, 116], [455, 134], [449, 153], [459, 173], [476, 180], [495, 166], [501, 142], [488, 122], [512, 88], [536, 122], [523, 142], [529, 166], [548, 180], [565, 173], [575, 153], [569, 134], [588, 116], [600, 146], [591, 162], [595, 180], [610, 188], [622, 166], [645, 138], [627, 236], [560, 219], [512, 250], [464, 219]];
function crown(c, t, back = 0) {
  shape(c, () => poly(c, CROWN), GOLD[1]); c.save(); poly(c, CROWN); c.clip(); c.fillStyle = GOLD[2]; for (const p of [[[512, 88], [540, 122], [523, 142], [529, 166], [512, 172]], [[588, 116], [604, 146], [591, 162], [597, 186], [584, 180]], [[645, 138], [627, 240], [604, 236], [618, 180]], [[436, 116], [460, 134], [449, 153], [459, 176], [440, 182]], [[378, 138], [402, 166], [414, 190], [404, 200]]]) { poly(c, p); c.fill(); }
  c.fillStyle = GOLD[0]; for (const p of [[[512, 88], [486, 122], [501, 142], [497, 166], [512, 170]], [[452, 180], [474, 184], [470, 214], [448, 214]], [[588, 116], [567, 134], [575, 153], [566, 174], [580, 180]]]) { poly(c, p); c.fill(); }
  c.lineJoin = 'round'; for (const [w, col, o] of [[25, INK, 0], [13, GOLD[0], 3]]) { c.lineWidth = w; c.strokeStyle = col; c.beginPath(); c.moveTo(390, 232 + o); c.lineTo(464, 214 + o); c.lineTo(512, 243 + o); c.lineTo(560, 214 + o); c.lineTo(634, 232 + o); c.stroke(); }
  const u = ((t * 0.32) % 1.5) - 0.2, x = lerp(370, 650, u); c.fillStyle = 'rgba(255,255,255,.4)'; poly(c, [[x, 80], [x + 30, 80], [x - 14, 260], [x - 44, 260]]); c.fill(); c.restore();
  for (const [x, y] of [[404, 210], [432, 203], [466, 198], [558, 198], [592, 203], [620, 210]]) { circle(c, x, y, 7); c.fillStyle = INK; c.fill(); circle(c, x - 1, y - 1, 3.6); c.fillStyle = '#8b8f98'; c.fill(); }
  if (back) return; star(c, 512, 191, 23, 0.42); c.lineJoin = 'round'; c.lineWidth = 6; c.strokeStyle = INK; c.stroke(); c.fillStyle = RED[0]; c.fill();
}
/** mood: bold · fierce · kind · sad · happy */
function face(c, mood, t) {
  const blink = (t + 0.7) % 3.4 < 0.12 ? 0.12 : 1; c.fillStyle = c.strokeStyle = INK; c.lineCap = c.lineJoin = 'round';
  if (mood === 'happy') { c.lineWidth = 10; for (const x of [466, 558]) { c.beginPath(); c.arc(x, 304, 15, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); } } else for (const x of [466, 558]) { c.beginPath(); c.ellipse(x, mood === 'sad' ? 304 : 297, 12, 16 * blink, 0, 0, TAU); c.fill(); if (blink === 1) { circle(c, x - 4, (mood === 'sad' ? 304 : 297) - 6, 4); c.fillStyle = WHITE; c.fill(); c.fillStyle = INK; } }
  const brow = { bold: [-34, -12], fierce: [-40, -6], kind: [-32, -34], sad: [-20, -38], happy: [-32, -36] }[mood]; c.lineWidth = 9; for (const [x, s] of [[466, 1], [558, -1]]) { c.beginPath(); c.moveTo(x - 34 * s, 300 + brow[0]); c.quadraticCurveTo(x - 6 * s, 300 + Math.min(...brow) - 2, x + 26 * s, 300 + brow[1]); c.stroke(); }
  c.lineWidth = 8; c.beginPath(); if (mood === 'bold') { c.moveTo(474, 339); c.quadraticCurveTo(464, 338, 466, 349); c.moveTo(468, 343); c.quadraticCurveTo(492, 368, 537, 358); } else if (mood === 'fierce') { c.moveTo(478, 356); c.quadraticCurveTo(512, 342, 546, 356); } else if (mood === 'sad') { c.moveTo(488, 362); c.quadraticCurveTo(512, 344, 536, 362); } else { c.moveTo(476, 344); c.quadraticCurveTo(512, mood === 'happy' ? 384 : 372, 548, 344); } c.stroke();
}

/** the same person seen from behind: no face, the sword and the far arm first, and the cape over everything but the head */
function behind(c, S, t, p) {
  const skin = p.skin || SKIN, breath = Math.sin(t * 2.1) * 3, foot = (q, s) => blob(c, q[0] + 10 * s, q[1] + 8, 37, 22, skin), arm = (q) => q && together([limb(c, q, 58, skin), blob(c, ...q[2], 35, 33, skin)]);
  c.save(); c.translate(512, 936); c.scale(-1, 1); c.rotate(p.lean || 0); c.translate(-512, -936 + (p.dy || 0)); if (p.sword?.front) { c.save(); if (p.sword.planted) { c.beginPath(); c.rect(-200, -400, 1424, 1346 - (p.dy || 0)); c.clip(); } sword(c, ...p.sword.at, p.sword.glow || 0, S); c.restore(); } p.arms.forEach(arm);
  const [F, G] = p.legs; together([limb(c, F, 58, skin), limb(c, G, 58, skin), foot(F[2], p.toes?.[0] ?? -1), foot(G[2], p.toes?.[1] ?? 1), limb(c, [[515, 455 + breath], [515, 622]], 108, skin), limb(c, [[512, 400], [512, 440]], 46, skin)]);
  if (p.hero) { cape(c, t, p.cape); shape(c, () => { c.beginPath(); c.moveTo(430, 470); c.quadraticCurveTo(440, 404, 512, 402); c.quadraticCurveTo(586, 404, 600, 470); c.quadraticCurveTo(512, 498, 430, 470); c.closePath(); }, RED[1]); }
  c.save(); const h = p.head || {}; c.translate(512 + (h.x || 0), 400 + (h.y || 0) + breath); c.rotate(h.a || 0); c.translate(-512, -400); together([blob(c, 512, 300, 113, 109, skin)]); p.hat?.(c); if (p.hero) crown(c, t, 1); c.restore();
  if (p.sword && !p.sword.front) sword(c, ...p.sword.at, p.sword.glow || 0, S); c.restore();
}
/** one person. p: legs [[hip, knee, foot] x2], arms [[shoulder, elbow, hand] x2], lean, dy, mood, crown/cape/sword */
function figure(c, S, t, p) {
  if (S.back) return behind(c, S, t, p);
  const skin = p.skin || SKIN, hero = !!p.hero, breath = Math.sin(t * 2.1) * 3, [A, B] = p.arms, foot = (q, s) => blob(c, q[0] + 13 * s, q[1] + 10, 39, 23, skin);
  c.save(); c.translate(512, 936); c.rotate(p.lean || 0); c.translate(-512, -936 + (p.dy || 0)); if (hero) cape(c, t, p.cape); if (p.sword && !p.sword.front) sword(c, ...p.sword.at, p.sword.glow || 0, S);
  const [F, G] = p.legs; together([limb(c, F, 58, skin), limb(c, G, 58, skin), foot(F[2], p.toes?.[0] ?? -1), foot(G[2], p.toes?.[1] ?? 1), limb(c, [[515, 455 + breath], [515, 622]], 108, skin), limb(c, [[512, 400], [512, 440]], 46, skin)]);
  if (!p.wide) { c.lineCap = 'round'; c.lineWidth = 9; c.strokeStyle = skin.line; c.beginPath(); c.moveTo(500, 680); c.quadraticCurveTo(515, 668, 532, 676); c.stroke(); }
  c.save(); c.translate(0, breath * 0.6); if (hero) collar(c); c.restore();
  const armOf = (q) => { if (!q) return; together([limb(c, q, 58, skin), blob(c, ...q[2], 35, 33, skin)]); const s = q[0][0] < 512 ? 1 : -1; c.fillStyle = skin.body; c.beginPath(); c.ellipse(q[0][0] + 24 * s, q[0][1] + 12, 32, 32, 0, 0, TAU); c.fill(); }; armOf(A);
  c.save(); const h = p.head || {}; c.translate(512 + (h.x || 0), 400 + (h.y || 0) + breath); c.rotate(h.a || 0); c.translate(-512, -400); together([blob(c, 512, 300, 113, 109, skin)]); if (p.mood) c.save(), c.translate(h.look || 0, 0), face(c, p.mood, t), c.restore(); p.hat?.(c); if (hero) crown(c, t); c.restore();
  if (p.sword?.front) { c.save(); if (p.sword.planted) { c.beginPath(); c.rect(-200, -400, 1424, 1346 - (p.dy || 0)); c.clip(); } sword(c, ...p.sword.at, p.sword.glow || 0, S); c.restore(); } armOf(B); if (p.sword) { c.lineCap = 'round'; c.lineWidth = 7; c.strokeStyle = skin.line; const [x, y] = B[2]; c.beginPath(); c.moveTo(x - 20, y - 4); c.quadraticCurveTo(x - 2, y + 6, x + 6, y - 8); c.stroke(); } c.restore();
}

const STAND = [[[487, 645], [452, 770], [416, 902]], [[545, 645], [580, 770], [612, 902]]], CARRY = { at: [718, 430, Math.PI + 0.353] };
const walkLegs = (t, sp = 6.4, st = 96) => [0, Math.PI].map((o, i) => { const a = t * sp + o, x = Math.sin(a) * st, up = Math.max(0, Math.cos(a)) * 44, hx = i ? 535 : 495; return [[hx, 645], [hx + x * 0.45 + 16 + up * 0.5, 772 - up * 0.4], [hx + x, 904 - up]]; });
const swing = (t, sp = 6.4) => Math.sin(t * sp);
/** centre the 1024 sheet on 0,0 */
const sheet = (draw, more = {}) => ({ k: 1, cast: 1, ...more, draw(c, S, r, t) { const k = r / 450, f = more.fit || 1; c.save(); c.scale(k, k); c.translate(0, 424); c.scale(f, f); c.translate(-512 + (more.dx || 0), -936); draw(c, S, t); c.restore(); } });
const person = (x, y, k, fn) => (c) => { c.save(); c.translate(x, y); c.scale(k, k); c.translate(-512, -936); fn(c); c.restore(); };
function umbrella(c, x, y, r, col) { c.lineCap = 'round'; c.lineWidth = 12; c.strokeStyle = SHADOW.line; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + r * 1.25); c.stroke(); c.beginPath(); c.moveTo(x - r, y + r * 0.16); c.quadraticCurveTo(x - r * 0.8, y - r * 0.66, x, y - r * 0.74); c.quadraticCurveTo(x + r * 0.8, y - r * 0.66, x + r, y + r * 0.16); for (let i = 2; i >= -1; i--) c.quadraticCurveTo(x + (i - 0.5) * r * 0.5, y - r * 0.02, x + (i - 1) * r * 0.5, y + r * 0.16); c.closePath(); c.lineJoin = 'round'; c.lineWidth = 14; c.stroke(); c.fillStyle = col; c.fill(); }

const shelter = (t) => { const r = Math.sin(t * 2) * 8; return { hero: 1, legs: STAND, cape: { blow: 0.75, spread: 1, hem: 850, hands: [[222, 430 + r], [802, 430 - r]] }, arms: [[[452, 466], [330, 474], [222, 430 + r]], [[572, 466], [694, 474], [802, 430 - r]]] }; };
const SEATED = [[[487, 690], [440, 730], [452, 902]], [[545, 690], [590, 730], [578, 902]]];
const SITTING = { dy: 22, wide: 1, legs: SEATED, head: { a: 0.06, y: 12 }, arms: [[[455, 470], [404, 580], [478, 668]], [[572, 470], [624, 580], [552, 668]]] };
const seat = (c) => { c.lineJoin = 'round'; c.fillStyle = '#26304d'; c.strokeStyle = INK; c.lineWidth = EDGE * 2; c.beginPath(); c.rect(372, 735, 286, 190); c.stroke(); c.fill(); c.fillStyle = '#35426a'; c.fillRect(372, 735, 286, 26); };
/** from behind, the box hides the legs */
const seated = (c, S, t, p) => { if (!S.back) seat(c); figure(c, S, t, p); if (S.back) seat(c); };

export const CAST = {
  'stickman hero': sheet((c, S, t) => figure(c, S, t, { hero: 1, mood: 'bold', legs: STAND, cape: { blow: 1 }, sword: CARRY, arms: [[[452, 462], [368, 525], [440, 618]], [[572, 462], [652, 522], [716, 430]]] })),
  'stickman hero walking': sheet((c, S, t) => { const s = swing(t); figure(c, S, t, { hero: 1, mood: 'bold', legs: walkLegs(t), toes: [1, 1], wide: 1, lean: 0.035, dy: -Math.abs(Math.cos(t * 6.4)) * 12, cape: { blow: 1.15, hem: 795 }, sword: CARRY, head: { look: 16 }, arms: [[[455, 462], [392 - s * 20, 556], [396 - s * 46, 648]], [[572, 462], [652, 522], [716, 430]]] }); }),
  'stickman hero charging': sheet((c, S, t) => { const s = swing(t, 11); figure(c, S, t, { hero: 1, mood: 'fierce', legs: walkLegs(t, 11, 150), toes: [1, 1], wide: 1, lean: 0.13, dy: -Math.abs(Math.cos(t * 11)) * 22, cape: { blow: 1.35, hem: 740 }, sword: { at: [722, 330, -0.95 + s * 0.05], front: 1, glow: 0.7 }, head: { look: 18 }, arms: [[[455, 462], [380, 540 + s * 20], [330 - s * 30, 470]], [[572, 466], [676, 440], [722, 330]]] }); }, { fit: 0.84, dx: -60 }),
  'stickman hero victorious': sheet((c, S, t) => { const k = Math.sin(t * 3) * 0.03; figure(c, S, t, { hero: 1, mood: 'happy', legs: STAND, cape: { blow: 1 }, sword: { at: [668, 292, -1.42 + k], front: 1, glow: 1 }, arms: [[[452, 462], [368, 525], [440, 618]], [[572, 470], [664, 424], [668, 292]]] }); }, { fit: 0.8, dx: -20 }),
  'stickman hero helping': sheet((c, S, t) => { const r = Math.sin(t * 1.8) * 8; figure(c, S, t, { hero: 1, mood: 'kind', dy: 150, wide: 1, legs: [[[490, 645], [386, 706], [372, 758]], [[545, 645], [664, 640], [650, 754]]], cape: { blow: 0.7, hem: 725 }, head: { a: 0.08, look: 14 }, arms: [[[452, 462], [392, 560], [424, 654]], [[572, 470], [690, 520], [806 + r, 470]]] }); }),
  'stickman hero shielding': sheet((c, S, t) => figure(c, S, t, { ...shelter(t), mood: 'fierce' })),
  'stickman hero sheltering child': sheet((c, S, t) => { const hero = () => figure(c, S, t, { ...shelter(t), mood: 'kind', head: { a: 0.05 } }), child = person(512, 940, 0.56, (d) => seated(d, S, t, { ...SITTING, mood: 'sad' })); if (S.back) child(c); hero(); if (!S.back) child(c); }),
  'stickman hero tired': sheet((c, S, t) => figure(c, S, t, { hero: 1, mood: 'sad', dy: 176, wide: 1, legs: [[[490, 645], [396, 676], [372, 734]], [[545, 645], [630, 650], [628, 728]]], cape: { blow: 0.35, hem: 712 }, sword: { at: [690, 400, Math.PI / 2], front: 1, planted: 1 }, head: { a: -0.1, y: 16 }, arms: [[[452, 470], [400, 560], [452, 636]], [[572, 470], [648, 500], [690, 400]]] })),
  'sad stickman': sheet((c, S, t) => seated(c, S, t, { ...SITTING, mood: 'sad' })),
  'happy stickman': sheet((c, S, t) => { const s = Math.sin(t * 7); figure(c, S, t, { mood: 'happy', dy: -Math.abs(Math.sin(t * 4)) * 16, legs: STAND, arms: [[[455, 465], [390, 560], [420, 650]], [[572, 465], [670, 420], [700 + s * 26, 300]]] }); }),
  'shadow stickman': sheet((c, S, t) => { S.glow(c, 512, 560, 560, '#8b1230', 0.4); figure(c, S, t, { skin: { body: '#16151f', line: '#b3203c' }, legs: STAND, arms: [[[452, 465], [350, 540], [372, 660]], [[572, 465], [674, 540], [652, 660]]] }); c.save(); c.translate(0, Math.sin(t * 2.1) * 3); c.fillStyle = '#ff3b57'; if (!S.back) for (const s of [1, -1]) { poly(c, [[512 - 74 * s, 278], [512 - 20 * s, 306], [512 - 66 * s, 312]]); c.fill(); S.glow(c, 512 - 50 * s, 300, 60, '#ff3b57', 0.7); } c.restore(); }),
  'stickman crowd': sheet((c, S, t) => { [[210, 850, 0.6, 1], [640, 846, 0.58, 2.4], [420, 880, 0.7, 4], [850, 888, 0.72, 5.2], [150, 936, 0.84, 3.1], [620, 940, 0.88, 0.4]].forEach(([x, y, k, o], i) => { const u = t + o, s = swing(u, 4.6), skin = i < 2 ? { body: '#4a5f9f', line: '#17224a' } : i < 4 ? { body: '#3e5190', line: '#111a3c' } : SHADOW; person(x + Math.sin(t * 0.5 + o) * 22, y, k, (d) => { figure(d, S, u, { skin, legs: walkLegs(u, 4.6, 70), toes: [1, 1], wide: 1, dy: -Math.abs(Math.cos(u * 4.6)) * 9, arms: [[[455, 465], [424 - s * 20, 560], [404 - s * 40, 650]], [[572, 465], [640, 540], [664, 440]]] }); umbrella(d, 664, 210, 215, i % 2 ? mix(skin.body, '#000000', 0.25) : mix(skin.body, '#6d7fc0', 0.2)); })(c); }); }),
};
/** one of the people who walk past, on a sheet of his own: every second one carries an umbrella */
const PASSING = [{ body: '#4a5f9f', line: '#17224a' }, { body: '#3e5190', line: '#111a3c' }, SHADOW, { body: '#5a6cab', line: '#1a2450' }];
export function passerBy(c, S, r, t, i) { const skin = PASSING[i % 4], s = swing(t, 4.6), open = i % 2 === 0; sheet((d) => { figure(d, S, t, { skin, legs: walkLegs(t, 4.6, 70), toes: [1, 1], wide: 1, dy: -Math.abs(Math.cos(t * 4.6)) * 9, arms: [[[455, 465], [424 - s * 20, 560], [404 - s * 40, 650]], open ? [[572, 465], [640, 540], [664, 440]] : [[572, 465], [604 + s * 20, 560], [584 + s * 40, 650]]] }); if (open) umbrella(d, 664, 210, 215, mix(skin.body, i % 4 ? '#000000' : '#c5162f', 0.3)); }).draw(c, S, r, t); }
/** the people who live in a place. They are smaller in colour than the cast, so the eye stays on the story */
const COATS = ['#7f8fc4', '#a08578', '#6f9a92', '#a57f96', '#8c8bb4', '#9a9470'], HATS = ['#8c3b46', '#35507f', '#4d6b4a', '#6a4a78', '#7a5a35'];
const HAT = [null, (c, k) => { shape(c, () => { c.beginPath(); c.moveTo(398, 276); c.quadraticCurveTo(404, 172, 512, 172); c.quadraticCurveTo(620, 172, 626, 276); c.closePath(); }, k); shape(c, () => { c.beginPath(); c.rect(388, 252, 248, 34); }, mix(k, '#ffffff', 0.2)); }, (c, k) => { shape(c, () => { c.beginPath(); c.ellipse(512, 248, 178, 30, 0, 0, TAU); }, k); shape(c, () => { c.beginPath(); c.moveTo(430, 244); c.quadraticCurveTo(436, 156, 512, 156); c.quadraticCurveTo(588, 156, 594, 244); c.closePath(); }, k); }, (c, k) => { shape(c, () => circle(c, 512, 168, 44), k); shape(c, () => { c.beginPath(); c.moveTo(398, 292); c.quadraticCurveTo(410, 186, 512, 186); c.quadraticCurveTo(614, 186, 626, 292); c.quadraticCurveTo(512, 226, 398, 292); c.closePath(); }, k); }, (c, k) => shape(c, () => { c.beginPath(); c.moveTo(396, 270); c.quadraticCurveTo(410, 176, 512, 176); c.quadraticCurveTo(610, 176, 622, 256); c.lineTo(716, 270); c.lineTo(622, 280); c.closePath(); }, k)];
/** pose: walk · stand · talk · sit · cheer */
export function local(c, S, r, t, i, pose = 'stand', { wet = 0, dark = 0 } = {}) {
  const body = mix(COATS[i % COATS.length], '#17224a', dark), skin = { body, line: '#10162e' }, hat = HAT[(i * 7 + 1) % HAT.length], tone = mix(HATS[(i * 3) % HATS.length], '#17224a', dark), u = t + i * 1.7, s = swing(u, 4.6), open = wet && pose !== 'sit' && i % 2 === 0, mood = pose === 'cheer' || pose === 'talk' ? 'happy' : 'kind', up = Math.sin(u * 3) * 24;
  const calm = [[455, 465], [410, 560], [424, 655]], P = { skin, mood, hat: hat && ((d) => hat(d, tone)), legs: STAND, arms: [calm, [[572, 465], [612, 560], [598, 655]]] };
  if (pose === 'walk') Object.assign(P, { legs: walkLegs(u, 4.6, 70), toes: [1, 1], wide: 1, dy: -Math.abs(Math.cos(u * 4.6)) * 9, arms: [[[455, 465], [424 - s * 20, 560], [404 - s * 40, 650]], [[572, 465], [604 + s * 20, 560], [584 + s * 40, 650]]] }); else if (pose === 'talk') P.arms[1] = [[572, 465], [664, 500], [716, 420 + up]]; else if (pose === 'cheer') { P.arms = [[[455, 465], [372, 400], [350, 290 + up]], [[572, 465], [656, 400], [680, 290 - up]]]; P.dy = -Math.abs(Math.sin(u * 5)) * 14; } else if (pose === 'sit') Object.assign(P, SITTING, { mood: 'kind' });
  if (open) P.arms[1] = [[572, 465], [640, 540], [664, 440]]; sheet((d) => { (pose === 'sit' ? seated : figure)(d, S, u, P); if (open) umbrella(d, S.back ? 360 : 664, 210, 215, tone); }).draw(c, S, r, t);
}
/** the cast member a loose description means: "crowned stickman kneeling to help" */
export function castFor(words) {
  const s = ` ${words} `; if (!/ stick ?(man|men|figures?|warrior|king|person|people) /.test(s)) return ''; const is = (r) => r.test(s);
  if (is(/crowd|people|men |strangers|everyone/)) return 'stickman crowd'; if (is(/shadow|villain|enemy|dark|evil/)) return 'shadow stickman'; if (!is(/hero|warrior|king|crown|knight/)) { if (is(/ sad|lonely|alone|crying|sitting|scared/)) return 'sad stickman'; if (is(/happy|smil|waving|friend/)) return 'happy stickman'; }
  if (is(/child|kid|boy|girl/) && is(/hero|warrior|king|crown|knight/)) return 'stickman hero sheltering child'; return is(/walk/) ? 'stickman hero walking' : is(/charg|run|fight|attack/) ? 'stickman hero charging' : is(/victor|win|celebrat|happy|raised/) ? 'stickman hero victorious' : is(/help|kneel|kind|reach/) ? 'stickman hero helping' : is(/shield|protect|guard|shelter/) ? 'stickman hero shielding' : is(/tired|sad|hurt|defeat|fallen|exhaust/) ? 'stickman hero tired' : 'stickman hero';
}
