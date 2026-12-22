// The studio hands sound and thumbnails to a process of its own; on a phone that is a worker, started here in the same way.
import { EventEmitter } from 'events';
import { makeBuild } from '../local/build.js';
export function fork() { const c = new EventEmitter(); c.stderr = new EventEmitter(); const stop = new AbortController(); c.kill = () => stop.abort(); c.send = (msg) => { makeBuild(msg, { signal: stop.signal, onProgress: (u) => c.emit('message', { type: 'progress', u }) }).then((out) => c.emit('message', { type: 'done', out }), (e) => c.emit('message', { type: 'fail', error: e.message })); }; return c; }
export { spawn, spawnSync } from './node.js';
