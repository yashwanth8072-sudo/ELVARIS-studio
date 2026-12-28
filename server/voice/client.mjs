// Talks to the narrator process: one line-up of requests, the process rests after two idle minutes.
import path from 'node:path';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const WORKER = path.join(path.dirname(fileURLToPath(import.meta.url)), 'worker.mjs');
let child = null, idle = null, n = 0, tail = Promise.resolve(); const open = new Map();
function start() {
  if (child) return child; const c = (child = fork(WORKER, [], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'], execArgv: [], windowsHide: true })); let err = ''; c.stderr.on('data', (d) => { err = (err + d).slice(-2000); });
  c.on('message', (m) => { const q = open.get(m.id); if (!q) return; if (m.type === 'progress') return q.onProgress?.(m.p); open.delete(m.id); if (m.type === 'done') q.ok(m); else if (m.code === 'emotion') q.no(Object.assign(new Error(m.error), { code: 'emotion' })); else q.no(Object.assign(new Error(/ENOTFOUND|ECONN|EAI_AGAIN|fetch failed|network/i.test(`${m.error} ${m.code}`) ? 'The voice could not be downloaded. Check the internet connection and try again.' : `The voice could not be made: ${m.error}`), { code: 'voice' })); });
  c.on('exit', () => { if (child === c) child = null; for (const [id, q] of open) if (q.child === c) { open.delete(id); q.no(Object.assign(new Error(`The voice stopped unexpectedly. ${err.trim().split('\n').at(-1) || ''}`.trim()), { code: 'voice' })); } }); return c;
}
export function stopVoice() { clearTimeout(idle); child?.kill(); child = null; }
function request(msg, { onProgress, signal } = {}) {
  const run = () => new Promise((ok, no) => {
    if (signal?.aborted) return no(Object.assign(new Error('Stopped'), { cancelled: true })); clearTimeout(idle); const c = start(), id = ++n, stop = () => { open.delete(id); stopVoice(); no(Object.assign(new Error('Stopped'), { cancelled: true })); }; signal?.addEventListener('abort', stop, { once: true });
    const end = (f) => (v) => { signal?.removeEventListener('abort', stop); clearTimeout(idle); idle = setTimeout(stopVoice, 120000); idle.unref?.(); f(v); }; open.set(id, { ok: end(ok), no: end(no), onProgress, child: c }); c.send({ ...msg, id });
  }); const p = tail.then(run, run); tail = p.catch(() => {}); return p;
}
/** speak `parts` and save the raw sound to `out` → { words, duration, rate } */
export const speak = (job, out, opts) => request({ type: 'speak', job, out }, opts);
/** fetch the voice model and the voices */
export const setupVoice = (model, opts) => request({ type: 'setup', model }, opts);
