// What the window knows, how it talks to the studio, and how it hears about changes.
export const S = { ready: false, offline: false, data: null, route: { view: 'home', id: '' }, channelId: localStorage.getItem('elvaris.channel') || '', toasts: [], dialog: null, menu: '', make: null, video: null, plan: {}, channels: {}, styles: {}, settings: {} };
let redraw = () => {}; export const draw = () => redraw(); export const setDraw = (f) => { redraw = f; };
export class ApiError extends Error {}
async function call(path, init) { let r; try { r = await fetch(path, init); } catch { throw new ApiError('The studio is not answering. Is it still running?'); } const j = await r.json().catch(() => ({})); if (!r.ok) throw new ApiError(j.error || `The studio answered ${r.status}.`); return j; }
export const get = (path) => call(path), post = (path, body = {}) => call(path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-elvaris': '1' }, body: JSON.stringify(body) }), upload = (path, file) => call(path, { method: 'POST', headers: { 'x-elvaris': '1', 'x-file-name': encodeURIComponent(file.name || 'file') }, body: file });
/** run something the owner asked for; a problem is shown, not swallowed */
export async function act(fn, done) { try { const r = await fn(); if (done) toast(done); return r; } catch (e) { if (!(e instanceof ApiError)) console.error(e); toast(e.message, 'bad'); return undefined; } finally { draw(); } }
export function toast(text, kind = 'ok', action = null) { const t = { id: Math.random(), text, kind, action }; S.toasts = [...S.toasts.filter((x) => x.text !== text), t].slice(-4); draw(); setTimeout(() => { S.toasts = S.toasts.filter((x) => x !== t); draw(); }, kind === 'bad' ? 9000 : action ? 8000 : 3800); }
export const ask = (o) => new Promise((ok) => { S.dialog = { ...o, answer: (v) => { S.dialog = null; draw(); ok(v); } }; draw(); });
export const channel = () => S.data?.channels.find((c) => c.id === S.channelId) || S.data?.channels[0] || null, channelOf = (id) => S.data?.channels.find((c) => c.id === id), skill = (id) => S.data?.skills.find((s) => s.id === id), nameOf = (list, id) => (S.data?.choices[list] || []).find((x) => x.id === id)?.name || id;
export function pickChannel(id) { S.channelId = id; localStorage.setItem('elvaris.channel', id); S.make = null; draw(); }
export const go = (path) => { if (location.hash !== `#/${path}`) location.hash = `#/${path}`; else draw(); };
export function readRoute() { const [view, id = ''] = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/'); S.route = { view: view || 'home', id }; S.menu = ''; }

const hear = {}; export const on = (type, fn) => { (hear[type] ||= []).push(fn); }; const tell = (type, x) => (hear[type] || []).forEach((f) => f(x));
export async function start() {
  S.data = await get('/api/state'); window.setTheme(S.data.settings.theme); S.ready = true; if (!channelOf(S.channelId) && S.data.channels[0]) S.channelId = S.data.channels[0].id; const es = new EventSource('/api/events'); let was = true;
  es.onopen = async () => { if (!was) { S.data = await get('/api/state').catch(() => S.data); tell('back'); } was = true; S.offline = false; draw(); }; es.onerror = () => { was = false; S.offline = true; draw(); };
  const D = (type, fn) => es.addEventListener(type, (e) => { const x = JSON.parse(e.data); fn(x); tell(type, x); draw(); });
  D('job', (j) => { const L = S.data.jobs, i = L.findIndex((x) => x.id === j.id); if (i >= 0) L[i] = j; else L.unshift(j); }); D('gone', ({ id }) => { S.data.jobs = S.data.jobs.filter((j) => j.id !== id); }); D('channels', (c) => { S.data.channels = c; if (!channelOf(S.channelId)) S.channelId = c[0]?.id || ''; }); D('skills', (s) => { S.data.skills = s; }); D('settings', (s) => { Object.assign(S.data, s); window.setTheme(S.data.settings.theme); }); D('plan', (p) => { S.data.plan = p; }); D('voice', (v) => { S.data.voice = v; }); D('emotion', (e) => { S.data.emotion = e; }); D('media', (m) => { S.data.media = m; }); D('music', (m) => { S.data.music = m; }); D('ask', () => {}); D('done', () => {}); D('failed', () => {}); D('topics', async () => { S.data.topics = (await get('/api/state').catch(() => S.data)).topics; draw(); });
}
// ── words and numbers ──
export const clock = (s) => { s = Math.max(0, Math.round(s || 0)); const m = Math.floor(s / 60); return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`; };
export const lengthOf = (s) => { s = Math.round(s); if (s < 90) return `${s} seconds`; const m = s / 60; return Number.isInteger(m) ? `${m} minutes` : s < 180 ? `${Math.floor(m)} min ${s % 60} s` : `${Math.round(m * 2) / 2} minutes`; };
export const size = (b) => (b > 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b > 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
export const when = (t) => { const d = new Date(t), n = new Date(), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), diff = Math.round((day(n) - day(d)) / 864e5), time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); return diff === 0 ? `Today ${time}` : diff === 1 ? `Yesterday ${time}` : d.toLocaleDateString([], { day: 'numeric', month: 'short', ...(d.getFullYear() !== n.getFullYear() ? { year: 'numeric' } : {}) }); };
export const wait = (ms) => { let t; return (fn) => { clearTimeout(t); t = setTimeout(fn, ms); }; };
export async function copy(text, what = 'Copied') { try { await navigator.clipboard.writeText(text); } catch { const a = document.createElement('textarea'); a.value = text; document.body.append(a); a.select(); document.execCommand('copy'); a.remove(); } toast(what); }
