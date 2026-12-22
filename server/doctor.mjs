// Checks that this computer can make videos, and says in plain words what is missing.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DIRS, desktopDir } from './paths.mjs';
import * as Store from './store.mjs';

const tty = process.stdout.isTTY, mark = (ok) => (ok === true ? (tty ? '\x1b[32m✓\x1b[0m' : 'ok     ') : ok === null ? (tty ? '\x1b[33m!\x1b[0m' : 'note   ') : tty ? '\x1b[31m✗\x1b[0m' : 'problem');
/** download the voice engine and every voice, with a progress line */
export async function getVoices(kind) {
  const { ensureAll, modelReady, MODELS } = await import('./voice/kokoro.mjs'), k = kind || Store.getSettings().voiceModel; if (kind) Store.saveSettings({ voiceModel: kind }); const size = Math.round(MODELS[k].bytes / 1e6); if (modelReady(k)) console.log(`${mark(true)} Voice engine is on this computer`); else console.log(`  Downloading the voice engine (${size} MB, once)`);
  let last = -1; await ensureAll(k, (p) => { const n = Math.min(100, Math.floor((p / MODELS[k].bytes) * 100)); if (n === last || (!tty && n % 10)) return; last = n; if (tty) process.stdout.write(`\r  ${n} % `); else console.log(`  ${n} %`); }); if (tty) process.stdout.write('\r\x1b[2K'); console.log(`${mark(true)} All voices are ready`);
}
export async function doctor({ video = false, say = console.log } = {}) {
  let good = true; const line = (ok, text, fix) => { if (ok === false) good = false; say(`${mark(ok)} ${text}${ok !== true && fix ? `\n    ${fix}` : ''}`); }, test = async (name, fn, fix) => { try { const t = await fn(); line(true, `${name}${t ? ` (${t})` : ''}`); return true; } catch (e) { line(false, `${name}: ${String(e.message).split('\n')[0]}`, fix); return false; } }, again = 'Run the installer again; it repairs missing parts.';
  line(true, `Node ${process.version} on ${process.platform} ${process.arch}, ${os.cpus().length} processor cores, ${Math.round(os.totalmem() / 2 ** 30)} GB memory`);
  await test('Drawing engine', async () => { const { nodeEnv } = await import('../engine/env-node.mjs'), e = nodeEnv(); await e.index(); const c = e.createCanvas(64, 64), x = c.getContext('2d'); x.fillStyle = '#fff'; x.font = '20px "Archivo"'; x.fillText('E', 10, 30); if (!x.getImageData(0, 0, 64, 64).data.some((v) => v)) throw new Error('nothing was drawn'); }, again);
  await test('Video encoder', async () => { const { ffmpegPath } = await import('./ffmpeg.mjs'), r = spawnSync(ffmpegPath(), ['-hide_banner', '-version'], { encoding: 'utf8', windowsHide: true }); if (r.status !== 0) throw new Error(r.error?.message || 'ffmpeg does not start'); return /version (\S+)/.exec(r.stdout)?.[1]?.slice(0, 24); }, again);
  await test('Pronunciation', async () => { const { phonemize } = await import('./voice/g2p.mjs'), a = await phonemize('Testing one, two.', 'en-us'), b = await phonemize('Hola mundo.', 'es'); if (!a?.length || !b?.length) throw new Error('no sounds came back'); }, again);
  const { modelReady } = await import('./voice/kokoro.mjs'), kind = Store.getSettings().voiceModel, has = modelReady(kind); if (has) await test('Voice', async () => { const { speak, stopVoice } = await import('./voice/client.mjs'), f = path.join(os.tmpdir(), `elvaris-${process.pid}.f32`), t = Date.now(); try { const r = await speak({ parts: [{ text: 'The studio is ready.' }], voice: 'am_michael', model: kind }, f); if (r.words.length !== 4 || r.duration < 0.8) throw new Error('the voice sounds wrong'); return `spoke ${r.duration.toFixed(1)} s in ${((Date.now() - t) / 1000).toFixed(1)} s`; } finally { fs.rmSync(f, { force: true }); stopVoice(); } }, again); else line(false, 'Voice engine is not on this computer yet', 'Run: elvaris setup');
  const { checkWriter } = await import('./writer/providers.mjs'), w = await checkWriter(Store.getSettings(), Store.getSecrets(), { live: false }).catch((e) => ({ ok: false, message: e.message })); line(w.ok ? true : null, w.ok ? `Script writer: ${w.message}` : `Script writer is not ready: ${w.message}`, 'You can set this up in the studio under Settings. Your own scripts work without it.');
  const out = Store.outputDir(); await test('Finished videos folder', () => { fs.mkdirSync(out, { recursive: true }); fs.accessSync(out, fs.constants.W_OK); return out; }, `The Desktop folder was looked for at ${desktopDir()}. Choose another folder under Settings.`);
  const free = Store.freeGB(DIRS.home); line(free > 5 ? true : free > 2 ? null : false, `${free.toFixed(0)} GB of disk space free`, 'Videos need about 1 GB while they are being made.');
  if (video && good) await test('Test video', () => testVideo(say), 'The message above says which step failed.');
  say(good ? '\nEverything is ready.' : '\nSome things need attention.'); return good;
}
/** a real 10-second video through the whole pipeline, without the writer, then removed again */
async function testVideo() {
  const { Studio } = await import('./studio.mjs'), { cleanChannel } = await import('./options.mjs'), s = new Studio(), C = Store.getChannels(), had = C.length, t = Date.now(), before = Store.getSettings().provider; let temp; if (!had) { temp = cleanChannel({ name: 'ELVARIS test' }, { id: 'test' }); C.push(temp); } try { Store.getSettings().provider = 'none'; return await new Promise((ok, no) => { s.on('done', (j) => { const r = s.view(j.id).result; fs.rmSync(r.folder, { recursive: true, force: true }); try { fs.rmdirSync(path.dirname(r.folder)); } catch { /* other videos are in there */ } s.remove(j.id); ok(`${Math.round(r.duration)} s video in ${Math.round((Date.now() - t) / 1000)} s`); }); s.on('failed', (j) => { s.remove(j.id); no(new Error(j.error?.message)); }); s.on('job', (j) => { if (j.wait) no(new Error(j.wait.message)); }); s.create({ own: 'This is a test. Honey never spoils. Jars from ancient Egypt were still good to eat after three thousand years.', topic: 'Test video', mode: 'auto', options: { format: 'short', seconds: 12 } }); }); } finally { Store.getSettings().provider = before; if (temp) C.splice(C.indexOf(temp), 1); s.stop(); setTimeout(() => {}, 700); }
}
