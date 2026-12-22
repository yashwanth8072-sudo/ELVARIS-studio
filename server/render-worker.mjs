// One of several drawing processes. Gets a film and ranges of frames, draws them and hands them to the video encoder.
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { nodeEnv } from '../engine/env-node.mjs';
import { makeLibrary } from '../engine/library.js';
import { makeFilm } from '../engine/film.js';
import { makeMedia } from '../engine/clips.js';
import { ffmpegPath } from './ffmpeg.mjs';

let film, J, canvas, ctx;
const tick = () => new Promise(setImmediate);
async function init(file) {
  J = JSON.parse(fs.readFileSync(file, 'utf8')); const env = nodeEnv(), lib = makeLibrary(await env.index()), logo = J.logo && fs.existsSync(J.logo) ? await env.loadImage(J.logo).catch(() => null) : null;
  film = await makeFilm({ env, lib, story: J.story, timing: J.timing, settings: J.settings, k: J.k, logo, media: makeMedia(env, J.media) }); canvas = env.createCanvas(film.W, film.H); ctx = canvas.getContext('2d');
}
async function chunk({ from, to, out }) {
  const part = out + '.tmp.mp4', q = J.quality === 'max' ? ['-preset', 'fast', '-crf', '15'] : J.quality === 'draft' ? ['-preset', 'ultrafast', '-crf', '24'] : ['-preset', 'veryfast', '-crf', '18'];
  const p = spawn(ffmpegPath(), ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${film.W}x${film.H}`, '-r', String(J.fps), '-i', 'pipe:0', '-an', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', ...q, '-tune', 'animation', '-g', String(J.fps * 2), '-bf', '2', '-threads', '2', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-video_track_timescale', '90000', part], { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true });
  let err = '', dead = null; p.stderr.on('data', (d) => { err = (err + d).slice(-2000); }); p.stdin.on('error', () => {}); const done = new Promise((ok, no) => { p.on('error', (e) => { dead = e; no(e); }); p.on('close', (code) => { if (code) { dead = new Error('The video encoder stopped: ' + err.trim().split('\n').at(-1)); no(dead); } else ok(); }); }); done.catch(() => {});
  let last = Date.now(), sent = from;
  for (let n = from; n < to; n++) {
    if (dead) throw dead; const t = n / J.fps; await film.ready(t); film.frame(ctx, t); const ok = p.stdin.write(canvas.data()); if (!ok) await Promise.race([once(p.stdin, 'drain'), done]); await tick();   // the pause lets finished frames leave memory
    if (Date.now() - last > 400) { process.send({ type: 'frames', n: n + 1 - sent }); sent = n + 1; last = Date.now(); }
  }
  p.stdin.end(); await done; fs.renameSync(part, out); process.send({ type: 'frames', n: to - sent });
}
process.on('message', async (m) => { try { if (m.type === 'init') { await init(m.file); process.send({ type: 'ready' }); } else if (m.type === 'chunk') { await chunk(m); process.send({ type: 'done', id: m.id }); } else if (m.type === 'stop') process.exit(0); } catch (e) { process.send({ type: 'fail', id: m.id, error: e.message }, () => process.exit(1)); } });
process.on('disconnect', () => process.exit(0));
