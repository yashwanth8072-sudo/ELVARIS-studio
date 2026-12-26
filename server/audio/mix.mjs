// Puts voice, music and effects together: the music steps back while someone speaks, and the result meets YouTube's loudness.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { ffmpegPath } from '../ffmpeg.mjs';
import { SR, put, rms, reverb } from './dsp.mjs';
import { makeMusic, level } from './music.mjs';
import { layCues } from './sfx.mjs';

/** run ffmpeg with optional input data; resolves with stdout (Buffer) and stderr text */
export function ff(args, input, { signal } = {}) {
  return new Promise((ok, no) => { const p = spawn(ffmpegPath(), ['-hide_banner', '-nostdin', ...args].filter((a) => !(input && a === '-nostdin')), { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, signal }), out = [], err = []; p.stdout.on('data', (d) => out.push(d)); p.stderr.on('data', (d) => { err.push(d); if (err.length > 400) err.splice(0, 200); }); p.on('error', no); p.stdin.on('error', () => {}); p.on('close', (c) => { const e = Buffer.concat(err).toString(); if (c === 0) ok({ out: Buffer.concat(out), err: e }); else no(new Error('ffmpeg: ' + e.trim().split('\n').slice(-4).join(' | '))); }); if (input) p.stdin.end(input); else p.stdin.end(); });
}
export const f32 = (b) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.byteLength - (b.byteLength % 4))));
export const bytes = (x) => Buffer.from(x.buffer, x.byteOffset, x.byteLength);
const split = (x) => { const n = x.length >> 1, L = new Float32Array(n), R = new Float32Array(n); for (let i = 0; i < n; i++) { L[i] = x[2 * i]; R[i] = x[2 * i + 1]; } return { L, R }; };
export const decode = async (file, extra = []) => split(f32((await ff(['-i', file, ...extra, '-vn', '-ac', '2', '-ar', String(SR), '-f', 'f32le', '-'])).out));

/** clean and firm up a narration (24 kHz mono samples) → 48 kHz mono */
async function polish(samples, rate = 24000, tone = 'warm') {
  const eq = { warm: 'equalizer=f=140:t=q:w=1:g=1.6,equalizer=f=320:t=q:w=1:g=-1.8,equalizer=f=3600:t=q:w=1.2:g=2.2', bright: 'equalizer=f=250:t=q:w=1:g=-2,equalizer=f=4200:t=q:w=1.1:g=3.2', deep: 'equalizer=f=110:t=q:w=0.9:g=3.4,equalizer=f=380:t=q:w=1:g=-2,equalizer=f=3000:t=q:w=1.2:g=1.4', plain: 'anull' }[tone] || 'anull';
  const { out } = await ff(['-f', 'f32le', '-ar', String(rate), '-ac', '1', '-i', 'pipe:0', '-af', `highpass=f=72,${eq},acompressor=threshold=-21dB:ratio=2.6:attack=6:release=130:makeup=1.4,aresample=${SR}:resampler=swr:filter_size=64`, '-f', 'f32le', '-'], bytes(samples)); return f32(out);
}
/** how far the music steps back, sampled at 200 points a second */
function duckCurve(words, sec, amount) { const n = Math.ceil(sec * 200) + 1, g = new Float32Array(n).fill(1); if (!words.length) return g; for (const w of words) { const a = Math.max(0, Math.floor((w.s - 0.12) * 200)), b = Math.min(n - 1, Math.ceil((w.e + 0.28) * 200)); for (let i = a; i <= b; i++) g[i] = amount; } let v = g[0]; for (let i = 0; i < n; i++) { v += (g[i] - v) * (g[i] < v ? 0.12 : 0.018); g[i] = v; } return g; }

/**
 * voice: { samples, rate } or null · words · cues from the film · returns { file, lufs, peak }
 * opts: loop (the end runs straight into the start), mood, music ('auto' made for this video | 'none' | path to a music file), musicVol 0..1, sfxVol 0..1, voiceTone, room
 */
export async function mixdown({ voice, words = [], cues = [], duration, seed = 1, out, opts = {}, onProgress }) {
  const n = Math.ceil(duration * SR), L = new Float32Array(n), R = new Float32Array(n), mv = opts.musicVol ?? 0.5, sv = opts.sfxVol ?? 0.6;
  let vo = null; if (voice?.samples?.length) { vo = await polish(voice.samples, voice.rate || 24000, opts.voiceTone); const busy = []; for (let i = 0; i + 9600 < vo.length; i += 9600) busy.push(rms(vo, i, i + 9600)); busy.sort((a, b) => a - b); const ref = busy[Math.floor(busy.length * 0.75)] || 0.1, g = 0.13 / Math.max(0.005, ref); for (let i = 0; i < vo.length && i < n; i++) { const v = Math.tanh(vo[i] * g * 1.05) * 0.96; vo[i] = v; L[i] += v; R[i] += v; } if (opts.room) { const wet = reverb(vo.subarray(0, n), vo.subarray(0, n), { size: 0.8, damp: 0.5, wet: opts.room * 1.4 }); for (let i = 0; i < Math.min(n, wet[0].length); i++) { L[i] += wet[0][i]; R[i] += wet[1][i]; } } } onProgress?.(0.2);
  if (opts.music !== 'none' && mv > 0) {
    let M; if (opts.music && opts.music !== 'auto' && fs.existsSync(opts.music)) { const s = await decode(opts.music), len = s.L.length, X = Math.min(Math.round(1.5 * SR), len >> 2); M = { L: new Float32Array(n), R: new Float32Array(n) }; let o = 0; while (o < n && len > SR) { for (let i = 0; i < len && o + i < n; i++) { const g = Math.min(o ? i / X : 1, (len - i) / X, 1); M.L[o + i] += s.L[i] * g; M.R[o + i] += s.R[i] * g; } o += len - X; } level(M.L, M.R); const fo = Math.min(n, Math.round((opts.loop ? 0.005 : 1.8) * SR)); for (let i = 0; i < fo; i++) { M.L[n - 1 - i] *= i / fo; M.R[n - 1 - i] *= i / fo; } } else M = makeMusic(opts.mood || 'curious', duration, seed, { loop: opts.loop });
    const base = 0.62 * mv ** 1.3 * 1.55, duck = duckCurve(vo ? words : [], duration, opts.duck ?? 0.46); for (let i = 0; i < n; i++) { const p = (i / SR) * 200, j = p | 0, g = (duck[j] + ((duck[j + 1] ?? duck[j]) - duck[j]) * (p - j)) * base; L[i] += M.L[i] * g; R[i] += M.R[i] * g; }
  } onProgress?.(0.65);
  if (sv > 0 && cues.length) { const a = new Float32Array(n), b = new Float32Array(n); layCues(a, b, cues, seed, put); const [wl, wr] = reverb(a, b, { size: 0.72, damp: 0.5, wet: 0.8 }), g = 0.42 * sv ** 1.2 * 1.6; for (let i = 0; i < n; i++) { L[i] += (a[i] + wl[i]) * g; R[i] += (b[i] + wr[i]) * g; } } onProgress?.(0.8);
  const raw = out + '.f32', x = new Float32Array(n * 2); for (let i = 0; i < n; i++) { x[2 * i] = L[i]; x[2 * i + 1] = R[i]; } fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(raw, bytes(x));
  try { const src = ['-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', raw], T = 'I=-14:TP=-1.5:LRA=11', { err } = await ff([...src, '-af', `loudnorm=${T}:print_format=json`, '-f', 'null', '-']), m = JSON.parse(err.slice(err.lastIndexOf('{'), err.lastIndexOf('}') + 1)); onProgress?.(0.9);
    if (!Number.isFinite(Number(m.input_i))) { await ff([...src, '-c:a', 'pcm_s16le', '-y', out]); onProgress?.(1); return { file: out, lufs: null, peak: null }; }   // nothing to hear, nothing to level
    const fin = await ff([...src, '-af', `loudnorm=${T}:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true:print_format=json,aresample=${SR}`, '-c:a', 'pcm_s16le', '-y', out]); const q = JSON.parse(fin.err.slice(fin.err.lastIndexOf('{'), fin.err.lastIndexOf('}') + 1)); onProgress?.(1); return { file: out, lufs: Number(q.output_i), peak: Number(q.output_tp) }; } finally { fs.rmSync(raw, { force: true }); }
}
