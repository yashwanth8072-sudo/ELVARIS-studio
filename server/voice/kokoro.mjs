// Narration on this computer with Kokoro-82M. The model tells us how long every sound lasts, so each word's time is exact.
import fs from 'node:fs';
import path from 'node:path';
import { APP, DIRS } from '../paths.mjs';
import { download } from '../net.mjs';
import { phonemize } from './g2p.mjs';
import { parseVoice, voiceLang, VOICES } from './voices.mjs';

export const SR = 24000;
const REPO = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX-timestamped/resolve/main';
const DIR = path.join(DIRS.models, 'kokoro');
export const MODELS = { best: { file: 'model.onnx', bytes: 325532171, label: 'Best (325 MB)' }, light: { file: 'model_quantized.onnx', bytes: 92361055, label: 'Light (92 MB)' } };
const FRAME = 600, LIMIT = 480;                       // samples per duration unit; phonemes per pass (the model's ceiling is 510)

export const modelReady = (kind = 'best') => { const f = path.join(DIR, MODELS[kind].file); return fs.existsSync(f) && fs.statSync(f).size === MODELS[kind].bytes; };
export async function ensureModel(kind = 'best', onProgress) { const m = MODELS[kind]; return download(`${REPO}/onnx/${m.file}`, path.join(DIR, m.file), { minBytes: m.bytes, onProgress }); }
export const ensureVoiceFile = (id) => download(`${REPO}/voices/${id}.bin`, path.join(DIR, 'voices', id + '.bin'), { minBytes: 522240 });
export async function ensureAll(kind, onProgress) {
  await ensureModel(kind, onProgress);
  const list = VOICES.filter((v) => !v.emotion); await Promise.all(Array.from({ length: 6 }, async () => { while (list.length) await ensureVoiceFile(list.pop().id); }));
}

let session, sessionKind, vocab;
async function load(kind) {
  if (session && sessionKind === kind) return session;
  const file = await ensureModel(kind), ort = (await import('onnxruntime-node')).default;
  session = await ort.InferenceSession.create(file, { graphOptimizationLevel: 'all' }); session.ort = ort; sessionKind = kind;
  vocab = JSON.parse(fs.readFileSync(path.join(APP, 'assets/lexicon/kokoro-vocab.json'), 'utf8'));
  return session;
}
const styles = new Map();
async function style(id) { if (!styles.has(id)) { const b = fs.readFileSync(await ensureVoiceFile(id)); styles.set(id, new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))); } return styles.get(id); }

const PUNCT = new Set(';:,.!?—…"“”()');
async function infer(sess, words, mix, speed) {
  const chars = []; words.forEach((w, wi) => { if (wi) chars.push([' ', -1]); for (const c of w.ps) if (vocab[c] !== undefined) chars.push([c, wi]); });
  const n = Math.max(1, Math.min(510, chars.length)), at = (n - 1) * 256, vec = new Float32Array(256);
  for (const m of mix) { const s = await style(m.id); for (let i = 0; i < 256; i++) vec[i] += s[at + i] * m.w; }
  const ids = [0, ...chars.map((c) => vocab[c[0]]), 0], T = sess.ort.Tensor;
  const r = await sess.run({ input_ids: new T('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]), style: new T('float32', vec, [1, 256]), speed: new T('float32', new Float32Array([speed]), [1]) });
  const wave = r.waveform.data, dur = Array.from(r.durations.data, (d) => Math.max(1, Math.round(Number(d))));
  const scale = wave.length / (dur.reduce((a, b) => a + b, 0) * FRAME);        // guards against rounding differences
  const t = new Array(words.length).fill(null); let f = dur[0];
  chars.forEach(([c, wi], i) => { const a = f, b = f + dur[i + 1]; f = b; if (wi < 0 || PUNCT.has(c)) return; if (!t[wi]) t[wi] = [a, b]; else t[wi][1] = b; });
  return { wave, times: t.map((x) => x && [x[0] * FRAME * scale / SR, x[1] * FRAME * scale / SR]) };
}

/**
 * parts: [{ text, pause }] : what is said in each scene, in order; `pause` = extra silence after it (seconds)
 * → { samples (24 kHz mono), duration, words: [{ w, part, s, e }] }
 */
export async function narrate({ parts, voice = 'am_michael', lang, speed = 1, gap = 0.3, lead = 0.25, tail = 0.6, model = 'best', onProgress }) {
  const sess = await load(model), mix = parseVoice(voice); lang ||= voiceLang(voice);
  // a part without words is a silent card (a chapter title): its time is added after the line before it
  parts = parts.map((p) => ({ text: String(p.text || '').trim(), pause: Number(p.pause) || 0 })); { let at = -1; parts.forEach((p, i) => { if (p.text) at = i; else if (at < 0) lead += p.pause; else parts[at].pause += p.pause; }); }
  // one flat list of words that remembers its scene, cut into sentences, then packed into passes of a natural length
  const flat = []; const texts = parts.map((p) => String(p.text || '').replace(/\s+/g, ' ').trim());
  const all = await phonemize(texts.filter(Boolean).join(' '), lang); let k = 0;
  texts.forEach((t, part) => { const n = t ? t.split(' ').length : 0; for (let i = 0; i < n; i++, k++) flat.push({ w: all[k].text, ps: all[k].ps, part, last: i === n - 1 }); });
  const sentences = []; let cur = [];
  for (const w of flat) { cur.push(w); const beat = w.last && parts[w.part].pause > 0; if (/[.!?…]["'”’)]*$/.test(w.ps) || beat) { cur.hard = beat; sentences.push(cur); cur = []; } }
  if (cur.length) sentences.push(cur);
  const size = (ws) => ws.reduce((a, w) => a + w.ps.length + 1, 0), passes = [];
  for (let s of sentences) {
    while (size(s) > LIMIT) {   // a very long sentence: break at the comma nearest the middle
      let best = -1, acc = 0; const half = Math.min(LIMIT * 0.8, size(s) / 2); s.forEach((w, i) => { acc += w.ps.length + 1; if (acc < LIMIT && i < s.length - 1 && (/[,;:—]/.test(w.ps) || best < 0 || acc < half)) best = i; });
      passes.push({ words: s.slice(0, best + 1), gap: 0.12 }); const rest = s.slice(best + 1); rest.hard = s.hard; s = rest;
    }
    const p = passes.at(-1), joined = p && !p.closed ? size(p.words) + size(s) : Infinity;
    // very short sentences sound clipped on their own, so they share a breath with a neighbour
    if (joined < 230 || (joined < 330 && (size(s) < 40 || size(p.words) < 40))) p.words = p.words.concat(s); else passes.push({ words: s });
    if (s.hard) passes.at(-1).closed = true;
  }
  const out = [new Float32Array(Math.round(lead * SR))], words = []; let t = lead;
  for (let i = 0; i < passes.length; i++) {
    const p = passes[i], { wave, times } = await infer(sess, p.words, mix, speed), ok = times.filter(Boolean);
    if (!ok.length) continue;
    const from = Math.max(0, Math.round((ok[0][0] - 0.06) * SR)), to = Math.min(wave.length, Math.round((ok.at(-1)[1] + 0.14) * SR)), x = Float32Array.from(wave.subarray(from, to));
    const fi = Math.min(x.length, Math.round(0.012 * SR)), fo = Math.min(x.length, Math.round(0.09 * SR));
    for (let j = 0; j < fi; j++) x[j] *= j / fi; for (let j = 0; j < fo; j++) x[x.length - 1 - j] *= j / fo;
    p.words.forEach((w, j) => { const q = times[j]; const prev = words.at(-1); const s = q ? t + q[0] - from / SR : prev ? prev.e : t; words.push({ w: w.w, part: w.part, s: Math.max(prev ? prev.s : 0, s - 0.04), e: q ? t + q[1] - from / SR : s + 0.05 }); });   // speech starts a hair before the model says
    out.push(x); t += x.length / SR;
    const endPs = p.words.at(-1).ps, extra = p.words.at(-1).last ? parts[p.words.at(-1).part].pause || 0 : 0;
    const g = i === passes.length - 1 ? tail : (p.gap ?? (gap * (/[?!]/.test(endPs) ? 1.15 : /…/.test(endPs) ? 1.4 : 1)) + extra);
    out.push(new Float32Array(Math.max(0, Math.round(g * SR)))); t += Math.max(0, g);
    onProgress?.((i + 1) / passes.length);
  }
  const total = out.reduce((a, b) => a + b.length, 0), samples = new Float32Array(total); let o = 0; for (const b of out) { samples.set(b, o); o += b.length; }
  for (const w of words) { w.s = +w.s.toFixed(3); w.e = +w.e.toFixed(3); }
  return { samples, duration: total / SR, words, lang };
}
