// The choices a video can have, checked against what the engine supports, and how "automatic" is decided.
import { LOOKS, lookList } from '../engine/looks.js';
import { CAPTION_STYLES, CAPTION_POS } from '../engine/captions.js';
import { WM_STYLES, WM_MOTION, WM_POS } from '../engine/watermark.js';
import { OVERLAYS, GRADES, TRANSITIONS, CAMERAS } from '../engine/effects.js';
import { SCENES } from '../engine/scenes/index.js';
import { MOODS } from './audio/music.mjs';
import { PLACE_NAMES } from '../engine/backdrops.js';
import { MOTIONS } from '../engine/actors.js';
import { VOICES, voiceById, parseVoice, voiceLang } from './voice/voices.mjs';
import { LANG } from './writer/prompts.mjs';
import { PLAN, WATERMARK } from './store.mjs';

export const OPTIONS = {
  format: 'short', seconds: 45, style: 'auto', lang: 'en', voice: 'auto', speed: 1, voiceTone: 'warm', look: 'auto',
  captions: { on: true, style: 'auto', pos: 'auto', size: 1, words: 0, upper: 'auto', color: '', hot: '', font: 'auto' },
  music: 'auto', musicVol: 0.5, sfxVol: 0.6, transition: 'auto', overlays: 'auto', grade: 'auto', camera: 'slow', intensity: 1, progress: 'none', punch: true, shake: true,
  cta: true, research: true, check: true, fps: 30, res: '1080', quality: 'high',
};
export const RES = { 1080: { k: 1, label: 'Full HD (1080p)' }, 1440: { k: 4 / 3, label: '1440p' }, 2160: { k: 2, label: '4K' } }, QUALITY = { draft: 'Draft, fastest', high: 'High', max: 'Maximum, larger file' }, TONES = { warm: 'Warm', bright: 'Bright', deep: 'Deep', plain: 'Untouched' };
const num = (v, a, b, d) => { const n = Number(v); return Number.isFinite(n) && v !== '' && v !== null ? Math.min(b, Math.max(a, n)) : d; }, pick = (v, set, d) => (typeof v === 'string' && (Array.isArray(set) ? set.includes(v) : Object.hasOwn(set, v)) ? v : d), hex = (v) => (/^#[0-9a-f]{6}$/i.test(String(v)) ? v : ''), bool = (v, d) => (typeof v === 'boolean' ? v : d), text = (v, n, d = '') => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n) : d);
export const FONTS = ['EL Archivo Black', 'EL Archivo', 'EL Archivo Wide', 'EL Poppins', 'EL Bebas', 'EL Anton', 'EL Luckiest', 'EL Playfair', 'EL Lora', 'EL Oxanium', 'EL Fredoka', 'EL Mono', 'EL Elite', 'EL Sketch', 'EL Caveat', 'EL Alfa Slab', 'EL Slab'];
export function cleanCaptions(c, base = OPTIONS.captions) { c = { ...base, ...(c && typeof c === 'object' ? c : {}) }; return { on: bool(c.on, true), style: c.style === 'auto' ? 'auto' : pick(c.style, CAPTION_STYLES, 'auto'), pos: pick(c.pos, CAPTION_POS, 'auto'), size: num(c.size, 0.5, 1.8, 1), words: Math.round(num(c.words, 0, 8, 0)), upper: c.upper === true || c.upper === false ? c.upper : 'auto', color: hex(c.color), hot: hex(c.hot), font: pick(c.font, FONTS, 'auto') }; }
/** the length limits YouTube sets for Shorts (up to 3 minutes) and sensible ones for long videos */
export const LIMITS = { short: [12, 180], long: [90, 1500] };
export function cleanOptions(o, base = OPTIONS, musicFiles = []) {
  const b = { ...OPTIONS, ...base }; o = { ...b, ...(o && typeof o === 'object' ? o : {}) }; const format = pick(o.format, ['short', 'long'], 'short'), [lo, hi] = LIMITS[format];
  return { format, seconds: Math.round(num(o.seconds, lo, hi, format === 'short' ? 45 : 480)), style: typeof o.style === 'string' && /^[\w-]{1,60}$/.test(o.style) ? o.style : 'auto', lang: pick(o.lang, LANG, 'en'), voice: o.voice === 'auto' || !voiceById(String(o.voice).split(/[:,]/)[0]) ? 'auto' : String(o.voice).slice(0, 120), speed: num(o.speed, 0.75, 1.35, 1), voiceTone: pick(o.voiceTone, TONES, 'warm'), look: o.look === 'auto' ? 'auto' : pick(o.look, LOOKS, 'auto'), captions: cleanCaptions(o.captions, b.captions), music: ['auto', 'none'].includes(o.music) || Object.hasOwn(MOODS, o.music) ? o.music : /^file:/.test(o.music) && (!musicFiles.length || musicFiles.includes(o.music.slice(5))) ? o.music.slice(0, 200) : 'auto', musicVol: num(o.musicVol, 0, 1, 0.5), sfxVol: num(o.sfxVol, 0, 1, 0.6), transition: pick(o.transition, TRANSITIONS, 'auto'), overlays: Array.isArray(o.overlays) ? o.overlays.filter((x) => Object.hasOwn(OVERLAYS, x)).slice(0, 5) : 'auto', grade: o.grade === 'auto' ? 'auto' : pick(o.grade, GRADES, 'auto'), camera: pick(o.camera, CAMERAS, 'slow'), intensity: num(o.intensity, 0, 2, 1), progress: pick(o.progress, ['none', 'top', 'bottom'], 'none'), punch: bool(o.punch, true), shake: bool(o.shake, true), cta: bool(o.cta, true), research: bool(o.research, true), check: bool(o.check, true), fps: [24, 30, 60].includes(+o.fps) ? +o.fps : 30, res: pick(String(o.res), RES, '1080'), quality: pick(o.quality, QUALITY, 'high') };
}
export function cleanWatermark(w, name = '') { w = { ...WATERMARK, ...(w && typeof w === 'object' ? w : {}) }; return { kind: pick(w.kind, ['none', 'text', 'logo', 'both'], 'text'), text: text(w.text, 60) || name, style: pick(w.style, WM_STYLES, 'pill'), pos: pick(w.pos, WM_POS, 'tr'), size: num(w.size, 0.5, 2.6, 1), opacity: num(w.opacity, 0.1, 1, 0.75), color: hex(w.color) || '#ffffff', font: pick(w.font, FONTS, ''), motion: pick(w.motion, WM_MOTION, 'still') }; }
/** steps: asks at every stop · ask: script and preview · auto: no questions */
export const cleanMode = (m) => (['steps', 'auto'].includes(m) ? m : 'ask');
export function cleanPlan(p) { p = { ...PLAN, ...(p && typeof p === 'object' ? p : {}) }; return { on: bool(p.on, false), mode: cleanMode(p.mode), shorts: Math.round(num(p.shorts, 0, 20, 1)), longs: Math.round(num(p.longs, 0, 6, 0)), start: /^([01]\d|2[0-3]):[0-5]\d$/.test(p.start) ? p.start : '09:00', days: Array.isArray(p.days) ? [...new Set(p.days.map(Number))].filter((d) => d >= 0 && d <= 6).sort() : PLAN.days, themes: text(p.themes, 600) }; }
export function cleanChannel(c, old = {}) {
  const name = text(c.name ?? old.name, 80).replace(/\s+/g, ' ').trim() || 'My channel', had = { ...old };
  return { ...had, name, about: text(c.about ?? had.about, 1200), audience: text(c.audience ?? had.audience, 400), tone: text(c.tone ?? had.tone, 400), rules: text(c.rules ?? had.rules, 1200), color: hex(c.color) || had.color || '#ffc247', styles: (Array.isArray(c.styles) ? c.styles : had.styles || []).filter((s) => /^[\w-]{1,60}$/.test(s)).slice(0, 40), options: cleanOptions(c.options ?? had.options), longSeconds: Math.round(num(c.longSeconds ?? had.longSeconds, ...LIMITS.long, 480)), watermark: cleanWatermark(c.watermark ?? had.watermark, name), plan: cleanPlan(c.plan ?? had.plan), logo: had.logo || '' };
}
/** turn every "automatic" into a decision for one video; `recent` are the looks this channel used last */
export function resolve(options, skill, { recent = [], seed = 1 } = {}) {
  const o = { ...options, captions: { ...options.captions } }, S = skill || {}; if (o.look === 'auto') { const pool = S.looks?.length ? S.looks : S.look ? [S.look] : ['aurora', 'daylight', 'retro', 'cosmos'], fresh = pool.filter((l) => !recent.slice(0, pool.length - 1).includes(l)), from = fresh.length ? fresh : pool; o.look = from[seed % from.length]; }
  const matches = (S.looks || []).includes(o.look); if (o.captions.style === 'auto') o.captions.style = (matches && S.captions) || LOOKS[o.look].captions; if (!o.captions.on) o.captions.style = 'none';
  if (o.music === 'auto') o.music = S.music || LOOKS[o.look].music; const lang = { en: ['en-us', 'en-gb'] }[o.lang] || [o.lang]; if (o.voice === 'auto' || !lang.includes(voiceLang(o.voice))) o.voice = S.voice && lang.includes(voiceLang(S.voice)) ? S.voice : VOICES.find((v) => lang.includes(v.lang) && v.top)?.id || 'am_michael';
  o.sfxVol *= S.effects ?? 1;   // a quiet style keeps the owner's volume slider, only lower
  o.pace = (S.pace || 1) * o.speed;
  // a page has no voice; how long it stands is part of the style
  o.layout = o.format === 'short' && S.layout === 'page' ? 'page' : ''; if (o.layout) { o.seconds = S.seconds || 8; o.captions.hot ||= S.highlight || ''; o.cta = false; } return o;
}
/** what the engine needs to draw, from resolved options */
export const filmSettings = (o, watermark) => ({ layout: o.layout || '', captions: { style: o.captions.style, pos: o.captions.pos, size: o.captions.size, words: o.captions.words || undefined, upper: o.captions.upper, color: o.captions.color, hot: o.captions.hot, font: o.captions.font }, watermark, overlays: o.overlays, grade: o.grade, transition: o.transition, camera: o.camera, intensity: o.intensity, progress: o.progress, shake: o.shake, punch: o.punch });
const plain = (set) => Object.entries(set).map(([id, v]) => ({ id, name: typeof v === 'string' ? v : v.name || v.label || id, ...(v.blurb ? { blurb: v.blurb } : {}) }));
/** every list the app needs for its controls */
export const choices = () => ({ options: OPTIONS, limits: LIMITS, looks: lookList(), captions: plain(CAPTION_STYLES).filter((c) => c.id !== 'none'), captionPos: plain(CAPTION_POS), wmStyles: plain(WM_STYLES), wmMotion: plain(WM_MOTION), wmPos: plain(WM_POS), overlays: plain(OVERLAYS), grades: plain(GRADES), transitions: plain(TRANSITIONS), cameras: plain(CAMERAS), scenes: Object.entries(SCENES).map(([id, s]) => ({ id, name: s.name, use: s.use, items: s.items })), music: plain(MOODS), voices: VOICES, tones: plain(TONES), places: PLACE_NAMES, motions: MOTIONS, langs: Object.entries(LANG).map(([id, name]) => ({ id, name })), res: Object.entries(RES).map(([id, r]) => ({ id, name: r.label })), quality: plain(QUALITY), fonts: FONTS });
