// The live picture: the same engine that draws the final video, running in the window.
import { webEnv } from '/engine/env-web.js';
import { makeLibrary } from '/engine/library.js';
import { makeFilm } from '/engine/film.js';
import { makeMedia } from '/engine/clips.js';
import { makeThumb } from '/engine/thumb.js';
import { makeStage } from '/engine/stage.js';

let shared; export const engine = () => (shared ||= (async () => { const env = await webEnv(); return { env, lib: makeLibrary(await env.index()) }; })()); const pics = new Map(), picture = async (env, url) => { if (!url) return null; if (!pics.has(url)) pics.set(url, env.loadImage(url).catch(() => null)); return pics.get(url); };
export const BASE = { short: [1080, 1920], long: [1920, 1080] };
async function build(spec, k) { const { env, lib } = await engine(); return makeFilm({ env, lib, story: spec.story, timing: spec.timing, settings: spec.settings, k, logo: await picture(env, spec.logo), media: spec.media ? makeMedia(env, spec.media) : null }); }

export class Player {
  constructor(canvas, onChange) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.onChange = onChange; this.t = 0; this.playing = false; this.turn = 0; this.muted = false; }
  /** show another film; time and play state are kept when `keep` is set */
  async load(spec, { keep = true, width = 360, autoplay = false } = {}) {
    const turn = ++this.turn, [bw] = BASE[spec.story.format === 'long' ? 'long' : 'short'], k = Math.min(1, Math.max(0.2, Math.ceil(((width * Math.min(2, devicePixelRatio || 1)) / bw) * 20) / 20)), film = await build(spec, k); if (turn !== this.turn || this.dead) return; this.spec = spec; this.film = film; this.duration = film.duration; if (!keep) this.t = 0; this.t = Math.min(this.t, Math.max(0, film.duration - 0.05));
    if (this.canvas.width !== film.W || this.canvas.height !== film.H) { this.canvas.width = film.W; this.canvas.height = film.H; } if (spec.audio !== this.audioUrl) { this.audioUrl = spec.audio; if (this.audio) { this.audio.pause(); this.audio.src = ''; } this.audio = spec.audio ? Object.assign(new Audio(spec.audio), { preload: 'auto', muted: this.muted }) : null; if (this.audio) { this.audio.currentTime = this.t; if (this.playing) this.audio.play().catch(() => {}); } }
    this.error = ''; await this.show(this.t); this.onChange?.(); if (autoplay && !this.playing) this.play();
  }
  async show(t) { const film = this.film; if (!film || this.dead) return; const turn = this.turn; try { await film.ready(t); if (turn !== this.turn || film !== this.film || this.dead) return; film.frame(this.ctx, t); } catch (e) { this.error = e.message; console.error(e); } }
  now() { if (this.audio && !this.audio.paused && this.audio.readyState > 2) return this.audio.currentTime; return this.t0 + (performance.now() - this.p0) / 1000; }
  play() { if (!this.film || this.playing) return; if (this.t >= this.duration - 0.1) this.t = 0; this.playing = true; this.t0 = this.t; this.p0 = performance.now(); if (this.audio) { this.audio.currentTime = this.t; this.audio.play().catch(() => {}); } this.onChange?.(); this.loop(); }
  pause() { if (!this.playing) return; this.playing = false; this.audio?.pause(); this.onChange?.(); }
  toggle() { if (this.playing) this.pause(); else this.play(); }
  async seek(t) { this.t = Math.max(0, Math.min((this.duration || 0) - 0.02, t)); this.t0 = this.t; this.p0 = performance.now(); if (this.audio) this.audio.currentTime = this.t; this.onChange?.(); if (!this.playing) { this.want = this.t; if (this.busy) return; this.busy = true; try { while (this.want !== null) { const x = this.want; this.want = null; await this.show(x); } } finally { this.busy = false; } } }
  mute(m) { this.muted = m; if (this.audio) this.audio.muted = m; this.onChange?.(); }
  async loop() { if (!this.playing || this.dead) return; let t = this.now(); if (this.audio && !this.audio.paused) { this.t0 = t; this.p0 = performance.now(); } if (t >= this.duration) { if (this.repeat) { this.t = 0; this.t0 = 0; this.p0 = performance.now(); t = 0; if (this.audio) { this.audio.currentTime = 0; this.audio.play().catch(() => {}); } } else { this.t = this.duration - 0.02; this.pause(); return this.show(this.t); } } this.t = t; await this.show(t); if ((this.beat = (this.beat || 0) + 1) % 6 === 0) this.onChange?.(true); requestAnimationFrame(() => this.loop()); }
  end() { this.dead = true; this.playing = false; if (this.audio) { this.audio.pause(); this.audio.src = ''; } }
}

// ── small still pictures (looks, caption styles, watermarks), drawn one after another when the window has time ──
const done = new Map(), line = []; let working = false;
async function work() { if (working) return; working = true; while (line.length) { const j = line.shift(); try { j.ok(await j.make()); } catch (e) { console.error(e); j.ok(null); } await new Promise((r) => setTimeout(r)); } working = false; }
export function still(key, make) { if (!done.has(key)) { done.set(key, new Promise((ok) => line.push({ make, ok }))); if (done.size > 260) done.delete(done.keys().next().value); work(); } return done.get(key); }
/** one frame of a film; `cut` = [x, y, w, h] in the film's own units */
export const frameOf = (spec, t, { width = 200, cut } = {}) => async () => { const [bw, bh] = BASE[spec.story.format === 'long' ? 'long' : 'short'], k = Math.min(1, (width * Math.min(2, devicePixelRatio || 1)) / (cut ? cut[2] : bw)), film = await build(spec, k), a = document.createElement('canvas'); a.width = film.W; a.height = film.H; await film.ready(t); film.frame(a.getContext('2d'), t, spec.show || {}); if (!cut) return a; const b = document.createElement('canvas'), [x, y, w, h] = cut.map((v) => v * k); b.width = Math.round(w); b.height = Math.round(h); b.getContext('2d').drawImage(a, x, y, w, h, 0, 0, b.width, b.height); void bh; return b; };
export async function thumbOf(spec, width = 320) { const { env, lib } = await engine(), [bw] = BASE[spec.format === 'long' ? 'long' : 'short']; return makeThumb({ env, lib, look: spec.look, format: spec.format, design: spec.design, channel: spec.channel, seed: spec.seed || 1, lang: spec.lang, logo: await picture(env, spec.logo), mark: null, k: Math.min(1, (width * Math.min(2, devicePixelRatio || 1)) / bw) }); }
/** the drawing a word stands for, as an address for <img>; drawings made by code (a black hole, an atom) are painted once */
const live = new Map();
export function objectUrl(lib, word, ready) {
  const r = lib?.find(word); if (!r) return ''; if (r.name) return `/assets/object/${encodeURIComponent(r.name)}.svg`; const n = r.special; if (live.has(n)) return live.get(n); live.set(n, '');
  engine().then(async ({ env }) => { const S = makeStage({ env, lib, look: 'aurora' }), a = document.createElement('canvas'), c = a.getContext('2d'); a.width = a.height = 128; c.translate(64, 64); const x = await S.need(r, 128); S.obj(c, x, 0, 0, 112, {}, 1.4); live.set(n, a.toDataURL()); ready?.(); }).catch(() => {}); return '';
}
