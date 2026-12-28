// The emotional voice: Qwen3-TTS 1.7B CustomVoice, which follows a tone described in words. It is optional, needs an NVIDIA card,
// and lives in a Python of its own under ELVARIS/models/emotion, so nothing else on the computer is touched.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readline from 'node:readline';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DIRS } from '../paths.mjs';
import { download, webFetch } from '../net.mjs';
import { ffmpegPath } from '../ffmpeg.mjs';
import { freeGB } from '../store.mjs';
import { cardinal, decimal, ordinal, year } from './numbers.mjs';
import { parseVoice, voiceById } from './voices.mjs';

const SR = 24000, SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'qwen.py'), DIR = path.join(DIRS.models, 'emotion'), win = process.platform === 'win32';
const PYTHON = path.join(DIR, 'python', win ? 'Scripts/python.exe' : 'bin/python'), MODEL = path.join(DIR, 'model'), FINDER = path.join(DIR, 'words'), DONE = path.join(DIR, 'ready.json');
const REPO = 'Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice', EDITION = 1;   // a higher edition asks for a new setup
const PACKAGES = ['faster-qwen3-tts==0.5.4', 'qwen-tts-hf==0.1.1.post1', 'transformers==5.24.1'];   // PyTorch itself is chosen to fit the driver
const UV = { linux: ['uv-x86_64-unknown-linux-gnu.tar.gz', '5ef099434875a9c9178db4c6d058b829f9b0619aaf9258ee38dec848acc216b9'], win32: ['uv-x86_64-pc-windows-msvc.zip', '4599e5fcab7f4eb1c1524c2ead0a95f825971b5d32015cdc22477193b4b7e27f'] };
export const NEED = { memory: 5500, disk: 16 };   // MB on the card, GB on the disk (about 11 stay in use)
const problem = (message) => Object.assign(new Error(message), { code: 'emotion' });

// ── is it here, and can it work on this computer ──
export const emotionReady = () => { if (process.env.ELVARIS_EMOTION_CMD) return true; try { return JSON.parse(fs.readFileSync(DONE, 'utf8')).edition === EDITION && fs.existsSync(PYTHON); } catch { return false; } };
/** → { name, memory (MB), driver } or null */
export function readCard(text) { const rows = String(text || '').split('\n').map((l) => l.split(',').map((x) => x.trim())).filter((r) => r.length >= 3 && Number(r[1]) > 0).map(([name, memory, driver]) => ({ name, memory: Number(memory), driver })); return rows.sort((a, b) => b.memory - a.memory)[0] || null; }
let card, looked = 0; export function findCard(again = false) { if (again || (!card && Date.now() - looked > 20000)) { looked = Date.now(); const r = spawnSync('nvidia-smi', ['--query-gpu=name,memory.total,driver_version', '--format=csv,noheader,nounits'], { encoding: 'utf8', windowsHide: true, timeout: 8000 }); card = r.status === 0 ? readCard(r.stdout) : null; } return card; }
/** why it cannot be set up here, in plain words; '' when it can */
export function obstacle(c = findCard(), free = freeGB(DIRS.home), system = `${process.platform} ${process.arch}`) {
  if (!['linux x64', 'win32 x64'].includes(system)) return 'The emotional voice needs Linux or Windows with an NVIDIA graphics card.';
  if (!c) return 'No working NVIDIA graphics card was found. Install the NVIDIA driver, restart the computer and look here again.';
  if (c.memory < NEED.memory) return `The ${c.name} has ${(c.memory / 1024).toFixed(0)} GB of graphics memory; the emotional voice needs 6 GB.`;
  return free < NEED.disk ? `The setup needs ${NEED.disk} GB of free disk space; ${free.toFixed(0)} GB is free.` : '';
}

// ── setting it up ──
let working = null; export const stopSetup = () => working?.kill();
const run = (cmd, args, env = {}) => new Promise((ok, no) => { let out = '', err = ''; const p = (working = spawn(cmd, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env } })); p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err = (err + d).slice(-4000); }); p.on('error', no); p.on('exit', (code) => { working = null; if (code === 0) ok(out); else no(new Error(err.trim().split('\n').filter(Boolean).slice(-3).join(' ') || `${path.basename(cmd)} stopped (${code})`)); }); });
async function getUv() {
  const exe = path.join(DIR, 'tools', win ? 'uv.exe' : 'uv'); if (fs.existsSync(exe)) return exe;
  const [name, sum] = UV[process.platform], pack = path.join(DIR, 'tools', name); await download(`https://github.com/astral-sh/uv/releases/download/0.14.0/${name}`, pack);
  if (crypto.createHash('sha256').update(fs.readFileSync(pack)).digest('hex') !== sum) { fs.rmSync(pack, { force: true }); throw new Error('A download arrived damaged. Please try again.'); }
  await run('tar', ['-xf', pack, '-C', path.dirname(pack), ...(win ? [] : ['--strip-components=1'])]); fs.rmSync(pack, { force: true }); if (!fs.existsSync(exe)) throw new Error('The setup tool could not be unpacked.'); return exe;
}
async function getModel(onProgress) {
  const r = await webFetch(`https://huggingface.co/api/models/${REPO}/tree/main?recursive=true`); if (!r.ok) throw new Error(`The voice model could not be found (${r.status}).`);
  const files = (await r.json()).filter((f) => f.type === 'file' && /\.(json|safetensors|txt|model)$/.test(f.path) && !f.path.split('/').includes('..')), total = files.reduce((a, f) => a + f.size, 0); if (!files.some((f) => f.path.endsWith('.safetensors'))) throw new Error('The voice model is incomplete at its source.');
  let had = 0; for (const f of files) { await download(`https://huggingface.co/${REPO}/resolve/main/${f.path}`, path.join(MODEL, f.path), { minBytes: f.size, onProgress: (n) => onProgress((had + n) / total) }); had += f.size; onProgress(had / total); }
}
/** onProgress({ u, text }) ; safe to run again after an interruption */
export async function setupEmotion(onProgress = () => {}) {
  const no = obstacle(findCard(true)); if (no) throw problem(no); fs.mkdirSync(DIR, { recursive: true }); fs.rmSync(DONE, { force: true });
  const env = { UV_CACHE_DIR: path.join(DIR, 'cache'), UV_PYTHON_INSTALL_DIR: path.join(DIR, 'runtime'), UV_HTTP_TIMEOUT: '300', UV_NO_CONFIG: '1', VIRTUAL_ENV: '' };
  onProgress({ u: 0, text: 'Fetching the setup tool' }); const uv = await getUv(); onProgress({ u: 0.01, text: 'Fetching Python' }); await run(uv, ['venv', '--clear', '--python', '3.12', '--managed-python', path.join(DIR, 'python')], env);
  const text = 'Fetching the speech engine, the longest part', start = freeGB(DIR), watch = setInterval(() => onProgress({ u: 0.02 + 0.48 * Math.min(0.97, Math.max(0, (start - freeGB(DIR)) / 6.5)), text }), 1000); onProgress({ u: 0.02, text });
  try { await run(uv, ['pip', 'install', '--python', PYTHON, '--torch-backend=auto', ...PACKAGES], env); } finally { clearInterval(watch); }
  onProgress({ u: 0.5, text: 'Checking the graphics card' }); const seen = JSON.parse((await run(PYTHON, ['-I', SCRIPT, '--check', FINDER])).trim().split('\n').at(-1)); if (!seen.card) throw problem('The speech engine cannot use the graphics card. Update the NVIDIA driver, restart the computer and run the setup again.');
  await getModel((u) => onProgress({ u: 0.52 + 0.47 * u, text: 'Fetching the voice model (about 4.5 GB)' })); fs.rmSync(env.UV_CACHE_DIR, { recursive: true, force: true }); fs.writeFileSync(DONE, JSON.stringify({ edition: EDITION, ...seen })); onProgress({ u: 1, text: '' });
}

// ── talking to the narrator ──
let engine = null;
function start() {
  if (engine) return engine; const [cmd, ...args] = process.env.ELVARIS_EMOTION_CMD ? JSON.parse(process.env.ELVARIS_EMOTION_CMD) : [PYTHON, '-I', '-u', SCRIPT], p = spawn(cmd, args, { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }), open = new Map(); let n = 0, err = '';
  const over = (e) => { if (engine === me) engine = null; for (const q of open.values()) q.no(e); open.clear(); }; p.stderr.on('data', (d) => { err = (err + d).slice(-3000); }); p.stdin.on('error', () => {}); p.on('error', over); p.on('exit', () => over(new Error(`the voice engine stopped. ${err.trim().split('\n').at(-1) || ''}`.trim())));
  readline.createInterface({ input: p.stdout }).on('line', (l) => { let m; try { m = JSON.parse(l); } catch { return; } const q = open.get(m.id); if (!q) return; open.delete(m.id); if (m.ok) q.ok(m); else q.no(m.code === 'memory' ? problem('The graphics card ran out of memory. Close games, browsers and other programs that use it, then try again.') : m.code === 'card' ? problem('The graphics card is not available. Restart the computer, or update the NVIDIA driver.') : new Error(m.error)); });
  const me = { ask: (x) => new Promise((ok, no) => { const id = ++n; open.set(id, { ok, no }); p.stdin.write(`${JSON.stringify({ ...x, id })}\n`); }) }; me.loaded = me.ask({ type: 'load', model: MODEL, finder: FINDER }); me.loaded.catch(() => { p.kill(); if (engine === me) engine = null; }); return (engine = me);
}

// ── what is said, and how ──
/** a word as it is spoken, in capital letters, so it can be found in the recording: "40%" → FORTY PERCENT */
export function letters(word) {
  const w = word.replace(/[‘’]/g, "'").normalize('NFKD').replace(/[\u0300-\u036f]/g, ''), caps = (s) => s.toUpperCase().replace(/&/g, ' AND ').replace(/[^A-Z' ]+/g, ' ').replace(/(^|\s)'+|'+(?=\s|$)/g, '$1').replace(/\s+/g, ' ').trim(); if (!/\d/.test(w)) return caps(w);
  return caps(w.replace(/([$€£₹]?)(\d+(?:,\d{3})*(?:\.\d+)?)(st|nd|rd|th)?(%|°)?/g, (_, money, n, nth, unit) => { const d = n.replace(/,/g, ''), said = nth ? ordinal(d) : d.includes('.') ? decimal(d) : /^\d{4}$/.test(n) && !money ? year(d) : cardinal(d); return ` ${said.join(' ')} ${{ '%': 'percent', '°': 'degrees' }[unit] || ''} ${{ $: 'dollars', '€': 'euros', '£': 'pounds', '₹': 'rupees' }[money] || ''} `; }));
}
const LONG = 260;   // letters in one take: long enough to flow, short enough for 6 GB
/** words: [{ w, part, last }] in order; parts: [{ tone, pause }] → takes that each keep one tone: [{ words, tone, closed }]. A sentence is never cut by a tone: it takes the first one it meets */
export function takesOf(words, parts) {
  const sents = []; let cur = []; for (const w of words) { cur.push(w); const beat = w.last && parts[w.part].pause > 0; if (/[.!?…]["'”’)]*$/.test(w.w) || beat) { sents.push({ words: cur, closed: beat }); cur = []; } } if (cur.length) sents.push({ words: cur });
  const size = (ws) => ws.reduce((a, w) => a + w.w.length + 1, 0), out = []; for (const s of sents) {
    const tone = s.words.map((w) => parts[w.part].tone).find(Boolean) || ''; let rest = s.words; while (size(rest) > LONG * 1.6) { const half = Math.min(LONG, size(rest) / 2); let best = 0, near = Infinity, acc = 0; rest.forEach((w, i) => { acc += w.w.length + 1; const d = Math.abs(acc - half) + (/[,;:]$/.test(w.w) ? 0 : 200); if (i < rest.length - 1 && d < near) { near = d; best = i; } }); out.push({ words: rest.slice(0, best + 1), tone, closed: true, gap: 0.12 }); rest = rest.slice(best + 1); }
    const p = out.at(-1); if (p && !p.closed && p.tone === tone && size(p.words) + size(rest) <= LONG) { p.words = p.words.concat(rest); p.closed = s.closed; } else out.push({ words: rest, tone, closed: s.closed });
  } return out;
}
const stretch = (x, speed) => new Promise((ok, no) => { if (Math.abs(speed - 1) < 0.01) return ok(x); const raw = ['-f', 'f32le', '-ar', String(SR), '-ac', '1'], p = spawn(ffmpegPath(), ['-v', 'error', ...raw, '-i', 'pipe:0', '-af', `atempo=${speed}`, ...raw, 'pipe:1'], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }), b = []; p.stdout.on('data', (d) => b.push(d)); p.on('error', no); p.stdin.on('error', () => {}); p.on('close', (c) => { if (c) return no(new Error('the speed could not be changed')); const a = Buffer.concat(b); ok(new Float32Array(a.buffer.slice(a.byteOffset, a.byteOffset + (a.length & ~3)))); }); p.stdin.end(Buffer.from(x.buffer, x.byteOffset, x.byteLength)); });
const level = (x) => { let a = 0, n = 0; for (let i = 0; i < x.length; i += 3) { const v = x[i] * x[i]; if (v > 1e-5) { a += v; n++; } } return n ? Math.sqrt(a / n) : 0; };

/** the same job and the same answer as narrate() in kokoro.mjs; parts may carry a `tone` */
export async function narrateEmotion({ parts, voice, speed = 1, gap = 0.3, lead = 0.25, tail = 0.6, onProgress }) {
  if (!emotionReady()) throw problem('The emotional voice is not set up on this computer yet. Set it up under Settings, Voices, or choose another voice.');
  const speaker = voiceById(parseVoice(voice)[0].id).speaker; parts = parts.map((p) => ({ text: String(p.text || '').replace(/\s+/g, ' ').trim(), pause: Number(p.pause) || 0, tone: String(p.tone || '').trim() })); { let at = -1; parts.forEach((p, i) => { if (p.text) at = i; else if (at < 0) lead += p.pause; else parts[at].pause += p.pause; }); }
  const flat = []; parts.forEach((p, part) => { const ws = p.text ? p.text.split(' ') : []; ws.forEach((w, i) => flat.push({ w, heard: letters(w), part, last: i === ws.length - 1 })); });
  const takes = takesOf(flat, parts), me = start(), tmp = path.join(DIRS.cache, `take-${process.pid}.f32`); fs.mkdirSync(DIRS.cache, { recursive: true }); onProgress?.({ stage: 'load', u: 0 }); await me.loaded;
  try {
    for (const [i, t] of takes.entries()) {
      const text = t.words.map((w) => w.w).join(' '), guess = Math.max(1, text.length / 14); let best = null;
      for (let go = 0; go < 3; go++) { const limit = 4 + guess * 2.4, r = await me.ask({ type: 'say', text, tone: t.tone, speaker, seed: 1000 + i * 7 + go * 101, limit, words: t.words.map((w) => w.heard), out: tmp }), ran = r.seconds > limit - 0.2, cut = r.seconds < guess * 0.3, bad = (ran ? 4 : 0) + (cut ? 4 : 0) + (r.sure ? 0 : 1); if (!best || bad < best.bad) { const b = fs.readFileSync(tmp); best = { bad, times: r.times, x: new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)) }; } if (!best.bad || (go && best.bad < 4)) break; }   // a take that rambles, or that the word finder does not recognise, is spoken again
      const ok = best.times.filter(Boolean), a = ok.length ? Math.max(0, ok[0][0] - 0.1) : 0, z = ok.length ? Math.min(best.x.length / SR, ok.at(-1)[1] + 0.22) : best.x.length / SR; t.x = await stretch(best.x.slice(Math.round(a * SR), Math.round(z * SR)), speed); t.times = best.times.map((q) => q && [(q[0] - a) / speed, (q[1] - a) / speed]); onProgress?.((i + 1) / takes.length);
    }
  } finally { fs.rmSync(tmp, { force: true }); }
  // a whisper stays quieter than a shout, but both can be heard over the music
  const loud = takes.map((t) => level(t.x)), mid = [...loud].sort((a, b) => a - b)[loud.length >> 1] || 1; takes.forEach((t, i) => { let g = loud[i] ? Math.min(2.2, Math.max(0.6, (mid / loud[i]) ** 0.6)) : 1, top = 0; for (const v of t.x) top = Math.max(top, Math.abs(v)); if (top * g > 0.98) g = 0.98 / top; const fi = Math.min(t.x.length, 240), fo = Math.min(t.x.length, 1900), n = t.x.length; for (let j = 0; j < n; j++) t.x[j] *= g * Math.min(1, j / fi, (n - 1 - j) / fo); });
  const out = [new Float32Array(Math.round(lead * SR))], words = []; let at = lead; takes.forEach((t, i) => { t.words.forEach((w, j) => { const q = t.times[j], prev = words.at(-1), s = q ? at + q[0] : prev ? prev.e : at; words.push({ w: w.w, part: w.part, s: Math.max(prev ? prev.s : 0, s - 0.04), e: q ? at + q[1] : s + 0.05 }); }); out.push(t.x); at += t.x.length / SR; const end = t.words.at(-1), g = i === takes.length - 1 ? tail : (t.gap ?? gap * (/[?!]["'”’)]*$/.test(end.w) ? 1.15 : /…["'”’)]*$/.test(end.w) ? 1.4 : 1)) + (end.last ? parts[end.part].pause : 0), hush = new Float32Array(Math.max(0, Math.round(g * SR))); out.push(hush); at += hush.length / SR; });
  const samples = new Float32Array(out.reduce((a, b) => a + b.length, 0)); let o = 0; for (const b of out) { samples.set(b, o); o += b.length; } for (const w of words) { w.s = +w.s.toFixed(3); w.e = +w.e.toFixed(3); } return { samples, duration: samples.length / SR, words, lang: 'en-us' };
}
