// Thumbnails: one big object, two to five words, the colours of the video's look.
import { clamp, mix, alpha, hash, rng, rr, circle, inkOn } from './core.js';
import { makeStage } from './stage.js';
import { makeBackdrop, placeName, placeTones } from './backdrops.js';
import { makeWorld, worldOf } from './world/index.js';
import { makeOverlays } from './effects.js';
import { makeWatermark } from './watermark.js';

export const THUMB_LAYOUTS = ['side', 'under', 'spot', 'band'];
/** design: { words, hot (the word to colour), icon, icon2, place, layout } → draws a finished thumbnail into a canvas it returns */
export async function makeThumb({ env, lib, look, format = 'long', design, channel = '', k, seed = 1, lang = 'en', logo = null, mark = null }) {
  const S = makeStage({ env, lib, look, format, k: k ?? (format === 'long' ? 1280 / 1920 : 1), seed, lang }), { L, W, H, short } = S, cv = env.createCanvas(Math.round(W * S.k), Math.round(H * S.k)), c = cv.getContext('2d'); c.scale(S.k, S.k);
  const q = rng(hash(`${seed}thumb`)), layout = short ? 'under' : THUMB_LAYOUTS.includes(design.layout) && design.layout !== 'under' ? design.layout : ['side', 'spot', 'side', 'band'][Math.floor(q() * 4)], flip = q() < 0.35 && layout === 'side';
  const place = placeName(design.place) || '', world = L.world ? worldOf(place) : '';
  if (world) makeWorld(S, world, placeTones(L, world)).draw(c, 2.4, { eye: [1.6, 0.7, 6], target: [-0.8, 2, -4], f: short ? 1350 : 1250, cx: W / 2, cy: short ? 1000 : 600 }); else makeBackdrop(S, place, 'thumb').draw(c, 2.4, { x: 0, y: 0 });
  const words = String(design.words || '').trim(), hot = String(design.hot || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), main = await S.need(design.icon, short ? 860 : 900), side = design.icon2 ? await S.need(design.icon2, 420) : null;
  // the picture
  const P = short ? { x: W / 2, y: 1130, z: 860 } : layout === 'spot' ? { x: W * 0.725, y: H * 0.5, z: 760 } : layout === 'band' ? { x: W * 0.725, y: H * 0.45, z: 780 } : { x: flip ? W * 0.27 : W * 0.735, y: H * 0.53, z: 840 };
  const T = short ? { x: W / 2, y: 470, w: 960, h: 480, align: 'center' } : layout === 'band' ? { x: W * 0.275, y: H * 0.46, w: W * 0.47, h: H * 0.74, align: 'center' } : { x: flip ? W * 0.735 : W * 0.275, y: H * 0.47, w: W * 0.47, h: H * 0.8, align: 'center' };
  if (!L.lineArt) { const g = c.createLinearGradient(flip ? W : 0, 0, flip ? 0 : W, 0), base = S.dark ? '#000000' : L.bg[0]; if (!short) { g.addColorStop(0, alpha(base, S.dark ? 0.62 : 0.75)); g.addColorStop(0.62, alpha(base, 0)); c.fillStyle = g; c.fillRect(0, 0, W, H); } }
  if (!L.lineArt || S.dark) S.glow(c, P.x, P.y, P.z * 0.86, S.dark ? L.accent : '#ffffff', S.dark ? 0.62 : 0.85); if (layout === 'spot' && !short) { c.lineWidth = 16; c.strokeStyle = L.accent; circle(c, P.x, P.y, P.z * 0.56); c.stroke(); }
  if (L.id === 'pop' || L.id === 'retro') { c.save(); c.translate(P.x, P.y); c.fillStyle = alpha('#ffffff', 0.35); for (let i = 0; i < 18; i++) { c.rotate((Math.PI * 2) / 18); c.beginPath(); c.moveTo(P.z * 0.46, -14); c.lineTo(P.z * 0.72, -34); c.lineTo(P.z * 0.72, 34); c.lineTo(P.z * 0.46, 14); c.fill(); } c.restore(); }
  if (main) S.obj(c, main, P.x, P.y, P.z, { rot: (q() - 0.5) * 0.16 }, 1.3); if (side) S.obj(c, side, P.x + (short ? 330 : flip ? 290 : -270), P.y + (short ? -330 : 320), short ? 330 : 310, { rot: (q() - 0.5) * 0.3 }, 1.3);
  // the words
  if (words) {
    const f = S.fit(S.up(words), { w: T.w, h: T.h, size: short ? 230 : 270, min: 60, lines: short ? 3 : 4, lh: 1.0 }), n = f.lines.length, top = T.y - f.height / 2, tilt = ['pop', 'retro'].includes(L.id) ? -0.03 : 0; c.save(); c.translate(T.x, T.y); c.rotate(tilt); c.translate(-T.x, -T.y); c.lineJoin = 'round';
    f.lines.forEach((l, i) => {
      const parts = l.text.split(' '), sp = S.w(' ', f.family, f.size), ws = parts.map((p) => S.w(p, f.family, f.size)), total = ws.reduce((a, b) => a + b, 0) + sp * (parts.length - 1); let x = T.x - total / 2; const y = top + i * f.lh + f.size * 0.79 + (f.lh - f.size) / 2; c.font = `${f.size.toFixed(1)}px "${f.family}", "EL Poppins", sans-serif`; c.textAlign = 'left';
      parts.forEach((p, j) => { const key = p.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), on = hot ? key === hot || (hot.length > 4 && key.includes(hot)) : i === n - 1 && j === parts.length - 1, h = S.halo(f.size), box = on && ['daylight', 'noir', 'blueprint'].includes(L.id); if (box) { c.fillStyle = L.accent; rr(c, x - f.size * 0.1, y - f.size * 0.8, ws[j] + f.size * 0.2, f.size * 0.98, L.id === 'daylight' ? 18 : 0); c.fill(); } else { c.lineWidth = f.size * (L.id === 'pop' ? 0.24 : 0.17); c.strokeStyle = L.lineArt ? L.bg[1] : S.dark ? alpha(mix(L.bg[0], '#000000', 0.4), 0.95) : L.id === 'pop' ? '#ffffff' : L.bg[0]; c.strokeText(p, x, y); } c.fillStyle = box ? inkOn(L.accent) : on ? (L.id === 'aurora' || S.dark ? L.accent : L.danger || L.accent) : L.ink; c.fillText(p, x, y); void h; x += ws[j] + sp; });
    }); c.restore();
  }
  makeOverlays(S, (L.overlays || []).filter((o) => ['grain', 'vignette', 'halftone', 'paper'].includes(o)), 0.8).draw(c, 1);
  if (mark && mark.kind !== 'none') makeWatermark(S, { ...mark, pos: short ? 'tc' : 'bl', opacity: 1, size: Math.max(1, mark.size || 1) }, logo).draw(c, 1); void clamp; return cv;
}
