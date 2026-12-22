// Talks to the narrator: one request after the other; the worker (and its memory) goes away when it has nothing to do.
import fs, { adopt, entryOf, putBlob } from '../shim/fs.js';
import { DIRS } from './paths.js';
import { MODELS, modelReady } from '../../../server/voice/kokoro.mjs';
let worker = null, idle = 0, n = 0, tail = Promise.resolve(); const stopped = () => Object.assign(new Error('Stopped'), { cancelled: true });
export function stopVoice() { clearTimeout(idle); worker?.terminate(); worker = null; }
const known = () => { const out = [], dir = `${DIRS.models}/kokoro`; for (const d of [dir, `${dir}/voices`]) if (fs.existsSync(d)) for (const f of fs.readdirSync(d, { withFileTypes: true })) if (f.isFile()) out.push([`${d}/${f.name}`, entryOf(`${d}/${f.name}`)]); return out; };
function request(msg, { onProgress, signal } = {}) {
  const run = () => new Promise((ok, no) => {
    if (signal?.aborted) return no(stopped()); clearTimeout(idle); const w = (worker ||= new Worker(new URL('lib/voice-worker.js', document.baseURI), { type: 'module' })), id = ++n, end = (f, v) => { signal?.removeEventListener('abort', stop); w.onmessage = w.onerror = null; clearTimeout(idle); idle = setTimeout(stopVoice, 45000); f(v); }, stop = () => { stopVoice(); end(no, stopped()); }; signal?.addEventListener('abort', stop, { once: true });
    const bad = (t) => Object.assign(new Error(/network|fetch|connection/i.test(t) ? 'The voice could not be downloaded. Check the internet connection and try again.' : /memory|allocat|RangeError|abort/i.test(t) ? 'The phone ran out of memory for the voice. Close other apps, or choose the light voices in Settings.' : `The voice could not be made: ${t}`), { code: 'voice' });
    w.onerror = (e) => { stopVoice(); end(no, bad(e.message || 'memory')); }; w.onmessage = ({ data: d }) => { if (d.saved) return adopt(d.saved, d.entry); if (d.id !== id) return; if (d.p !== undefined) onProgress?.(d.p); else if (d.done) end(ok, d); else { stopVoice(); end(no, bad(d.error)); } }; w.postMessage({ ...msg, id, known: known() });
  }); const p = tail.then(run, run); tail = p.catch(() => {}); return p;
}
export async function speak(job, out, opts = {}) {
  if (!modelReady(job.model)) await setupVoice(job.model, { ...opts, onProgress: (p) => opts.onProgress?.({ stage: 'download', done: p, total: MODELS[job.model].bytes }) });
  const r = await request({ type: 'speak', job }, opts); await putBlob(out, new Blob([r.samples])); return { words: r.words, duration: r.duration, samples: r.samples }; }
export function setupVoice(model, opts) { return request({ type: 'setup', model }, opts); }
