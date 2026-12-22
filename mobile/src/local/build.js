// The "sound and thumbnail" step: the same request that a computer sends to build-worker.mjs, answered on the phone.
import fs, { getBlob, putBlob } from '../shim/fs.js';
import { makeThumb } from '../../../engine/thumb.js';
import { studioEngine } from './env.js';
import { jpeg } from './media.js';
const stopped = () => Object.assign(new Error('Stopped'), { cancelled: true });
export function inWorker(name, msg, { transfer = [], onProgress, signal } = {}) { return new Promise((ok, no) => { if (signal?.aborted) return no(stopped()); const w = new Worker(new URL(`lib/${name}.js`, document.baseURI), { type: 'module' }), end = (f, v) => { w.terminate(); signal?.removeEventListener('abort', stop); f(v); }, stop = () => end(no, stopped()); signal?.addEventListener('abort', stop); w.onerror = (e) => end(no, new Error(e.message || 'This phone ran out of memory.')); w.onmessage = ({ data: d }) => { if (d.u !== undefined) onProgress?.(d.u); else if (d.done) end(ok, d.done); else end(no, new Error(d.error)); }; w.postMessage(msg, transfer); }); }
/** an MP3, M4A, WAV … as two channels at 48 kHz */
export async function decodeMusic(file) { const c = new OfflineAudioContext(2, 1, 48000), b = await c.decodeAudioData(await (await getBlob(file)).arrayBuffer()).catch(() => { throw new Error('This phone cannot read the music file. Try an MP3 or M4A.'); }), L = new Float32Array(b.getChannelData(0)); return { L, R: b.numberOfChannels > 1 ? new Float32Array(b.getChannelData(1)) : L.slice() }; }
export async function makeBuild(m, { signal, onProgress } = {}) {
  const out = {};
  if (m.mix) { const { voice, opts, out: file, ...rest } = m.mix, samples = new Float32Array(await (await getBlob(voice)).arrayBuffer()), own = opts.music && !['auto', 'none'].includes(opts.music) && fs.existsSync(opts.music) ? await decodeMusic(opts.music) : null, r = await inWorker('sound-worker', { mix: { ...rest, opts, voice: samples, own } }, { transfer: [samples.buffer, ...(own ? [own.L.buffer, own.R.buffer] : [])], signal, onProgress }); await putBlob(file, new Blob([r.wav], { type: 'audio/wav' })); fs.writeFileSync(`${file}.quiet.json`, JSON.stringify(r.quiet)); out.mix = { lufs: r.lufs, peak: r.peak }; }
  if (m.thumb) { const { env, lib } = await studioEngine(), logo = m.thumb.logo ? await env.loadImage(m.thumb.logo).catch(() => null) : null, cv = await makeThumb({ ...m.thumb, env, lib, logo }); fs.writeFileSync(m.thumb.out, new Uint8Array(await (await jpeg(cv)).arrayBuffer())); out.thumb = { w: cv.width, h: cv.height }; }
  if (m.music) { const r = await inWorker('sound-worker', { music: m.music }, { signal }); fs.writeFileSync(m.music.out, new Uint8Array(r.wav)); }
  return out;
}
