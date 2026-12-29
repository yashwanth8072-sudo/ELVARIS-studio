// Everything the studio remembers, as plain JSON files in ELVARIS/data. Writes are atomic, so a power cut cannot damage a file.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DIRS, desktopDir, ensureDirs } from './paths.mjs';

const nap = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
export function writeJSON(file, value, { secret = false } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true }); const tmp = `${file}.${process.pid}.${crypto.randomBytes(3).toString('hex')}.tmp`; fs.writeFileSync(tmp, JSON.stringify(value, null, 1), secret ? { mode: 0o600 } : undefined);
  for (let i = 0; ; i++) { try { fs.renameSync(tmp, file); return; } catch (e) { if (i > 8 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) { fs.rmSync(tmp, { force: true }); throw e; } nap(40 * (i + 1)); } }   // virus scanners on Windows hold files for a moment
}
export function readJSON(file, fallback = null) { let t; try { t = fs.readFileSync(file, 'utf8'); } catch { return fallback; } try { return JSON.parse(t); } catch { try { fs.renameSync(file, `${file}.damaged-${Date.now()}`); } catch { /* leave it */ } return fallback; } }
export const uid = (p = '') => p + crypto.randomBytes(4).toString('hex');
export const hash = (v) => crypto.createHash('sha1').update(typeof v === 'string' ? v : JSON.stringify(v)).digest('hex').slice(0, 14);
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const F = (n) => path.join(DIRS.data, n);

// ── settings and keys ────────────────────────────────────────────────────────────────────────────────────────────────
export const SETTINGS = { provider: 'claude', claudeModel: '', claudePath: '', apiModel: 'claude-opus-5-6', otherUrl: '', otherModel: '', effort: 'medium', power: 'normal', output: '', voiceModel: 'best', notify: true, theme: 'bright', welcomed: false, paces: {} };
let settings; export function getSettings() { return (settings ||= { ...SETTINGS, ...readJSON(F('settings.json'), {}) }); }
export function saveSettings(patch) { const s = getSettings(), ok = { provider: (v) => ['claude', 'api', 'other', 'none'].includes(v), effort: (v) => ['low', 'medium', 'high', 'xhigh'].includes(v), power: (v) => ['gentle', 'normal', 'full'].includes(v), voiceModel: (v) => ['best', 'light'].includes(v), theme: (v) => ['bright', 'dark'].includes(v), notify: (v) => typeof v === 'boolean', welcomed: (v) => typeof v === 'boolean', paces: (v) => v && typeof v === 'object' }; for (const [k, v] of Object.entries(patch || {})) if (k in SETTINGS && (ok[k] ? ok[k](v) : typeof v === 'string' && v.length < 600)) s[k] = typeof v === 'string' ? v.trim() : v; writeJSON(F('settings.json'), s); return s; }
const SECRET = ['anthropic', 'other']; export const getSecrets = () => readJSON(F('secrets.json'), {});
export function saveSecret(name, value) { if (!SECRET.includes(name)) throw new Error('Unknown key'); const s = getSecrets(); if (value) s[name] = String(value).trim(); else delete s[name]; writeJSON(F('secrets.json'), s, { secret: true }); try { fs.chmodSync(F('secrets.json'), 0o600); } catch { /* Windows */ } }
export const hasSecrets = () => { const s = getSecrets(); return Object.fromEntries(SECRET.map((k) => [k, !!s[k]])); };
/** where finished videos go */
export const outputDir = () => getSettings().output || path.join(desktopDir(), 'ELVARIS Videos');

// ── channels ─────────────────────────────────────────────────────────────────────────────────────────────────────────
export const PLAN = { on: false, mode: 'ask', shorts: 1, longs: 0, start: '09:00', days: [0, 1, 2, 3, 4, 5, 6], themes: '' };
export const WATERMARK = { kind: 'text', text: '', style: 'pill', pos: 'tr', size: 1, opacity: 0.75, color: '#ffffff', font: '', motion: 'still' };
let channels; export function getChannels() { return (channels ||= readJSON(F('channels.json'), [])); }
export const getChannel = (id) => getChannels().find((c) => c.id === id) || null;
export function saveChannels() { writeJSON(F('channels.json'), getChannels()); }

// ── topic bank ───────────────────────────────────────────────────────────────────────────────────────────────────────
let bank; export function getBank() { return (bank ||= readJSON(F('topics.json'), [])); }
export function saveBank() { writeJSON(F('topics.json'), getBank()); }

// ── videos ───────────────────────────────────────────────────────────────────────────────────────────────────────────
export const jobDir = (id) => path.join(DIRS.jobs, id);
const safeId = (id) => /^[\w-]{6,60}$/.test(String(id));
export const loadJobs = () => { ensureDirs(); return fs.readdirSync(DIRS.jobs, { withFileTypes: true }).filter((d) => d.isDirectory() && safeId(d.name)).map((d) => readJSON(path.join(DIRS.jobs, d.name, 'job.json'))).filter((j) => j && j.id).sort((a, b) => a.createdAt - b.createdAt); };
export const saveJob = (job) => { const { stage, ...keep } = job; writeJSON(path.join(jobDir(job.id), 'job.json'), keep); };
export const loadScript = (id) => (safeId(id) ? readJSON(path.join(jobDir(id), 'script.json')) : null);
export function saveScript(id, script, { keep = true } = {}) { const f = path.join(jobDir(id), 'script.json'), h = path.join(jobDir(id), 'history.json'); if (keep && fs.existsSync(f)) { const old = readJSON(f), list = readJSON(h, []); list.push({ at: Date.now(), script: old }); writeJSON(h, list.slice(-20)); } writeJSON(f, script); }
export function undoScript(id) { const h = path.join(jobDir(id), 'history.json'), list = readJSON(h, []); const last = list.pop(); if (!last) return null; writeJSON(h, list); writeJSON(path.join(jobDir(id), 'script.json'), last.script); return last.script; }
export const historySize = (id) => readJSON(path.join(jobDir(id), 'history.json'), []).length;
export function freeGB(dir) { try { const s = fs.statfsSync(fs.existsSync(dir) ? dir : DIRS.home); return (s.bavail * s.bsize) / 2 ** 30; } catch { return 999; } }
