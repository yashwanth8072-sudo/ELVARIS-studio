// The page layout: a Short that is read, not heard. A wide clip moves at the top of a black screen, and the whole story stands
// below it as still text from the first frame to the last. The clip is an ordinary film in the wide format, drawn into a window.
import { clamp, circle } from './core.js';
import { fontOf, width } from './text.js';
import { SIZES } from './stage.js';

/** measured on a 1080 × 1920 frame; the text stays above YouTube's own buttons and title */
export const PAGE = { clip: { x: 0, y: 140, w: 1080, h: 608 }, x: 90, r: 960, base: 835, bottom: 1600, size: 40, line: 54, gap: 28, logo: 90, inset: 24, white: '#ffffff', yellow: '#ffe14d' };
const bare = (w) => w.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\p{M}%$€£₹]/gu, ''), split = (s) => String(s || '').split(/\s+/).filter(Boolean);

/** the words of a paragraph, each marked when it belongs to a highlight; the first paragraph is the hook and is all highlight */
function marked(say, emphasis, hook) {
  const ws = split(say), hot = ws.map(() => hook); if (!hook) for (const e of emphasis || []) { const p = split(e).map(bare).filter(Boolean); if (!p.length) continue; for (let i = 0; i + p.length <= ws.length; i++) if (p.every((q, j) => bare(ws[i + j]) === q)) { for (let j = 0; j < p.length; j++) hot[i + j] = true; break; } }
  // the comma or full stop after a highlight stays white, except inside one
  return ws.map((w, i) => { const m = hot[i] && !hook && !hot[i + 1] ? w.match(/^(.*?[\p{L}\p{N}\p{M}%$€£₹])([^\p{L}\p{N}\p{M}%$€£₹]+)$/u) : null; return m ? { parts: [[m[1], true], [m[2], false]], hot: true } : { parts: [[w, hot[i]]], hot: hot[i] }; });
}

/** where every piece of text goes → { size, lines: [{ y, runs: [{ text, x, hot }] }], bottom }; long stories get smaller letters */
export function pageText(c, scenes, { fonts = ['EL Inter', 'EL Inter Bold'], scale = 1 } = {}) {
  const paras = scenes.filter((s) => s.say).map((s, i) => marked(s.say, s.emphasis, i === 0)), w = PAGE.r - PAGE.x, wide = (t, hot, z) => width(c, t, fonts[hot ? 1 : 0], z); let out;
  for (let size = Math.round(PAGE.size * scale); ; size--) {
    const k = size / PAGE.size, sp = wide(' ', false, size), lines = []; let y = PAGE.base + (size - PAGE.size) * 0.75; paras.forEach((ws, p) => {
      if (p) y += (PAGE.line + PAGE.gap) * k; let line = { y, runs: [] }, x = 0; lines.push(line); for (const word of ws) { const W = word.parts.reduce((a, [t, h]) => a + wide(t, h, size), 0); if (x && x + sp + W > w) { y += PAGE.line * k; line = { y, runs: [] }; lines.push(line); x = 0; } else if (x) x += sp; for (const [text, hot] of word.parts) { line.runs.push({ text, x: PAGE.x + x, hot }); x += wide(text, hot, size); } } });
    out = { size, lines, bottom: y + size * 0.25 }; if (out.bottom <= PAGE.bottom || size <= 22) return out;
  }
}

/** the same promises as an ordinary film: ready(t), then frame(context, t) */
export async function makePage(args, makeClip) {
  const { env, story, settings, k = 1, logo } = args, [W, H] = SIZES.short, cap = settings.captions || {}, mark = settings.watermark || {}, round = logo && mark.kind !== 'none', box = PAGE.clip;
  // a logo sits on the clip as a small round badge; a channel without one keeps its name there
  const clip = await makeClip({ ...args, story: { ...story, format: 'long' }, logo: round ? null : logo, k: (k * box.w) / SIZES.long[0], settings: { ...settings, captions: { style: 'none' }, progress: 'none', watermark: round ? { kind: 'none' } : { ...mark, pos: 'br', size: (Number(mark.size) || 1) * 1.4 } } });
  const make = (w, h) => env.createCanvas(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))), window = env.createCanvas(clip.W, clip.H), wc = window.getContext('2d'), page = make(W, H), c = page.getContext('2d'), fonts = story.lang === 'hi' ? ['EL Poppins Semi', 'EL Poppins'] : cap.font && cap.font !== 'auto' ? [cap.font, cap.font] : undefined, text = pageText(c, story.scenes, { fonts, scale: clamp(Number(cap.size) || 1, 0.5, 1.8) });
  c.scale(k, k); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; for (const l of text.lines) for (const r of l.runs) { c.font = fontOf((fonts || ['EL Inter', 'EL Inter Bold'])[r.hot ? 1 : 0], text.size); c.fillStyle = r.hot ? cap.hot || PAGE.yellow : cap.color || PAGE.white; c.fillText(r.text, r.x, l.y); }
  const badge = (g) => { const d = PAGE.logo, x = box.x + box.w - PAGE.inset - d / 2, y = box.y + box.h - PAGE.inset - d / 2, s = Math.max(d / logo.width, d / logo.height); g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = clamp(mark.opacity === undefined ? 1 : Number(mark.opacity), 0.05, 1); circle(g, x, y, d / 2); g.clip(); g.drawImage(logo, x - (logo.width * s) / 2, y - (logo.height * s) / 2, logo.width * s, logo.height * s); g.restore(); };
  return {
    S: clip.S, W: Math.round(W * k), H: Math.round(H * k), duration: clip.duration, scenes: clip.scenes, cues: clip.cues, captions: clip.captions, text, ready: (t) => clip.ready(t),
    frame(g, t, { captionsOn = true, markOn = true } = {}) {
      clip.frame(wc, t, { captionsOn: false, markOn }); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000000'; g.fillRect(0, 0, Math.round(W * k), Math.round(H * k));
      g.drawImage(window, Math.round(box.x * k), Math.round(box.y * k)); if (captionsOn) g.drawImage(page, 0, 0); if (markOn && round) badge(g); g.setTransform(1, 0, 0, 1, 0, 0);
    },
  };
}
