// The narrator: server/voice/kokoro.mjs, unchanged, in a worker of its own.
import fs, { adopt, entryOf, openDisk } from '../shim/fs.js';
import { ensureAll, narrate } from '../../../server/voice/kokoro.mjs';
const at = (rel) => new URL(`../${rel}`, self.location.href).href; let ready;
const open = (known) => (ready ||= (async () => { await openDisk('elvaris', { load: false }); for (const n of ['us.json.br', 'gb.json.br', 'kokoro-vocab.json']) { const r = await fetch(at(`assets/lexicon/${n}`)); if (!r.ok) throw new Error('Part of the app is missing.'); fs.mkdirSync('/app/assets/lexicon'); fs.writeFileSync(`/app/assets/lexicon/${n}`, new Uint8Array(await r.arrayBuffer())); } for (const [p, e] of known) adopt(p, e); })());
self.onmessage = async ({ data: m }) => {
  const send = (x, t) => self.postMessage({ id: m.id, ...x }, t || []); let last = 0; const tell = (p) => { if (Date.now() - last > 200) { last = Date.now(); send({ p }); } };
  try { await open(m.known); for (const [p, e] of m.known) if (!entryOf(p)) adopt(p, e); if (m.type === 'setup') { await ensureAll(m.model, tell); return send({ done: true }); } const r = await narrate({ ...m.job, onProgress: tell }); send({ done: true, words: r.words, duration: r.duration, samples: r.samples }, [r.samples.buffer]); } catch (e) { send({ error: e.message || String(e) }); }
};
