// Small tools shared by the scenes.
import { clamp, niceNumber, mix, alpha } from '../core.js';
/** the part of the stage left for the picture once a heading is on screen */
export const area = (S, F, pad = 0) => { const th = F.v.title ? (S.short ? 158 : 122) : 0, y = S.box.y + th + pad, h = S.box.h - th - pad; return { x: S.box.x, y, w: S.box.w, h, cx: S.box.cx, cy: y + h / 2, b: S.box.b, r: S.box.r }; };
export const heading = (c, S, F, t, o) => S.title(c, F.v.title, t, { at: F.i === 0 ? -0.6 : 0.04, ...o });   // the opening frame is never empty
const PRE = /^(\$|€|£|₹|¥|US\$|#|~|\+|-|×)$/;
/** 1200000 with unit "$" → $1.2M; 37 with "%" → 37% */
export function show(value, unit = '', { compact = true, from = 1e5 } = {}) {
  const u = String(unit || '').trim(), v = Number(value); if (!Number.isFinite(v)) return String(value ?? ''); const year = /^(year|ad|bc|bce|ce)$/i.test(u) || (!u && Number.isInteger(v) && v >= 1000 && v <= 2100);
  const s = year ? String(v) : niceNumber(v, { compact: compact && Math.abs(v) >= from }); if (year) return /^(ad|bc|bce|ce)$/i.test(u) ? `${s} ${u.toUpperCase()}` : s;
  if (!u) return s; if (PRE.test(u)) return u + s; if (/^(%|°|°c|°f|x|×|k|m|b)$/i.test(u) && u.length <= 2 && !/^(k|m|b)$/i.test(u)) return s + u; return s + ' ' + u;
}
/** the counting-up version of show(): keeps the same number of decimals as the final value */
export const count = (value, u, unit, o) => { const v = Number(value) || 0; if (u >= 1) return show(value, unit, o); const dec = (String(value).split('.')[1] || '').length, big = Math.abs(v) >= 1e5; return show(big ? Number((v * u).toPrecision(3)) : Number((v * u).toFixed(dec)), unit, o); };
export const vals = (F) => F.items.map((i) => Number(i.value) || 0);
export const muted = (S) => S.quiet;
export const needAll = async (S, items, size, max = 8) => Promise.all(items.slice(0, max).map((i) => (i.icon ? S.need(i.icon, size) : null)));
/** a quiet panel behind charts when the scene plays in a real place */
export const plate = (c, S, F, a, u = 1) => { if (F.plate) { c.save(); c.globalAlpha *= u; S.card(c, a.x, a.y - 14, a.w, a.h + 10, {}); c.restore(); } };
export const inkOnPlate = (S, F) => (F.plate ? S.cardInk : S.L.ink);
export const nth = (i, n, a, b) => (n <= 1 ? (a + b) / 2 : a + ((b - a) * i) / (n - 1));
export const pops = (F, k = 'pop') => F.items.map((i) => ({ t: i.t, k }));
export { clamp, mix, alpha };
