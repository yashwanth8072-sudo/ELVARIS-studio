// Turns a film into an MP4: several processes draw at once, finished pieces are kept so an interrupted render picks up where it was.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ff } from './audio/mix.mjs';
const WORKER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'render-worker.mjs');
const ENGINE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../engine');
let engineTag; const engineVersion = () => { if (!engineTag) { const h = crypto.createHash('sha1'); const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).forEach((f) => (f.isDirectory() ? walk(path.join(d, f.name)) : h.update(fs.readFileSync(path.join(d, f.name))))); walk(ENGINE); engineTag = h.digest('hex').slice(0, 8); } return engineTag; };

/** how many processes may draw: gentle leaves the computer free for other work */
export function workerCount(power = 'normal', k = 1) { const cores = os.availableParallelism?.() || os.cpus().length, gb = os.totalmem() / 2 ** 30, share = { gentle: 0.35, normal: 0.7, full: 1 }[power] ?? 0.7; return Math.max(1, Math.min(10, Math.round(cores * share), Math.floor((gb * (power === 'full' ? 0.6 : 0.45)) / (0.75 * Math.max(1, k * k))))); }

/**
 * film: { story, timing, settings, logo, media } · k 1 = 1080p, 1.333 = 1440p, 2 = 4K
 * dir: a working folder that belongs to this video · audio: finished wav · out: the mp4 to write
 */
export async function renderVideo({ dir, film, fps = 30, k = 1, quality = 'high', power = 'normal', audio, out, meta = {}, onProgress, signal, workers }) {
  const job = { ...film, fps, k, quality }, text = JSON.stringify(job), id = crypto.createHash('sha1').update(text + engineVersion()).digest('hex').slice(0, 12), parts = path.join(dir, 'parts-' + id); for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) if (f.startsWith('parts-') && f !== 'parts-' + id) fs.rmSync(path.join(dir, f), { recursive: true, force: true });
  fs.mkdirSync(parts, { recursive: true }); const file = path.join(parts, 'film.json'); fs.writeFileSync(file, text);
  const total = Math.ceil(film.timing.duration * fps - 1e-6), N = workers || workerCount(power, k), size = Math.max(fps * 2, Math.min(fps * 12, Math.ceil(total / (N * 3)))), list = []; for (let a = 0, i = 0; a < total; a += size, i++) list.push({ id: i, from: a, to: Math.min(total, a + size), out: path.join(parts, `${String(i).padStart(4, '0')}.mp4`), tries: 0 });
  const todo = list.filter((c) => !fs.existsSync(c.out)); let done = total - todo.reduce((s, c) => s + c.to - c.from, 0), left = todo.length; const t0 = Date.now(), base = done; const report = () => { const r = (Date.now() - t0) / 1000, d = done - base; onProgress?.({ done, total, u: done / total, eta: d > 20 ? (r / d) * (total - done) : null }); }; report();
  if (left) await new Promise((ok, no) => {
    const kids = new Set(); let over = false; const finish = (e) => { if (over) return; over = true; signal?.removeEventListener('abort', stop); for (const c of kids) c.kill(); if (e) no(e); else ok(); }, stop = () => finish(Object.assign(new Error('Stopped'), { cancelled: true })); if (signal?.aborted) return stop(); signal?.addEventListener('abort', stop);
    const start = () => {
      const c = fork(WORKER, [], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'], execArgv: [], windowsHide: true }); kids.add(c); let cur = null, err = '', got = 0, resting = false; try { os.setPriority(c.pid, power === 'full' ? os.constants.priority.PRIORITY_BELOW_NORMAL : os.constants.priority.PRIORITY_LOW); } catch { /* not allowed here */ } c.stderr.on('data', (d) => { err = (err + d).slice(-3000); });
      const next = () => { cur = todo.shift(); got = 0; if (cur) c.send({ type: 'chunk', ...cur }); else { resting = true; kids.delete(c); c.send({ type: 'stop' }); } };
      c.on('message', (m) => { if (m.type === 'ready') next(); else if (m.type === 'frames') { done += m.n; got += m.n; report(); } else if (m.type === 'done') { cur = null; if (--left === 0) finish(); else next(); } else if (m.type === 'fail') err = m.error || err; });
      c.on('exit', () => { kids.delete(c); if (process.env.ELVARIS_DEBUG && err) console.error(`[drawing] ${err}`); if (over || resting) return; done -= got; const w = cur; cur = null; if (w) { w.tries++; if (w.tries > 2) return finish(new Error(`Drawing the video failed: ${err.trim().split('\n').filter(Boolean).at(-1) || 'a drawing process stopped'}`)); todo.unshift(w); } else if (kids.size === 0 || ++starts > N + 4) return finish(new Error(`Drawing could not start: ${err.trim().split('\n').filter(Boolean).at(-1) || 'unknown reason'}`)); start(); });
      c.send({ type: 'init', file });
    }; let starts = 0; for (let i = 0; i < Math.min(N, todo.length); i++) start();
  });
  const listFile = path.join(parts, 'list.txt'); fs.writeFileSync(listFile, list.map((c) => `file '${path.basename(c.out)}'`).join('\n')); fs.mkdirSync(path.dirname(out), { recursive: true });
  const tags = Object.entries(meta).flatMap(([a, b]) => (b ? ['-metadata', `${a}=${String(b).replace(/[\r\n]+/g, ' ')}`] : [])), tmp = path.join(parts, 'joined.mp4');
  await ff(['-y', '-f', 'concat', '-safe', '0', '-i', listFile, ...(audio ? ['-i', audio] : []), '-map', '0:v:0', ...(audio ? ['-map', '1:a:0', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000'] : []), '-c:v', 'copy', '-t', (total / fps).toFixed(3), ...tags, '-movflags', '+faststart', tmp], null, { signal });
  fs.copyFileSync(tmp, out); fs.rmSync(parts, { recursive: true, force: true }); return { file: out, frames: total, seconds: (Date.now() - t0) / 1000, bytes: fs.statSync(out).size, workers: N };
}
/** what is really inside the file: length, size, sound; used by the final check */
export async function probe(file) {
  const { out, err } = await ff(['-i', file, '-map', '0:v:0', '-c', 'copy', '-f', 'framecrc', '-']), d = err.match(/Duration: (\d+):(\d+):([\d.]+)/), v = err.match(/Video: (\w+).*?, (\d{3,5})x(\d{3,5})/), r = err.match(/([\d.]+) fps/), a = err.match(/Audio: (\w+)[^\n]*?(\d+) Hz, (\w+)/); let frames = 0; for (const l of out.toString('latin1').split('\n')) if (l && l[0] !== '#') frames++;
  return { duration: d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : 0, codec: v?.[1], w: +v?.[2] || 0, h: +v?.[3] || 0, frames, fps: +r?.[1] || 0, audio: a ? { codec: a[1], rate: +a[2], layout: a[3] } : null };
}
/** looks at the finished video the way a viewer would: every key frame must show something, and the sound must not drop out */
export async function inspect(file, { duration, frames, W, H, quietOk = 2.6 }) {
  const p = await probe(file), bad = []; if (Math.abs(p.duration - duration) > 0.25) bad.push(`The file is ${p.duration.toFixed(1)} s long instead of ${duration.toFixed(1)} s.`); if (p.w !== W || p.h !== H) bad.push(`The picture is ${p.w}×${p.h} instead of ${W}×${H}.`); if (frames && Math.abs(p.frames - frames) > 1) bad.push(`${p.frames} pictures instead of ${frames}.`); if (!p.audio) bad.push('The sound is missing.');
  const small = await ff(['-skip_frame', 'nokey', '-i', file, '-map', '0:v:0', '-vf', 'scale=48:48,format=gray', '-fps_mode', 'passthrough', '-f', 'rawvideo', '-']), px = 48 * 48; let blank = 0, n = 0; for (let i = 0; i + px <= small.out.length; i += px, n++) { let m = 0, q = 0; for (let j = 0; j < px; j++) { const x = small.out[i + j]; m += x; q += x * x; } m /= px; if (Math.sqrt(Math.max(0, q / px - m * m)) < 2.2) blank++; } if (!n || blank > Math.max(1, n * 0.04)) bad.push(`${blank} of ${n} checked pictures are empty.`);
  if (p.audio) { const s = await ff(['-i', file, '-map', '0:a:0', '-af', `silencedetect=noise=-46dB:d=${quietOk}`, '-f', 'null', '-']), gaps = [...s.err.matchAll(/silence_start: ([\d.]+)/g)].map((m) => +m[1]).filter((t) => t < duration - quietOk - 0.5); if (gaps.length) bad.push(`The sound drops out at ${gaps.slice(0, 3).map((t) => `${t.toFixed(1)} s`).join(', ')}.`); }
  return { ...p, checked: n, blank, ok: !bad.length, problems: bad };
}
