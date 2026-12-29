#!/usr/bin/env node
// ELVARIS studio from the command line. `elvaris` opens the studio; the other commands do the same work without the window.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const ME = fileURLToPath(import.meta.url), argv = process.argv.slice(2), [major, minor] = process.versions.node.split('.').map(Number);
if (major < 20 || (major === 20 && minor < 9)) { console.error(`ELVARIS studio needs Node 20.9 or newer; this is ${process.version}. Run the installer again, or get Node from https://nodejs.org`); process.exit(1); }
// behind a company proxy Node only uses it when asked at the start
if ((process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY) && !process.env.NODE_USE_ENV_PROXY) { const r = spawnSync(process.execPath, [ME, ...argv], { stdio: 'inherit', env: { ...process.env, NODE_USE_ENV_PROXY: '1', NODE_NO_WARNINGS: '1' }, windowsHide: true }); process.exit(r.status ?? 1); }

const { DIRS, ensureDirs, HOME } = await import('../server/paths.mjs');
const flags = {}, words = []; for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (!a.startsWith('--')) { words.push(a); continue; } const [k, ...v] = a.slice(2).split('='); const solo = ['auto', 'steps', 'long', 'short', 'json', 'no-open', 'background', 'quick', 'video', 'help', 'fresh', 'no-wait', 'on', 'off', 'emotion', 'no-research', 'from-window'].includes(k); flags[k] = v.length ? v.join('=') : solo ? true : argv[++i] ?? true; }
const tty0 = process.stdout.isTTY, cmd = (words.shift() || (flags.help ? 'help' : tty0 ? 'start' : 'open')).toLowerCase(), rest = words.join(' ').trim(), tty = process.stdout.isTTY, dim = (s) => (tty ? `\x1b[2m${s}\x1b[0m` : s), bold = (s) => (tty ? `\x1b[1m${s}\x1b[0m` : s), clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const die = (m) => { console.error(m); process.exit(1); };

// ── the running studio ──
async function running() { try { const r = JSON.parse(fs.readFileSync(path.join(DIRS.data, 'running.json'), 'utf8')), a = await fetch(`http://127.0.0.1:${r.port}/api/hello`, { signal: AbortSignal.timeout(2500) }); const h = await a.json(); return h.app === 'ELVARIS studio' ? { ...r, url: `http://127.0.0.1:${r.port}/` } : null; } catch { return null; } }
async function connect() { const r = await running(); if (r) return r; ensureDirs(); const log = fs.openSync(path.join(DIRS.data, 'studio.log'), 'a'), c = spawn(process.execPath, [ME, 'start', '--no-open', '--background'], { detached: true, stdio: ['ignore', log, log], windowsHide: true }); c.unref(); for (let i = 0; i < 80; i++) { await new Promise((ok) => setTimeout(ok, 250)); const x = await running(); if (x) return x; } die(`The studio did not start. Details are in ${path.join(DIRS.data, 'studio.log')}`); }
let base = ''; async function api(p, body) { if (!base) base = (await connect()).url.replace(/\/$/, ''); const r = await fetch(base + p, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json', 'x-elvaris': '1' }, body: JSON.stringify(body) }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `The studio answered ${r.status}.`); return j; }

/** open the studio in a window of its own: Chrome or Edge without the browser frame, otherwise the usual browser */
export function findBrowser() {
  const env = process.env, list = process.platform === 'win32' ? [env['ProgramFiles'], env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean).flatMap((d) => [path.join(d, 'Google/Chrome/Application/chrome.exe'), path.join(d, 'Microsoft/Edge/Application/msedge.exe'), path.join(d, 'BraveSoftware/Brave-Browser/Application/brave.exe')]).sort((a, b) => /brave/.test(a) - /brave/.test(b) || /edge/i.test(a) - /edge/i.test(b))
    : process.platform === 'darwin' ? ['Google Chrome', 'Microsoft Edge', 'Brave Browser', 'Chromium'].flatMap((n) => [`/Applications/${n}.app/Contents/MacOS/${n}`, path.join(env.HOME || '', `Applications/${n}.app/Contents/MacOS/${n}`)])
      : (env.PATH || '').split(':').flatMap((d) => ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser'].map((n) => path.join(d, n))); return list.find((f) => fs.existsSync(f)) || null;
}
async function openWindow(url) {
  const b = findBrowser(); if (b) { const p = spawn(b, [`--app=${url}`, `--user-data-dir=${path.join(DIRS.data, 'window')}`, '--no-first-run', '--no-default-browser-check', '--window-size=1440,920', '--autoplay-policy=no-user-gesture-required'], { detached: true, stdio: 'ignore' }); const ok = await new Promise((y) => { p.on('error', () => y(false)); p.on('spawn', () => y(true)); }); if (ok) { p.unref(); return true; } }
  const { openOutside } = await import('../server/server.mjs'); return openOutside(url);
}

// ── watching a video being made ──
const LABEL = { writing: 'Writing the script', 'review-script': 'Script is waiting for your yes', voicing: 'Recording the voice', building: 'Mixing the sound', 'review-voice': 'Voice is waiting for your yes', 'review-cast': 'Characters are waiting for your yes', 'review-frames': 'Frames are waiting for your yes', 'review-video': 'Preview is waiting for your yes', 'review-final': 'Finished video is waiting for your yes', rendering: 'Drawing the video', finishing: 'Final check', saving: 'Saving', done: 'Finished', failed: 'Failed', cancelled: 'Stopped' };
const ASK = { 'review-voice': ['The voice is recorded', 'Is the voice OK?'], 'review-cast': ['The characters and pictures are chosen', 'Are they OK?'], 'review-frames': ['The frames are ready', 'Are the frames OK? A yes draws the video.'], 'review-video': ['The preview is ready', 'Make the final video?'], 'review-final': ['The video is made', 'Save it on the Desktop?'] };
/** which drawings appear, and in which lines */
const castOut = (j) => { const m = new Map(); (j.script?.scenes || []).forEach((s, i) => { for (const n of new Set((s.visual?.items || []).map((x) => x.icon).filter(Boolean))) m.set(n, [...(m.get(n) || []), i + 1]); }); return [...m].sort((a, b) => b[1].length - a[1].length).map(([n, L]) => `  ${n.padEnd(28)} ${dim(`line ${L.join(', ')}`)}`).join('\n'); };
const scriptOut = (j) => { const s = j.script; if (!s) return ''; return [`${bold(s.meta.title)}`, dim(`${j.styleTitle} · ${j.format === 'long' ? 'long video' : 'Short'} · about ${clock(s.seconds)} · ${s.words} words · voice ${j.final.voice} · look ${j.final.look}`), '', ...s.scenes.map((x, i) => `${String(i + 1).padStart(3)}  ${x.say || `[chapter: ${x.visual?.title || ''}]`}${x.feeling && /^nt_/.test(j.final.voice) ? dim(`  (${x.feeling})`) : ''}`), '', s.meta.description, '', s.meta.hashtags.map((h) => `#${h}`).join(' '), s.sources?.length ? `\nSources:\n${s.sources.map((x) => `  ${x.title} ${x.url}`).join('\n')}` : ''].join('\n'); };
async function follow(id, { until = ['done', 'failed', 'cancelled', 'review-script', ...Object.keys(ASK)] } = {}) {
  let last = '', shown = 0; for (;;) { const j = await api(`/api/jobs/${id}`), st = j.stage, line = j.wait ? `Waiting: ${j.wait.message} Next try at ${new Date(j.wait.until).toLocaleTimeString()}` : `${st?.name || LABEL[j.status]}${st?.detail ? ` · ${st.detail}` : ''}`; const pct = st?.u ? ` ${Math.round(st.u * 100)} %${st.eta > 3 ? ` · about ${clock(st.eta)} left` : ''}` : ''; if (until.includes(j.status) && !j.live) { if (tty && shown) process.stdout.write('\r\x1b[2K'); return j; } if (!flags.json) { if (tty) { process.stdout.write(`\r\x1b[2K  ${line}${pct}`.slice(0, (process.stdout.columns || 100) + 8)); shown = 1; } else if (line.split(' · ')[0] !== last) { last = line.split(' · ')[0]; console.log(`  ${line}`); } } await new Promise((ok) => setTimeout(ok, 700)); }
}
const result = (j) => { if (flags.json) return console.log(JSON.stringify(j, null, 2)); if (j.status === 'done') console.log(`${bold('Finished:')} ${j.title}\n  Video        ${j.result.file}\n  Everything   ${j.result.folder}`); else if (j.status === 'failed') { console.log(`${bold('Failed:')} ${j.error?.message || ''}`); process.exitCode = 1; } else if (j.status === 'cancelled') console.log('Stopped.'); else console.log(`${LABEL[j.status]}.  id: ${j.id}`); };
/** ask for a yes in the terminal, the same questions the window asks */
async function guided(id) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); try { for (;;) { const j = await follow(id); if (['done', 'failed', 'cancelled'].includes(j.status)) return result(j); if (j.status === 'review-script') { console.log(`\n${scriptOut(j)}\n`); const a = (await rl.question('Is this script OK?  yes / auto (yes, and finish without asking again) / stop, or write what to change: ')).trim(); if (/^(y|yes|ok|okay)$/i.test(a)) await api(`/api/jobs/${id}/approve`, {}); else if (/^auto$/i.test(a)) await api(`/api/jobs/${id}/approve`, { auto: true }); else if (/^(n|no|stop|quit)$/i.test(a)) { await api(`/api/jobs/${id}/cancel`, {}); return console.log('Stopped.'); } else if (a) await api(`/api/jobs/${id}/rewrite`, { notes: a }); }
      else { const [say, q] = ASK[j.status], cast = j.status === 'review-cast'; if (cast) console.log(`\n${castOut(j)}`); console.log(`\n${say}: open ${base}/#/video/${id} to see it, hear it or change it.`); const a = (await rl.question(`${q}  yes / stop${cast ? ', or write what to change' : ''}: `)).trim(); if (/^(y|yes|ok|okay)$/i.test(a)) await api(`/api/jobs/${id}/approve`, {}); else if (/^(n|no|stop|quit)$/i.test(a)) { await api(`/api/jobs/${id}/cancel`, {}); return console.log('Stopped.'); } else if (a && cast) await api(`/api/jobs/${id}/pictures`, { request: a }); } } } finally { rl.close(); }
}
const pickChannel = async () => { const L = (await api('/api/state')).channels, want = String(flags.channel || '').toLowerCase(); if (!L.length) { const name = flags.channel || 'My Channel'; return api('/api/channels', { name }); } if (!want) return L[0]; return L.find((c) => c.id === flags.channel || c.name.toLowerCase() === want) || L.find((c) => c.name.toLowerCase().includes(want)) || die(`There is no channel called "${flags.channel}". You have: ${L.map((c) => c.name).join(', ')}`); };
const theId = async () => { const L = await api('/api/jobs'), w = words[0]; if (!w || w === 'last') return L[0]?.id || die('There are no videos yet.'); return L.find((j) => j.id === w || j.id.endsWith(w))?.id || die(`There is no video "${w}".`); };

const COMMANDS = {
  async start() {
    const r = await running(); if (r) { if (!flags['no-open']) await openWindow(r.url); return console.log(`ELVARIS studio is already running at ${r.url}`); }
    ensureDirs(); const { startServer } = await import('../server/server.mjs'), s = await startServer({ port: Number(flags.port) || 4747, idle: flags.background || flags['from-window'] ? 10 : 0 }); if (!flags['no-open']) await openWindow(s.url); if (tty) console.log(dim('Keep this window open while you work. Press Ctrl+C to stop the studio.')); const bye = async () => { await s.close(); process.exit(0); }; process.on('SIGINT', bye); process.on('SIGTERM', bye); if (process.platform !== 'win32') process.on('SIGHUP', bye);
  },
  async stop() { const r = await running(); if (!r) return console.log('The studio is not running.'); await api('/api/quit', {}); console.log('The studio has stopped. Unfinished videos continue the next time it starts.'); },
  async make() {
    let own = ''; if (flags.script) own = fs.readFileSync(flags.script === '-' ? 0 : path.resolve(flags.script), 'utf8'); if (!rest && !own) die('Say what the video is about: elvaris make "What if the Moon disappeared"'); const c = await pickChannel(), O = { format: flags.long ? 'long' : flags.short ? 'short' : c.options.format }; if (flags.seconds) O.seconds = Number(flags.seconds); else if (flags.minutes) O.seconds = Number(flags.minutes) * 60; else if (O.format !== c.options.format) O.seconds = O.format === 'long' ? c.longSeconds || 480 : 45;
    for (const k of ['look', 'voice', 'music', 'effects', 'transitions', 'pace', 'lang', 'res', 'quality']) if (flags[k]) O[k] = flags[k]; if (flags.fps) O.fps = Number(flags.fps); if (flags.captions) O.captions = { style: flags.captions }; if (flags['no-research']) O.research = false;
    const j = await api('/api/jobs', { channelId: c.id, topic: rest, own, style: flags.style || '', notes: flags.notes || '', mode: flags.auto ? 'auto' : flags.steps ? 'steps' : 'ask', options: O, origin: 'cli' }); if (!flags.json) console.log(`${bold(c.name)}: ${j.topic}  ${dim(`(${j.id})`)}`); if (flags['no-wait']) return result(j); if (flags.auto) return result(await follow(j.id, { until: ['done', 'failed', 'cancelled'] })); if (tty && !flags.json) return guided(j.id); const r = await follow(j.id); if (flags.json) return result(r); console.log(`\n${scriptOut(r)}\n`); result(r);
  },
  async list() { const L = await api('/api/jobs'); if (flags.json) return console.log(JSON.stringify(L, null, 2)); if (!L.length) return console.log('No videos yet. Start one with: elvaris make "your topic"'); for (const j of L.slice(0, Number(flags.count) || 25)) console.log(`${j.id.slice(-5)}  ${(LABEL[j.status] || j.status).padEnd(32)} ${j.title}  ${dim(j.channelName)}`); },
  async show() { const j = await api(`/api/jobs/${await theId()}`); if (flags.json) return console.log(JSON.stringify(j, null, 2)); console.log(`${LABEL[j.status]}${j.error ? `: ${j.error.message}` : ''}\n\n${scriptOut(j)}`); if (j.result) console.log(`\n${j.result.folder}`); },
  async wait() { result(await follow(await theId(), flags.auto ? { until: ['done', 'failed', 'cancelled'] } : {})); },
  async approve() { const id = await theId(); await api(`/api/jobs/${id}/approve`, { auto: !!flags.auto }); if (flags['no-wait']) return console.log('Approved.'); result(await follow(id, flags.auto ? { until: ['done', 'failed', 'cancelled'] } : {})); },
  async rewrite() { const id = await theId(), notes = words.slice(1).join(' '); if (!notes && !flags.fresh) die('Say what to change: elvaris rewrite <id> "make the opening shorter"'); await api(`/api/jobs/${id}/rewrite`, { notes, fresh: !!flags.fresh, style: flags.style || '' }); const j = await follow(id); if (flags.json) return result(j); console.log(`\n${scriptOut(j)}\n`); result(j); },
  async pictures() { const id = await theId(), request = words.slice(1).join(' '); if (!request) die('Say what to change: elvaris pictures <id> "make the hero a fox"'); await api(`/api/jobs/${id}/pictures`, { request }); const j = await follow(id); if (flags.json) return result(j); console.log(castOut(j)); result(j); },
  async back() { result(await api(`/api/jobs/${await theId()}/back`, { step: words[1] || '' })); },
  async cancel() { result(await api(`/api/jobs/${await theId()}/cancel`, {})); }, async retry() { const id = await theId(); await api(`/api/jobs/${id}/retry`, {}); result(await follow(id)); },
  async ideas() { const c = await pickChannel(), L = await api('/api/topics/find', { channelId: c.id, format: flags.long ? 'long' : 'short', count: Number(flags.count) || 8, style: flags.style || '', theme: rest, keep: false }); if (flags.json) return console.log(JSON.stringify(L, null, 2)); L.forEach((t, i) => console.log(`${String(i + 1).padStart(2)}. ${bold(t.title)}\n    ${t.angle}`)); },
  async plan() { const c = flags.channel || flags.shorts || flags.longs || flags.on || flags.off ? await pickChannel() : null; if (c && (flags.shorts !== undefined || flags.longs !== undefined || flags.on || flags.off || flags.mode || flags.start)) { const p = { ...c.plan }; if (flags.shorts !== undefined) p.shorts = Number(flags.shorts); if (flags.longs !== undefined) p.longs = Number(flags.longs); if (flags.start) p.start = flags.start; if (flags.mode) p.mode = flags.mode; if (flags.on) p.on = true; if (flags.off) p.on = false; await api(`/api/channels/${c.id}`, { plan: p }); } const L = await api('/api/plan'); if (flags.json) return console.log(JSON.stringify(L, null, 2)); for (const p of L) console.log(`${bold(p.name)}: ${p.on ? `on, ${{ auto: 'autopilot', steps: 'asks at every step' }[p.mode] || 'asks first'}, from ${p.start}` : 'off'} · Shorts ${p.done.short}/${p.target.short} · long ${p.done.long}/${p.target.long} · ${p.waiting} waiting for you · ${p.topics} topics in the bank${p.message ? `\n  ${p.message}` : ''}`); },
  async styles() { const { skills } = await api('/api/state'); if (flags.json) return console.log(JSON.stringify(skills, null, 2)); for (const s of skills) console.log(`${s.id.padEnd(20)} ${s.title.padEnd(20)} ${dim(`${s.formats.join('+')}${s.own ? ' · yours' : ''}`)}\n    ${s.description}`); },
  async voices() { const { choices } = await api('/api/state'); if (flags.json) return console.log(JSON.stringify(choices.voices, null, 2)); for (const v of choices.voices) console.log(`${v.id.padEnd(14)} ${String(v.name).padEnd(12)} ${dim(`${v.lang} · ${v.feel || ''}`)}`); },
  async options() { const { choices } = await api('/api/state'); console.log(JSON.stringify(choices, null, 2)); },
  async setup() { ensureDirs(); const { doctor, getVoices, getEmotion } = await import('../server/doctor.mjs'); await getVoices(flags.quick ? 'light' : flags.model); if (flags.emotion) await getEmotion(); process.exit(await doctor({ video: flags.video }) ? 0 : 1); },   // the voice helper would keep it open
  async doctor() { ensureDirs(); const { doctor } = await import('../server/doctor.mjs'), ok = await doctor({ video: flags.video }); process.exit(ok ? 0 : 1); },
  help() { console.log(`${bold('ELVARIS studio')}

  elvaris                            open the studio
  elvaris make "topic"               make a video; asks you about the script and the preview
      --auto                         autopilot: no questions, straight to the finished video
      --steps                        asks at every step: script, voice, characters, frames, finished video
      --long  --seconds 60  --minutes 8      kind and length
      --style true-story  --channel "Name"  --look noir  --voice am_michael  --captions pop  --music dark
      --notes "..."  --script my-script.txt  use your own words
  elvaris ideas ["theme"]            topic ideas in a style           --style  --long  --count 8
  elvaris list | show | wait <id>    what is going on
  elvaris approve <id> [--auto]      yes to whatever is waiting
  elvaris rewrite <id> "change ..."  ask the writer for changes       --fresh for a new script
  elvaris pictures <id> "change ..." other characters or pictures, same words
  elvaris back <id> script|voice|cast|frames   step by step: return to an earlier step
  elvaris cancel | retry <id>
  elvaris plan --channel "Name" --shorts 3 --longs 1 --mode auto --on      videos per day
  elvaris styles | voices | options  what you can choose from         --json for programs
  elvaris setup | doctor [--video]   download the voices, check this computer (and make a test video)
      --emotion                      with setup: add the emotional voice (asks for a Hugging Face token)
  elvaris stop

Your files: ${HOME}`); },
};
COMMANDS.open = async () => { const r = await connect(); await openWindow(r.url); };   // what the icon on the Desktop does COMMANDS['--help'] = COMMANDS.help; COMMANDS.skills = COMMANDS.styles;
if (!COMMANDS[cmd]) { console.error(`Unknown command "${cmd}".`); COMMANDS.help(); process.exitCode = 1; } else try { await COMMANDS[cmd](); } catch (e) { console.error(e.message); process.exitCode = 1; }
