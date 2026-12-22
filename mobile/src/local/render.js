// Draws the film picture by picture and encodes it into an MP4 with the phone's own video chip.
import fs, { getBlob, putBlob } from '../shim/fs.js';
import { ALL_FORMATS, AudioSample, AudioSampleSource, BlobSource, CanvasSink, CanvasSource, Input, Mp4OutputFormat, Output, StreamTarget, canEncodeAudio, getFirstEncodableVideoCodec } from 'mediabunny';
import { makeFilm } from '../../../engine/film.js';
import { studioEngine } from './env.js';
import { makeMedia } from './media.js';
const stopped = () => Object.assign(new Error('Stopped'), { cancelled: true });
/** let the app answer touches; unlike a timer this is not slowed down when the screen is busy */
const breathe = () => new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); });
const RATE = { draft: 0.055, high: 0.12, max: 0.2 };
/** every app and website takes H.264; the others only step in where a phone's web view cannot make it */
const CODECS = ['avc', 'hevc', 'vp9', 'av1'];

/** collects the file in pieces that the phone may keep on disk, and applies the few corrections made at the end */
class Pieces {
  list = []; size = 0;
  write({ data, position }) { const b = new Blob([data]), end = position + b.size, keep = []; if (position === this.size) { this.list.push({ at: position, b }); this.size = end; return; } if (position > this.size) { this.list.push({ at: this.size, b: new Blob([new Uint8Array(position - this.size)]) }); } for (const p of this.list) { const e = p.at + p.b.size; if (e <= position || p.at >= end) keep.push(p); else { if (p.at < position) keep.push({ at: p.at, b: p.b.slice(0, position - p.at) }); if (e > end) keep.push({ at: end, b: p.b.slice(end - p.at) }); } } keep.push({ at: position, b }); this.list = keep.sort((x, y) => x.at - y.at); this.size = Math.max(this.size, end); }
  blob() { return new Blob(this.list.map((p) => p.b), { type: 'video/mp4' }); }
}
async function audioCodec() { const o = { numberOfChannels: 2, sampleRate: 48000, bitrate: 192000 }; if (await canEncodeAudio('aac', o)) return 'aac'; (await import('@mediabunny/aac-encoder')).registerAacEncoder(); return (await canEncodeAudio('aac', o)) ? 'aac' : 'opus'; }

export async function renderVideo({ film: J, fps = 30, k = 1, quality = 'high', audio, out, meta = {}, onProgress, signal }) {
  const t0 = performance.now(), { env, lib } = await studioEngine(), logo = J.logo ? await env.loadImage(J.logo).catch(() => null) : null, [bw, bh] = J.story.format === 'long' ? [1920, 1080] : [1080, 1920], film = await makeFilm({ env, lib, story: J.story, timing: J.timing, settings: J.settings, k, logo, media: J.media ? makeMedia(env, J.media, { width: Math.round(bw * k) }) : null });
  const canvas = env.createCanvas(film.W, film.H), ctx = canvas.getContext('2d', { alpha: false }), bitrate = Math.round(Math.max(2.5e6, film.W * film.H * fps * (RATE[quality] || RATE.high)) / (fps > 30 ? 1.4 : 1)); if (film.W !== Math.round(bw * k) || film.H !== Math.round(bh * k)) throw new Error('The picture size is wrong.');
  if (typeof VideoEncoder === 'undefined') throw new Error('This phone’s browser cannot make videos. Update Android System WebView, or iOS to 16.4 or newer.'); const codec = await getFirstEncodableVideoCodec(CODECS, { width: film.W, height: film.H, bitrate }); if (!codec) throw new Error(`This phone cannot make videos of ${film.W}×${film.H}. Choose a smaller resolution under Settings, Video file.`);
  const pieces = new Pieces(), output = new Output({ format: new Mp4OutputFormat({ fastStart: false }), target: new StreamTarget(new WritableStream({ write: (c) => pieces.write(c) }), { chunked: true, chunkSize: 2 ** 22 }) }), video = new CanvasSource(canvas, { codec, bitrate, keyFrameInterval: 2 }), sound = new AudioSampleSource({ codec: await audioCodec(), bitrate: 192000 });
  output.addVideoTrack(video, { frameRate: fps }); output.addAudioTrack(sound); output.setMetadataTags({ title: meta.title, artist: meta.artist }); await output.start();
  const total = Math.ceil(film.duration * fps - 1e-6), pcm = (await getBlob(audio)).slice(44), frames = Math.min(Math.floor(pcm.size / 4), Math.round((total / fps) * 48000)); let heard = 0, tick = performance.now();
  const listen = async (until) => { while (heard < frames && heard < until * 48000) { const n = Math.min(24000, frames - heard), s = new AudioSample({ data: await pcm.slice(heard * 4, (heard + n) * 4).arrayBuffer(), format: 's16', numberOfChannels: 2, sampleRate: 48000, timestamp: heard / 48000 }); await sound.add(s); s.close(); heard += n; } };
  try {
    for (let n = 0; n < total; n++) {
      if (signal?.aborted) throw stopped(); const t = n / fps; if (n % fps === 0) await listen(t + 1); await film.ready(t); film.frame(ctx, t); await video.add(t, 1 / fps); const now = performance.now();
      if (now - tick > 24) { await breathe(); if (now - (renderVideo.told || 0) > 300) { renderVideo.told = now; const el = (now - t0) / 1000; onProgress?.({ done: n + 1, total, u: (n + 1) / total, eta: n > 20 ? (el / (n + 1)) * (total - n - 1) : null }); } tick = performance.now(); }
    } await listen(Infinity); await output.finalize();
  } catch (e) { if (output.state !== 'finalized') await output.cancel().catch(() => {}); throw e; }
  const file = pieces.blob(); await putBlob(out, file); onProgress?.({ done: total, total, u: 1, eta: 0 }); return { file: out, frames: total, seconds: (performance.now() - t0) / 1000, bytes: file.size };
}
/** opens the finished file like a player would: right length and size, sound present, pictures not empty */
export async function inspect(file, { duration, frames, W, H, quietOk = 2.6 }) {
  const bad = [], input = new Input({ source: new BlobSource(await getBlob(file)), formats: ALL_FORMATS }); let checked = 0, blank = 0, d = 0; try {
    const v = await input.getPrimaryVideoTrack(), a = await input.getPrimaryAudioTrack(); if (!v) return { ok: false, problems: ['The picture is missing.'], checked: 0, duration: 0 }; d = await v.computeDuration(); if (Math.abs(d - duration) > 0.25) bad.push(`The file is ${d.toFixed(1)} s long instead of ${duration.toFixed(1)} s.`); if (v.displayWidth !== W || v.displayHeight !== H) bad.push(`The picture is ${v.displayWidth}×${v.displayHeight} instead of ${W}×${H}.`); const n = (await v.computePacketStats()).packetCount; if (frames && Math.abs(n - frames) > 1) bad.push(`${n} pictures instead of ${frames}.`);
    if (!a) bad.push('The sound is missing.'); else if (Math.abs((await a.computeDuration()) - duration) > 0.4) bad.push('The sound does not last as long as the picture.');
    const many = Math.min(24, Math.max(4, Math.round(d / 4))), sink = new CanvasSink(v, { width: 48, height: 48, fit: 'fill', poolSize: 1 }); for await (const f of sink.canvasesAtTimestamps(Array.from({ length: many }, (_, i) => ((i + 0.5) / many) * d))) { checked++; const x = f && f.canvas.getContext('2d').getImageData(0, 0, 48, 48).data; let m = 0, q = 0; for (let i = 0; x && i < x.length; i += 4) { m += x[i + 1]; q += x[i + 1] ** 2; } m /= 2304; if (!x || Math.sqrt(Math.max(0, q / 2304 - m * m)) < 2.2) blank++; } if (blank > Math.max(1, checked * 0.04)) bad.push(`${blank} of ${checked} checked pictures are empty.`);
    let quiet = []; try { quiet = JSON.parse(fs.readFileSync(file.replace(/video\.mp4$/, 'audio.wav.quiet.json'), 'utf8')); } catch { /* not measured */ } if (quietOk <= 2.6) { const g = quiet.filter((t) => t < duration - quietOk - 0.5); if (g.length) bad.push(`The sound drops out at ${g.slice(0, 3).map((t) => `${t.toFixed(1)} s`).join(', ')}.`); }
  } finally { input.dispose(); } return { ok: !bad.length, problems: bad, checked, blank, duration: d };
}
