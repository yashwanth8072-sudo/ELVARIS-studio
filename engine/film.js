// The film: a storyboard plus the time of every spoken word becomes a timeline that can draw any frame on its own.
// The same code runs in the browser (live preview) and in Node (final render), so what you approve is what you get.
import { clamp, lerp, seg, E, hash, rng, wob } from './core.js';
import { makeStage, SIZES } from './stage.js';
import { makeBackdrop, placeName, placeTones } from './backdrops.js';
import { makeWorld, worldOf } from './world/index.js';
import { PLAYED, isPlayed } from './world/scenes.js';
import { drift } from './world/shots.js';
import { silent } from './silent.js';
import { SCENES } from './scenes/index.js';
import { makeCaptions } from './captions.js';
import { makeWatermark } from './watermark.js';
import { makeOverlays, grade, transition, T_LEN, TRANSITIONS, progressBar, cameraAt } from './effects.js';
import { LOOKS } from './looks.js';
import { WORDS } from './i18n.js';
import { EVENTS, motionOf } from './actors.js';

const norm = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}\p{M}]/gu, '');
const LATE = new Set(['stat', 'people', 'verdict']);          // their number or stamp should wait for the voice
const STANDING = /^3d (man|woman|x ?ray body|skeleton)/;     // 3D people are already there when a shot begins
const FULL = new Set(['versus', 'map']);                      // these paint the whole frame themselves
/** full-width layouts may only be enlarged a little, or their edges leave the frame */
const ZOOM = { map: 1.03, swarm: 1.04, versus: 1.03, chapter: 1.04, cta: 1.03, bars: 1.035, line: 1.035, list: 1.035, timeline: 1.035, board: 1.03, share: 1.04, people: 1.04, term: 1.035, verdict: 1.035, headline: 1.05, chat: 1.035, quote: 1.05, words: 1.04, scale: 1.02, depth: 1.03, stat: 1.05, setting: 1.05, orbit: 1.05, equation: 1.05, flow: 1.05, callouts: 1.05, rank: 1.05, footage: 1.04 };
const T_CUE = { flash: 'flash', zoom: 'whoosh', whip: 'whip', slide: 'whoosh', spin: 'whip', glitch: 'glitch', wipe: 'whoosh', iris: 'whoosh', page: 'paper', shutter: 'shutter', pixel: 'glitch', fade: '', cut: '' };
export const DEFAULTS = { captions: { style: 'auto' }, watermark: { kind: 'none' }, overlays: 'auto', grade: 'auto', transition: 'auto', camera: 'slow', intensity: 1, progress: 'none', shake: true, punch: true, text: true };

/** when each item of a scene should appear: on its spoken word when it has one, otherwise spread through the scene */
function itemTimes(items, words, d, type) {
  const W = words.map((w) => norm(w.w)); let from = 0;
  const find = (phrase) => { const p = String(phrase || '').split(/\s+/).map(norm).filter(Boolean); if (!p.length) return -1; for (const start of [from, 0]) for (let i = start; i < W.length; i++) if (p.every((q, j) => W[i + j] === q || (j === p.length - 1 && q.length > 3 && W[i + j]?.startsWith(q)))) return i; const big = p.filter((q) => q.length > 3).sort((a, b) => b.length - a.length)[0]; if (big) for (let i = from; i < W.length; i++) if (W[i] === big || (W[i].length > 4 && (big.startsWith(W[i].slice(0, -1)) || W[i].startsWith(big.slice(0, -1))))) return i; return -1; };
  const n = items.length, raw = items.map((I) => { let i = find(I.at); if (i < 0) i = find(I.label); if (i < 0 && Number(I.value)) i = find(String(I.value)); if (i >= 0) { from = i + 1; return Math.max(0, words[i].s - 0.1); } return null; });
  const first = LATE.has(type) ? 1.1 : 0.4; if (raw[0] === null) raw[0] = LATE.has(type) ? Math.min(0.5, d * 0.2) : 0.12; raw[0] = Math.min(raw[0], Math.max(first, LATE.has(type) ? d * 0.45 : 0)); if (type === 'stat') raw[0] = Math.max(0.1, raw[0] - 0.35);
  for (let i = 1; i < n; i++) if (raw[i] === null) { let j = i; while (j < n && raw[j] === null) j++; const a = raw[i - 1], b = j < n ? raw[j] : Math.max(a + 0.2, d * 0.78), step = (b - a) / (j < n ? j - i + 1 : Math.max(1, j - i)); for (let q = i; q < j; q++) raw[q] = a + step * (q - i + 1); i = j - 1; }
  const last = Math.max(0.1, d - 0.45); for (let i = 1; i < n; i++) raw[i] = Math.max(raw[i], raw[i - 1] + 0.14); if (raw[n - 1] > last) { const k = last / raw[n - 1]; for (let i = 0; i < n; i++) raw[i] *= k; } return raw;
}

/** start and end of every scene from the spoken words */
export function sceneTimes(scenes, words, duration) {
  const first = scenes.map(() => null), end = scenes.map(() => null); for (const w of words) { if (first[w.part] === null || first[w.part] === undefined) first[w.part] = w.s; end[w.part] = w.e; }
  const start = scenes.map((_, i) => (i === 0 ? 0 : first[i] === null ? null : Math.max(0, first[i] - 0.12))); let lastEnd = 0; for (let i = 0; i < scenes.length; i++) { if (start[i] === null) start[i] = lastEnd + 0.22; if (i && start[i] < start[i - 1] + 0.05) start[i] = start[i - 1] + 0.05; lastEnd = end[i] ?? start[i]; }
  return start.map((s, i) => ({ s, e: i + 1 < start.length ? start[i + 1] : duration }));
}

/** all sound cues and cuts, without drawing anything (used by the sound mixer) */
export function compile(story, timing, settings = {}) {
  const o = { ...DEFAULTS, ...settings }, look = LOOKS[story.look] ? story.look : 'aurora', L = LOOKS[look], short = story.format !== 'long', seed = story.seed || 1, words = timing.words, duration = timing.duration, told = o.text === false ? silent(story.scenes, (place) => !!L.world && !!worldOf(place, '')) : story.scenes, span = sceneTimes(told, words, duration), lang = WORDS[story.lang] ? story.lang : 'en';
  const pool = o.transition === 'mix' ? Object.keys(TRANSITIONS).filter((k) => !['auto', 'mix', 'cut'].includes(k)) : o.transition === 'auto' ? L.transitions : [TRANSITIONS[o.transition] ? o.transition : 'cut']; let prev = '', steps = 0, stood = '';
  const scenes = told.map((sc, i) => {
    const { s, e } = span[i], d = Math.max(0.3, e - s), v = sc.visual || {}, type = SCENES[v.type] ? v.type : 'hero', rel = words.filter((w) => w.part === i).map((w) => ({ w: w.w, s: Math.max(0, w.s - s), e: w.e - s })), items = (v.items || []).filter(Boolean).slice(0, 12), q = rng(hash(`${seed}|tr|${i}`));
    const T = items.length ? itemTimes(items, rel, d, type) : [], F = { v, d, key: `${i}`, i, type, say: sc.say || '', words: rel, items: items.map((I, j) => { if (L.solid && j && !LATE.has(type) && STANDING.test(I.icon || '')) T[j] = -0.3; const motion = motionOf(I.motion), ev = EVENTS.has(motion); return { ...I, motion: motion || undefined, t: (i === 0 || L.solid) && j === 0 && !LATE.has(type) ? -0.35 : ev ? (j ? Math.min(T[j], 0.5 + j * 0.15) : 0.05) : T[j], act: ev ? clamp(I.at ? T[j] + 0.12 : d * 0.6, 0.9, Math.max(0.9, d - 0.55)) : undefined }; }), place: FULL.has(type) ? '' : placeName(v.place) || '', look, plate: 0, channel: story.channel || '', t: WORDS[lang], emphasis: sc.emphasis || [] };
    // a look with a 3D world plays every scene in it; a scene without a place stays where the last one was
    if (L.world && type !== 'map') { const here = placeName(v.place); F.world = worldOf(here, stood); stood = here || stood; }
    F.plate = !!F.place || !!L.busy; F.stamp = type === 'verdict' ? clamp(items[0]?.at ? T[0] : d * 0.5, 0.5, Math.max(0.55, d - 0.6)) : 0;
    let tr = 'cut'; if (i) { const c = pool.filter((k) => k !== prev || pool.length === 1); tr = c[Math.floor(q() * c.length)] || 'cut'; if (d < 1 || span[i - 1].e - span[i - 1].s < 0.9) tr = 'cut'; if (type === 'chapter' && o.transition === 'auto') tr = look === 'parchment' ? 'page' : look === 'noir' ? 'flash' : 'zoom'; prev = tr; }
    // long scenes get a change of framing at a phrase break, so the picture never sits still for long
    const punches = []; if (o.punch !== false && !['words', 'chapter', 'cta', 'versus', 'scale', 'depth', 'line'].includes(type)) { let last = 0; rel.forEach((w, j) => { const p = rel[j - 1]; if (p && w.s - last > (short ? 3 : 4) && d - w.s > 1.4 && (/[,.;:!?—–]["”’)]*$/.test(p.w) || w.s - p.e > 0.16)) { punches.push(w.s - 0.05); last = w.s; } }); }
    // big words on screen replace the captions, but only for the words they actually show
    const own = !!SCENES[type].ownText || (type === 'quote' && !!v.text && overlap(v.text, sc.say) > 0.7), shown = own ? new Set(String(v.text || sc.say || '').split(/\s+/).map(norm)) : null;
    // the 3D look films people like a camera would: every other shot of one person steps closer
    const one = L.solid && type === 'hero' && F.place && !v.title && items.length === 1 && !items[0].label && STANDING.test(items[0].icon || '') && !/face|sleeping|falling|happy/.test(items[0].icon), near = one && steps++ % 2 === 0 ? 1.62 : 1;
    return { i, s, e, d, F, type, tr, near, shown, len: Math.min(T_LEN[tr] || 0, d * 0.45, i ? (span[i - 1].e - span[i - 1].s) * 0.45 : 9), punches, own };
  });
  const cues = []; for (const q of scenes) { if (q.i && T_CUE[q.tr]) cues.push({ t: Math.max(0, q.s - q.len * 0.4), k: T_CUE[q.tr], scene: q.i, cut: 1 }); for (const u of SCENES[q.type].cues?.(q.F) || []) if (u && u.k && u.t < q.d) cues.push({ t: q.s + Math.max(0, u.t), k: u.k, scene: q.i }); }
  cues.sort((a, b) => a.t - b.t); return { o, look, L, short, seed, lang, words, duration, scenes, cues };
}
const overlap = (a, b) => { const A = String(a).split(/\s+/).map(norm).filter(Boolean), B = new Set(String(b || '').split(/\s+/).map(norm)); return A.length ? A.filter((w) => B.has(w)).length / A.length : 0; };

export async function makeFilm({ env, lib, story, timing, settings = {}, k = 1, logo = null, media = null }) {
  const Q = compile(story, timing, settings), { o, L, short, seed, duration } = Q, S = makeStage({ env, lib, look: Q.look, format: short ? 'short' : 'long', k, seed, lang: Q.lang }); S.duration = duration; S.wordless = o.text === false;
  const cap = { ...o.captions }; if (S.wordless) cap.style = 'none'; if (!cap.style || cap.style === 'auto') cap.style = L.captions; const captions = makeCaptions(S, Q.words, cap, Q.scenes.map((q) => q.F.emphasis)), mark = makeWatermark(S, o.watermark, logo), P = clamp(Number(o.intensity ?? 1), 0, 2), overlays = makeOverlays(S, o.overlays === 'auto' ? L.overlays : o.overlays || [], P), gradeId = o.grade === 'auto' ? L.grade : o.grade;
  for (const q of Q.scenes) q.F.logo = logo; const ready = new Map(), backs = new Map(); let A = null, B = null;
  const worlds = new Map(), worldFor = (name) => { if (!worlds.has(name)) worlds.set(name, makeWorld(S, name, placeTones(L, name))); return worlds.get(name); };
  const backdropOf = (q) => { if (FULL.has(q.type)) return null; const key = q.F.place ? `p-${q.F.place}` : `a-${hash(`${seed}|${q.i}`) % (Q.look === 'pop' ? 5 : 2)}`; let b = backs.get(key); if (b) { backs.delete(key); backs.set(key, b); return b; } b = makeBackdrop(S, q.F.place, key); backs.set(key, b); if (backs.size > 4) { const old = backs.keys().next().value; backs.delete(old); S.forget(`bd|${old}|`); } return b; };
  const prepare = async (q) => { if (!ready.has(q.i)) { q.F.clip = media ? await media(q).catch(() => null) : null; const world = q.F.world && !q.F.clip ? worldFor(q.F.world) : null, played = world && isPlayed(q.type) ? PLAYED[q.type] : null; ready.set(q.i, { world, played, D: await (played || SCENES[q.type]).prepare(S, q.F, { world, punches: q.punches }), back: q.F.clip || world ? null : backdropOf(q) }); } if (q.F.clip?.load) await q.F.clip.load(prepare.t - q.s); };
  const at = (t) => { let i = Q.scenes.findIndex((q) => t < q.e); return i < 0 ? Q.scenes.length - 1 : i; };
  const during = (t) => { const i = at(t), q = Q.scenes[i], n = Q.scenes[i + 1]; if (n && n.len && t >= n.s - n.len * 0.4) return { a: q, b: n, u: (t - (n.s - n.len * 0.4)) / n.len }; if (i && q.len && t < q.s + q.len * 0.6) return { a: Q.scenes[i - 1], b: q, u: (t - (q.s - q.len * 0.4)) / q.len }; return { a: q }; };
  const shakes = o.shake === false ? [] : Q.cues.filter((c) => ['impact', 'stamp', 'thud'].includes(c.k)).map((c) => c.t);

  function scene(c, q, time) {
    const t = clamp(time - q.s, 0, q.d + 1), r = ready.get(q.i); if (!r) return; const cam = cameraAt(o.camera, t, q.d, hash(`${seed}c${q.i}`), P); let z = cam.z, fx = 0; let side = 0; q.punches.forEach((p, j) => { if (t >= p) side = j + 1; }); if (side % 2) { z *= 1.11; fx = (hash(`${q.i}${side}`) % 3 - 1) * 26; } const lim = ZOOM[q.type] ?? (short ? 1.1 : 1.12); if (z > lim) { z = lim - 0.012 + (z - lim) * 0.1; } if (lim < 1.08) fx = 0; let sx = 0, sy = 0; for (const h of shakes) if (time > h && time < h + 0.35) { const a = 13 * P * (1 - (time - h) / 0.35) ** 2; sx += Math.sin(time * 91) * a; sy += Math.cos(time * 77) * a; }
    if (r.world) {
      const move = { mode: o.camera, power: P, seed: hash(`${seed}c${q.i}`) % 97 }; c.save(); c.translate(sx, sy);
      if (r.played) { const v = r.played.view(S, q.F, r.D, t, r.world, move), cast = r.played.actors(S, q.F, r.D, t, r.world), cam3 = r.world.draw(c, time, v, cast, { focus: v.focus }); r.played.over(c, S, q.F, r.D, t, cam3, cast); c.restore(); return; }
      r.world.draw(c, time, drift(S, r.world, t, q.i + seed, o.camera), [], { dim: q.type === 'cta' || q.type === 'chapter' ? 0.35 : 0.5 }); c.restore();
    }
    const about = (zz, fn) => { c.save(); c.translate(S.W / 2 + sx + fx, S.box.cy + sy + cam.y * 9); if (cam.r) c.rotate(cam.r); c.scale(zz, zz); c.translate(-S.W / 2, -S.box.cy); if (q.near > 1) { const y = S.ground - (short ? 480 : 420); c.translate(S.W / 2, y + (short ? 60 : 20)); c.scale(q.near, q.near); c.translate(-S.W / 2, -y); } S.view = q.near; fn(); S.view = 1; c.restore(); };
    if (q.F.clip) { const im = q.F.clip.frame?.(t); if (im) about(1.02 + (z - 1) * 0.8, () => { const s = Math.max(S.W / im.width, S.H / im.height); c.drawImage(im, S.W / 2 - (im.width * s) / 2, S.H / 2 - (im.height * s) / 2, im.width * s, im.height * s); }); else { c.fillStyle = L.bg[0]; c.fillRect(0, 0, S.W, S.H); } c.fillStyle = S.dark ? 'rgba(0,0,0,.28)' : 'rgba(255,255,255,.12)'; c.fillRect(0, 0, S.W, S.H); }
    else if (r.world) { /* already there */ } else if (r.back) about(1 + Math.max(0.012, (z - 1) * 0.7 + 0.012), () => r.back.draw(c, time, { x: cam.x, y: cam.y })); else { c.fillStyle = L.bg[0]; c.fillRect(0, 0, S.W, S.H); }
    about(z, () => SCENES[q.type].draw(c, S, q.F, r.D, t));
  }
  const buffer = () => { const cv = env.createCanvas(Math.round(S.W * k), Math.round(S.H * k)), c = cv.getContext('2d'); return { cv, w: S.W, h: S.H, c }; };
  const paint = (b, q, t) => { b.c.setTransform(k, 0, 0, k, 0, 0); b.c.globalAlpha = 1; b.c.globalCompositeOperation = 'source-over'; b.c.clearRect(0, 0, S.W, S.H); scene(b.c, q, t); return b; };
  const covered = (k) => { const q = Q.scenes[k.part]; if (!q?.own) return false; return k.words.filter((w) => q.shown.has(norm(w.w))).length >= k.words.length * 0.5; };
  const film = {
    S, W: Math.round(S.W * k), H: Math.round(S.H * k), duration, scenes: Q.scenes, cues: Q.cues, captions,
    /** load what the frame at time t needs; call before frame() */
    async ready(t) { prepare.t = t; const d = during(t); await prepare(d.a); if (d.b) await prepare(d.b); const i = d.a.i; for (const j of ready.keys()) if (j < i - 1 || j > i + 3) { ready.delete(j); Q.scenes[j].F.clip = null; } let objs = 0; for (const key of S.cache.keys()) if (key.startsWith('obj|')) objs++; if (objs > 40) for (const key of [...S.cache.keys()]) { if (!key.startsWith('obj|')) continue; S.cache.delete(key); if (--objs <= 24) break; } },
    /** draw the finished frame at time t into a context whose size is film.W × film.H */
    frame(c, t, { captionsOn = true, markOn = true } = {}) {
      c.setTransform(k, 0, 0, k, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; const d = during(t); if (d.b) { A ||= buffer(); B ||= buffer(); transition(c, S, d.b.tr, clamp(d.u), paint(A, d.a, t), paint(B, d.b, t), hash(`${seed}t${d.b.i}`) % 97); } else scene(c, d.a, t);
      if (gradeId && gradeId !== 'none') grade(c, S, gradeId, P); overlays.draw(c, t); if (captionsOn) captions.draw(c, t, { hide: covered }); progressBar(c, S, o.progress, t / duration); if (markOn) mark.draw(c, t); c.setTransform(1, 0, 0, 1, 0, 0);
    },
  };
  return film;
}
export { SIZES };
