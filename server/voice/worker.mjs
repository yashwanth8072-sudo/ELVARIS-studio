// The narrator runs in its own process: it needs a lot of memory for a short time and must never slow the app down.
import fs from 'node:fs';
import { narrate, ensureAll, SR } from './kokoro.mjs';
import { hasEmotion } from './voices.mjs';
process.on('message', async (m) => {
  const send = (x) => process.connected && process.send({ id: m.id, ...x }); let last = 0;
  try {
    if (m.type === 'setup') { await ensureAll(m.model, (p) => { if (Date.now() - last > 250) { last = Date.now(); send({ type: 'progress', p }); } }); return send({ type: 'done' }); }
    const say = hasEmotion(m.job.voice) ? (await import('./emotion.mjs')).narrateEmotion : narrate, r = await say({ ...m.job, onProgress: (p) => { if (Date.now() - last > 200) { last = Date.now(); send({ type: 'progress', p }); } } }); fs.writeFileSync(m.out, Buffer.from(r.samples.buffer, r.samples.byteOffset, r.samples.byteLength)); send({ type: 'done', words: r.words, duration: r.duration, lang: r.lang, rate: SR });
  } catch (e) { send({ type: 'fail', error: e.message, code: e.code || e.cause?.code || '' }); }
});
process.on('disconnect', () => process.exit(0));
