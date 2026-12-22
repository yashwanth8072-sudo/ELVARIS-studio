// Every test file gets a studio of its own in a temporary folder, so nothing touches the real one.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
export const HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'elvaris-test-')); process.env.ELVARIS_HOME = path.join(HOME, 'ELVARIS'); process.env.ELVARIS_DESKTOP = path.join(HOME, 'Desktop');
export const clean = () => fs.rmSync(HOME, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
export const until = async (fn, ms = 20000) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('This took too long.'); await new Promise((ok) => setTimeout(ok, 60)); } };
