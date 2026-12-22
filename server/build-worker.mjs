// Mixes the sound and draws the thumbnail in a process of its own, so the app stays quick.
import fs from 'node:fs';
import { nodeEnv } from '../engine/env-node.mjs';
import { makeLibrary } from '../engine/library.js';
import { makeThumb } from '../engine/thumb.js';
import { mixdown, f32 } from './audio/mix.mjs';
import { makeMusic } from './audio/music.mjs';
const say = (m) => process.connected && process.send(m), wav = (L, R, rate) => { const n = L.length, b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40); for (let i = 0; i < n; i++) { b.writeInt16LE(Math.max(-1, Math.min(1, L[i])) * 32767, 44 + i * 4); b.writeInt16LE(Math.max(-1, Math.min(1, R[i])) * 32767, 46 + i * 4); } return b; };
process.on('message', async (m) => {
  try {
    const out = {}; if (m.mix) { const v = f32(fs.readFileSync(m.mix.voice)); let last = 0; out.mix = await mixdown({ ...m.mix, voice: { samples: v, rate: 24000 }, onProgress: (u) => { if (Date.now() - last > 200) { last = Date.now(); say({ type: 'progress', u }); } } }); }
    if (m.thumb) { const env = nodeEnv(), lib = makeLibrary(await env.index()), logo = m.thumb.logo && fs.existsSync(m.thumb.logo) ? await env.loadImage(m.thumb.logo).catch(() => null) : null, cv = await makeThumb({ ...m.thumb, env, lib, logo }); fs.writeFileSync(m.thumb.out, cv.toBuffer('image/jpeg', 92)); out.thumb = { w: cv.width, h: cv.height }; }
    if (m.music) { const { L, R } = makeMusic(m.music.mood, m.music.seconds, m.music.seed || 3); let p = 0; for (let i = 0; i < L.length; i += 7) p = Math.max(p, Math.abs(L[i]), Math.abs(R[i])); const g = p > 0 ? 0.6 / p : 1, n = L.length, f = 48000 * 1.2; for (let i = 0; i < n; i++) { const e = Math.min(1, (n - i) / f) * g; L[i] *= e; R[i] *= e; } fs.writeFileSync(m.music.out, wav(L, R, 48000)); }
    process.send({ type: 'done', out }, () => process.exit(0));
  } catch (e) { process.send({ type: 'fail', error: e.message }, () => process.exit(1)); }
});
process.on('disconnect', () => process.exit(0));
