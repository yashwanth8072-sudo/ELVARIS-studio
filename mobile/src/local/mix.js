// Puts voice, music and effects together, as server/audio/mix.mjs does on a computer; the music and effects are the same code.
import { SR, put, rms } from '../../../server/audio/dsp.mjs';
import { makeMusic, level } from '../../../server/audio/music.mjs';
import { reverb } from '../../../server/audio/dsp.mjs';
import { layCues } from '../../../server/audio/sfx.mjs';
import { bell, compress, gaps, highpass, master, upsample2, wav } from './dsp.js';

const TONE = { warm: [[140, 1, 1.6], [320, 1, -1.8], [3600, 1.2, 2.2]], bright: [[250, 1, -2], [4200, 1.1, 3.2]], deep: [[110, 0.9, 3.4], [380, 1, -2], [3000, 1.2, 1.4]], plain: [] };
const polish = (samples, tone) => { const x = upsample2(samples); highpass(x, 72); for (const [f, q, g] of TONE[tone] || []) bell(x, f, q, g); return compress(x); };
function duckCurve(words, sec, amount) { const n = Math.ceil(sec * 200) + 1, g = new Float32Array(n).fill(1); if (!words.length) return g; for (const w of words) { const a = Math.max(0, Math.floor((w.s - 0.12) * 200)), b = Math.min(n - 1, Math.ceil((w.e + 0.28) * 200)); for (let i = a; i <= b; i++) g[i] = amount; } let v = g[0]; for (let i = 0; i < n; i++) { v += (g[i] - v) * (g[i] < v ? 0.12 : 0.018); g[i] = v; } return g; }

/** voice: 24 kHz samples or null · own: { L, R } of the owner's music at 48 kHz or null → { wav, lufs, peak, quiet } */
export function mixdown({ voice, own, words = [], cues = [], duration, seed = 1, opts = {}, onProgress }) {
  const n = Math.ceil(duration * SR), L = new Float32Array(n), R = new Float32Array(n), mv = opts.musicVol ?? 0.5, sv = opts.sfxVol ?? 0.6; let vo = null;
  if (voice?.length) { vo = polish(voice, opts.voiceTone); const busy = []; for (let i = 0; i + 9600 < vo.length; i += 9600) busy.push(rms(vo, i, i + 9600)); busy.sort((a, b) => a - b); const g = 0.13 / Math.max(0.005, busy[Math.floor(busy.length * 0.75)] || 0.1); for (let i = 0; i < vo.length && i < n; i++) { const v = Math.tanh(vo[i] * g * 1.05) * 0.96; L[i] += v; R[i] += v; } } onProgress?.(0.2);
  if (opts.music !== 'none' && mv > 0) {
    let M; if (own && own.L.length > SR) { const len = own.L.length, X = Math.min(Math.round(1.5 * SR), len >> 2); M = { L: new Float32Array(n), R: new Float32Array(n) }; for (let o = 0; o < n; o += len - X) for (let i = 0; i < len && o + i < n; i++) { const g = Math.min(o ? i / X : 1, (len - i) / X, 1); M.L[o + i] += own.L[i] * g; M.R[o + i] += own.R[i] * g; } level(M.L, M.R); const fo = Math.min(n, Math.round(1.8 * SR)); for (let i = 0; i < fo; i++) { M.L[n - 1 - i] *= i / fo; M.R[n - 1 - i] *= i / fo; } } else M = makeMusic(opts.mood || 'curious', duration, seed);
    const base = 0.62 * mv ** 1.3 * 1.55, duck = duckCurve(vo ? words : [], duration, 0.46); for (let i = 0; i < n; i++) { const p = (i / SR) * 200, j = p | 0, g = (duck[j] + ((duck[j + 1] ?? duck[j]) - duck[j]) * (p - j)) * base; L[i] += M.L[i] * g; R[i] += M.R[i] * g; }
  } onProgress?.(0.6);
  if (sv > 0 && cues.length) { const a = new Float32Array(n), b = new Float32Array(n); layCues(a, b, cues, seed, put); const [wl, wr] = reverb(a, b, { size: 0.72, damp: 0.5, wet: 0.8 }), g = 0.42 * sv ** 1.2 * 1.6; for (let i = 0; i < n; i++) { L[i] += (a[i] + wl[i]) * g; R[i] += (b[i] + wr[i]) * g; } } onProgress?.(0.8);
  const m = master(L, R); onProgress?.(1); return { ...m, wav: wav(L, R), quiet: gaps(L, R, 2.6) };
}
/** fourteen seconds of one kind of music, to listen to */
export function musicSample(mood, sec) { const { L, R } = makeMusic(mood, sec, 3); let p = 0; for (let i = 0; i < L.length; i += 7) p = Math.max(p, Math.abs(L[i]), Math.abs(R[i])); const g = p > 0 ? 0.6 / p : 1, n = L.length, f = SR * 1.2; for (let i = 0; i < n; i++) { const e = Math.min(1, (n - i) / f) * g; L[i] *= e; R[i] *= e; } return { wav: wav(L, R) }; }
