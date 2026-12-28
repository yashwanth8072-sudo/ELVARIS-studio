// A small 3D space drawn with ordinary canvas shapes: a camera that can stand anywhere, flat faces, boxes and upright cards.
// Nothing here needs a graphics card, so the preview and the finished video are the same everywhere.
import { clamp, lerp } from '../core.js';

export const NEAR = 0.2;
const css = (r, g, b, a) => (a === undefined || a >= 1 ? `rgb(${r | 0},${g | 0},${b | 0})` : `rgba(${r | 0},${g | 0},${b | 0},${a.toFixed(3)})`);
export const blend = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const scale = (a, k) => [Math.min(255, a[0] * k), Math.min(255, a[1] * k), Math.min(255, a[2] * k)];

/** eye and target in metres; f = focal length in design units; (cx, cy) = where the target appears on the frame */
export function makeCamera({ eye, target, f, cx, cy }) {
  const d = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]], l = Math.hypot(...d) || 1, F = d.map((v) => v / l), h = Math.hypot(F[0], F[2]) || 1e-6;
  const R = [-F[2] / h, 0, F[0] / h], U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]];
  const view = (p) => { const x = p[0] - eye[0], y = p[1] - eye[1], z = p[2] - eye[2]; return [x * R[0] + y * R[1] + z * R[2], x * U[0] + y * U[1] + z * U[2], x * F[0] + y * F[1] + z * F[2]]; };
  const flat = (v) => [cx + (f * v[0]) / v[2], cy - (f * v[1]) / v[2]];
  return {
    eye, f, view, flat, right: R, horizon: cy + (f * F[1]) / h, yaw: Math.atan2(F[0], -F[2]),
    /** → [x, y, depth, design units per metre], or null when the point is behind the camera */
    point(p) { const v = view(p); if (v[2] < NEAR) return null; const s = flat(v); return [s[0], s[1], v[2], f / v[2]]; },
    /** the frame height at which level ground (height y) lies s metres ahead */
    ahead(s, y = 0) { const v = view([eye[0] + (F[0] / h) * s, y, eye[2] + (F[2] / h) * s]); return v[2] < NEAR ? null : flat(v)[1]; },
    distance: (x, z) => Math.hypot(x - eye[0], z - eye[2]),
  };
}

/** everything the parts of a place need while one frame is drawn */
export function makeBrush({ c, cam, S, t, light, fog, density, warm, line }) {
  const tone = (col) => (warm > 0 ? blend(col, [Math.min(255, col[0] * 1.45 + 58), Math.min(204, col[1] * 0.92 + 18), col[2] * 0.64 + 8], warm) : col);
  const haze = tone(fog), misty = (col, d) => blend(tone(col), haze, 1 - Math.exp(-Math.max(0, d - 4) * density));
  const B = {
    c, cam, S, t, warm, light, haze, tone, misty, line,
    color: (col, d, a) => { const v = misty(col, d); return css(v[0], v[1], v[2], a); },
    /** adds a face to the current path, cut off where it passes behind the camera; false when nothing is left of it */
    trace(points) {
      const V = points.map(cam.view), out = []; for (let i = 0; i < V.length; i++) { const a = V[i], b = V[(i + 1) % V.length]; if (a[2] >= NEAR) out.push(a); if (a[2] >= NEAR !== b[2] >= NEAR) { const k = (NEAR - a[2]) / (b[2] - a[2]); out.push([lerp(a[0], b[0], k), lerp(a[1], b[1], k), NEAR]); } }
      if (out.length < 3) return false; out.forEach((v, i) => { const p = cam.flat(v); c[i ? 'lineTo' : 'moveTo'](p[0], p[1]); }); c.closePath(); return true;
    },
    face(points, col, d, { ink = 0, a } = {}) { c.beginPath(); if (!B.trace(points)) return false; c.fillStyle = typeof col === 'string' ? col : B.color(col, d, a); c.fill(); if (ink) B.ink(d, ink); return true; },
    /** the outline every solid thing shares, thinner with distance */
    ink(d, k = 1) { c.lineWidth = clamp((26 / Math.max(1, d)) * k, 0.8, 9); c.lineJoin = 'round'; c.strokeStyle = B.color(line, d * 0.8); c.stroke(); },
    /** level ground: one gradient follows the haze exactly, because depth depends only on the height in the frame */
    level(col, y = 0) { const top = Math.min(S.H, cam.horizon), g = c.createLinearGradient(0, top, 0, S.H + 80), span = S.H + 80 - top; if (span <= 1) return B.color(col, 200); for (const s of [160, 60, 34, 20, 12, 7, 4, 2]) { const v = cam.ahead(s, y); if (v === null) continue; const u = (v - top) / span; if (u >= 0 && u <= 1) g.addColorStop(u, B.color(col, s)); } g.addColorStop(1, B.color(col, 1)); return g; },
    /** a flat round spot on the ground, for light and shadow */
    spot(x, z, r, col, a, y = 0.01) { const p = cam.point([x, y, z]); if (!p || a <= 0) return; const e = cam.ahead(Math.max(0.3, p[2] - r * 0.8), y), k = e === null ? 0.3 : clamp(Math.abs(e - p[1]) / (r * 0.8 * p[3]), 0.03, 0.9); c.save(); c.translate(p[0], p[1]); c.scale(1, k); S.glow(c, 0, 0, r * p[3], col, a); c.restore(); },
    glow(x, y, z, r, col, a) { const p = cam.point([x, y, z]); if (p) S.glow(c, p[0], p[1], r * p[3], col, a * Math.exp(-p[2] * density * 0.5)); },
    /** draws an upright card in metres: x to the right, y upwards, its foot at (0, 0) */
    card(x, y, z, draw) { const p = cam.point([x, y, z]); if (!p || p[2] < 0.7) return; const k = p[3]; if (p[0] < -14 * k || p[0] > S.W + 14 * k) return; c.save(); c.translate(p[0], p[1]); c.scale(k, -k); draw(c, p[2], (col, a) => B.color(col, p[2], a)); c.restore(); },
  };
  return B;
}

const SIDES = [[0, 1], [1, 0], [0, -1], [-1, 0]], LIT = [0.92, 0.66, 0.8, 1.08];
/** a box standing on the ground at (x, z). deco(face) may paint on a side: face.at(u, v) is a point u metres along and v metres up */
export function box(x, z, w, d, h, col, { y = 0, deco, ink = 1, top } = {}) {
  const X = [x - w / 2, x + w / 2], Z = [z - d / 2, z + d / 2], corner = [[X[0], Z[1]], [X[1], Z[1]], [X[1], Z[0]], [X[0], Z[0]]];
  return { x, z, near: (cam) => Math.hypot(clamp(cam.eye[0], X[0], X[1]) - cam.eye[0], clamp(cam.eye[2], Z[0], Z[1]) - cam.eye[2]), draw(B) {
    const [ex, ey, ez] = B.cam.eye; if (B.cam.view([x, y, z])[2] < -Math.hypot(w, d)) return;
    const lid = (v) => corner.map(([a, b]) => [a, v, b]); if (ey > y + h) B.face(lid(y + h), scale(top || col, 1.22), B.cam.distance(x, z), { ink }); else if (ey < y) B.face(lid(y), scale(col, 0.5), B.cam.distance(x, z), { ink });
    for (let i = 0; i < 4; i++) { const [nx, nz] = SIDES[i], [ax, az] = corner[i], [bx, bz] = corner[(i + 1) % 4], mx = (ax + bx) / 2, mz = (az + bz) / 2; if ((ex - mx) * nx + (ez - mz) * nz <= 0) continue;
      const dist = B.cam.distance(clamp(ex, X[0], X[1]) * Math.abs(nz) + mx * Math.abs(nx), clamp(ez, Z[0], Z[1]) * Math.abs(nx) + mz * Math.abs(nz)), D = Math.max(1, (dist + B.cam.distance(mx, mz)) / 2), L = Math.hypot(bx - ax, bz - az), at = (u, v) => [lerp(ax, bx, u / L) + nx * 0.01, y + v, lerp(az, bz, u / L) + nz * 0.01];
      if (B.face([[ax, y, az], [bx, y, bz], [bx, y + h, bz], [ax, y + h, az]], scale(col, LIT[i]), D, { ink }) && deco) deco({ B, i, w: L, h, d: D, at, shade: LIT[i], quad: (u, v, a, b) => [at(u, v), at(u + a, v), at(u + a, v + b), at(u, v + b)] });
    }
  } };
}
/** rows of windows; some are lit, always the same ones */
export function windows({ gap = 1.7, floor = 2.9, w = 0.85, h = 1.35, from = 1, lit = 0.25, dark = [10, 17, 38], glow = [255, 206, 118], seed = 1, sill = 0 } = {}) {
  const on = (i, j, s) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7 + seed * 19.3) * 43758.5453; return v - Math.floor(v); };
  return (F) => { const { B } = F, { c } = B; if (F.d > 95) return; const n = Math.floor((F.w - 0.5) / gap), m = Math.floor((F.h - 0.4) / floor), x0 = (F.w - n * gap) / 2 + (gap - w) / 2; for (const pass of [0, 1]) { c.beginPath(); let any = false; for (let j = from; j < m; j++) for (let i = 0; i < n; i++) if ((on(i, j, F.i) < lit + B.warm * 0.3) === !!pass) any = B.trace(F.quad(x0 + i * gap, j * floor + 0.75, w, h)) || any; if (!any) continue; c.fillStyle = pass ? B.color(glow, F.d * 0.45) : B.color(dark, F.d); c.fill(); if (F.d < 30) B.ink(F.d, 0.5); }
    if (sill && F.d < 26) { c.beginPath(); for (let j = from; j < m; j++) for (let i = 0; i < n; i++) B.trace(F.quad(x0 + i * gap - 0.1, j * floor + 0.62, w + 0.2, 0.12)); c.fillStyle = B.color([120, 140, 190], F.d); c.fill(); } };
}
