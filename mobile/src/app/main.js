// The phone's window, laid out like ui/app.js: the bar on top, the menu and the videos on the left, the current view, and the video being made at the bottom.
import { app, h } from '../../../ui/lib/dom.js';
import { S, act, channel, clock, draw, go, on, pickChannel, post, readRoute, setDraw, start, toast } from '../../../ui/lib/store.js';
import { Btn, Icon, Mark, Progress, Tally, statusLine, stopAll } from '../../../ui/lib/controls.js';
import { Square } from '../../../ui/lib/covers.js';
import { STOP } from '../../../ui/views/stops.js';
import { Home } from '../../../ui/views/home.js';
import { Make, begin } from '../../../ui/views/make.js';
import { Videos } from '../../../ui/views/videos.js';
import { Video, leaveVideo } from '../../../ui/views/video.js';
import { Plan } from '../../../ui/views/plan.js';
import { Channels } from '../../../ui/views/channels.js';
import { Styles } from '../../../ui/views/styles.js';
import { Settings } from './settings.js';
import { Welcome } from './welcome.js';
import { boot, local } from '../local/api.js';
import { buzz, inApp, stayAwake } from '../local/device.js';

window.elvarisLocal = local;
const VIEWS = { home: Home, make: Make, videos: Videos, video: Video, plan: Plan, channels: Channels, styles: Styles, settings: Settings };
/** where "back" leads from here */
const up = (r) => (r.view === 'video' ? 'videos' : ['channels', 'styles'].includes(r.view) && r.id ? r.view : '');
const working = () => S.data.jobs.filter((j) => j.live).sort((a, b) => (b.stage?.u || 0) - (a.stage?.u || 0)), upright = () => innerWidth < 640;

/** the bar on top. The bell and Settings are here only where the menu has its short form (wide tablets); otherwise the menu has them */
function Top() {
  const d = S.data, c = channel(), v = S.route.view, asks = d.jobs.filter((j) => j.status.startsWith('review')), open = S.menu === 'channels', start = (e) => { e.preventDefault(); const f = e.target, topic = new FormData(f).get('topic').trim(); f.reset(); document.activeElement?.blur(); if (topic) begin({ topic }); else go('make'); };
  return h('header', { class: 'top', key: 'top' }, h('a', { class: 'brand', href: '#/home', 'aria-label': 'ELVARIS studio, home' }, h('img', { src: 'icon.svg', width: 34, height: 34, alt: '' }), h('span', {}, h('b', {}, 'ELVARIS'), ' studio')),
    h('div', { class: 'find' }, h('a', { class: `round${v === 'home' ? ' on' : ''}`, href: '#/home', 'aria-label': 'Home' }, Icon({ n: 'home', s: 22 })), h('form', { onsubmit: start }, Icon({ n: 'make', s: 20 }), h('input', { name: 'topic', 'aria-label': 'Topic of the next video', placeholder: upright() ? 'Your next topic' : 'What is the next video about?', autocomplete: 'off', enterkeyhint: 'go', maxlength: 400 }), h(Btn, { kind: 'main', type: 'submit' }, 'Start'))),
    h('div', { class: 'top-end' }, h('a', { class: 'round wide-only', href: '#/videos', 'aria-label': `${asks.length} waiting for your yes` }, Icon({ n: 'bell', s: 21 }), asks.length > 0 && h('em', {}, asks.length)), h('a', { class: `round wide-only${v === 'settings' ? ' on' : ''}`, href: '#/settings', 'aria-label': 'Settings' }, Icon({ n: 'settings', s: 21 }), (!d.voice.ready && !d.voice.busy) && h('em', {}, '!')),
      h('div', { class: 'who' }, h('button', { type: 'button', class: 'who-now', 'aria-haspopup': 'listbox', 'aria-expanded': String(open), 'aria-label': `Channel: ${c.name}`, onclick: (e) => { e.stopPropagation(); S.menu = open ? '' : 'channels'; draw(); } }, h(Mark, { c }), h('span', {}, c.name), Icon({ n: 'down', s: 16 })), open && h('div', { class: 'menu-list wide-list', role: 'listbox', 'aria-label': 'Channel' }, d.channels.map((x) => h('button', { type: 'button', role: 'option', key: x.id, 'aria-selected': String(x.id === c.id), onclick: () => { S.menu = ''; pickChannel(x.id); } }, h(Mark, { c: x }), h('span', {}, x.name), x.id === c.id && Icon({ n: 'check', s: 16 }))), h('button', { type: 'button', key: 'new', onclick: () => { S.menu = ''; go('channels/new'); } }, h('span', { class: 'mark new' }, Icon({ n: 'plus', s: 14 })), h('span', {}, 'Add a channel'))))));
}
/** the pages, and under them every video */
const KINDS = [['all', 'All'], ['short', 'Shorts'], ['long', 'Long'], ['done', 'Finished']];
function Library() {
  const d = S.data, v = S.route.view, kind = innerWidth > 1240 ? S.lib || 'all' : 'all', asks = d.jobs.filter((j) => j.status.startsWith('review')).length, plans = d.plan.filter((p) => p.on && p.today), done = plans.reduce((n, p) => n + p.done.short + p.done.long, 0), all = plans.reduce((n, p) => n + p.target.short + p.target.long, 0), rank = (j) => (j.status.startsWith('review') ? 0 : ['done', 'failed', 'cancelled'].includes(j.status) ? 2 : 1), list = d.jobs.filter((j) => kind === 'all' || (kind === 'done' ? j.status === 'done' : j.format === kind)).sort((a, b) => rank(a) - rank(b) || b.updatedAt - a.updatedAt);
  const nav = (id, icon, name, extra, more = '') => h('a', { href: `#/${id}`, key: id, class: `${more}${v === id || (id === 'videos' && v === 'video') ? ' on' : ''}`, 'aria-current': v === id ? 'page' : undefined, onclick: () => buzz(8) }, Icon({ n: icon, s: 21 }), h('span', {}, name), extra);
  return h('nav', { class: 'lib', key: 'lib', 'aria-label': 'Studio' }, h('div', { class: 'nav' }, nav('make', 'make', 'New video'), nav('videos', 'videos', 'Videos', asks ? h('em', { class: 'needs' }, asks) : null, 'narrow-only'), nav('plan', 'plan', 'Daily plan', all ? h('em', {}, `${done} of ${all}`) : null), nav('channels', 'channels', 'Channels'), nav('styles', 'styles', 'Styles'), nav('settings', 'settings', 'Settings', !d.voice.ready && !d.voice.busy ? h('em', { class: 'needs' }, '!') : null, 'narrow-only')),
    h('div', { class: `shelf-box${list.length ? '' : ' none'}` }, h('header', {}, h('h2', {}, h('a', { href: '#/videos' }, 'Your videos')), h(Btn, { icon: 'plus', small: true, 'aria-label': 'New video', onclick: () => go('make') })), h('div', { class: 'chips' }, KINDS.map(([id, name]) => h('button', { type: 'button', key: id, class: kind === id ? 'on' : '', 'aria-pressed': String(kind === id), onclick: () => { S.lib = id; draw(); } }, name))),
      h('div', { class: 'mine' }, list.length ? list.slice(0, 60).map((j) => h('a', { key: j.id, href: `#/video/${j.id}`, class: `${rank(j) === 0 ? 'you' : ''}${S.route.id === j.id ? ' on' : ''}`, 'aria-label': j.title }, h(Square, { j }), h('div', {}, h('b', {}, j.title), h('small', {}, j.status === 'done' ? `${j.format === 'long' ? 'Long' : 'Short'} · ${j.channelName}` : statusLine(j))), h(Tally, { job: j }))) : h('p', { class: 'hint', style: 'padding:8px' }, 'Your videos show up here.'))));
}
/** the bar at the bottom: what the phone is working on; without work there is no bar, the room belongs to the page */
function NowBar() {
  const d = S.data, now = working(), j = now[0], waits = d.jobs.filter((x) => !x.live && !x.status.startsWith('review') && !['done', 'failed', 'cancelled'].includes(x.status)).length + now.length - 1;
  if (!j) return d.voice.busy && S.route.view !== 'settings' ? h('footer', { class: 'bar-now', key: 'bar' }, h('a', { class: 'what', href: '#/settings' }, h('div', {}, h('b', {}, 'Voices'), h('small', {}, 'Downloading once'))), h('div', { class: 'how-far' }, h('div', {}, h('span', {}, `${Math.round(d.voice.progress * 100)}%`), h('div', { class: 'progress' }, h('i', { style: `width:${(d.voice.progress * 100).toFixed(1)}%` }))))) : null;
  return h('footer', { class: 'bar-now', key: 'bar' }, h('a', { class: 'what', href: `#/video/${j.id}` }, h(Square, { j }), h('div', {}, h('b', {}, j.title), h('small', {}, j.channelName))), h('div', { class: 'how-far' }, h('span', {}, statusLine(j)), h('div', {}, h('span', {}, `${Math.round((j.stage?.u || 0) * 100)}%`), h(Progress, { job: j }), j.stage?.eta > 3 && h('span', {}, `${clock(j.stage.eta)} left`))), h('div', { class: 'next' }, waits > 0 ? h('a', { class: 'btn', href: '#/videos' }, `${waits} more in line`) : null));
}
function Dialog() { const q = S.dialog; if (!q) return null; return h('div', { class: 'veil', key: 'dialog', onclick: (e) => { if (e.target === e.currentTarget) q.answer(null); } }, h('div', { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': q.title }, h('h2', {}, q.title), q.text && h('p', {}, q.text), h('div', { class: 'line end' }, h(Btn, { kind: 'plain', onclick: () => q.answer(null) }, q.no || 'Cancel'), h(Btn, { kind: q.bad ? 'danger' : 'main', onclick: () => q.answer(true) }, q.yes || 'Yes')))); }
const Toasts = () => h('div', { class: 'toasts', key: 'toasts', role: 'status', 'aria-live': 'polite' }, S.toasts.map((t) => h('div', { key: t.id, class: `toast ${t.kind}` }, h('span', {}, t.text), t.action && h('button', { type: 'button', onclick: t.action.go }, t.action.name))));

let last = '', drawing = false, menu = '';
function view() {
  if (!S.ready) return []; const c = channel(), r = S.route; if (!S.data.settings.welcomed || !c) return [h(Welcome, { key: 'welcome' }), Dialog(), Toasts()];
  const busy = S.data.jobs.some((j) => j.live) || S.data.voice.busy, draws = S.data.jobs.some((j) => j.live && j.status === 'rendering'); stayAwake(busy); if (draws && !drawing) setTimeout(() => stopAll()); drawing = draws;   // previews pause so that the phone's power goes into the video
  if (S.menu !== menu) { menu = S.menu; if (menu) requestAnimationFrame(() => document.querySelector('main.main .menu-list')?.scrollIntoView({ block: 'nearest' })); }   // a menu near the bottom edge comes into sight
  const at = `${r.view}/${r.id}`; if (at !== last) { if (last.startsWith('video/')) leaveVideo(); last = at; stopAll(); requestAnimationFrame(() => document.querySelector('main.main')?.scrollTo(0, 0)); } const v = VIEWS[r.view] ? r.view : 'home', own = v === 'video' && S.data.jobs.some((j) => j.id === r.id && j.live); return [Top(), Library(), h('main', { class: 'main', key: 'main' }, h('div', { class: `view v-${v}`, key: at, style: v === 'home' ? `--tint:${c.color}` : '' }, VIEWS[v](r))), !own && NowBar(), Dialog(), Toasts()];
}
/** a moment later, because the window may be on its way to that video already */
const here = (j) => S.route.view === 'video' && S.route.id === j.id, tell = (j, text) => setTimeout(() => { buzz(40); if (!here(j)) toast(text, 'ok', { name: 'Open', go: () => go(`video/${j.id}`) }); }, 700);
on('ask', (j) => tell(j, STOP[j.status]?.q || 'A video needs your yes')); on('done', (j) => tell(j, 'Your video is ready')); on('failed', (j) => tell(j, `Did not work: ${j.error?.message || j.title}`));

addEventListener('hashchange', () => { readRoute(); draw(); }); addEventListener('click', () => { if (S.menu) { S.menu = ''; draw(); } }); addEventListener('keydown', (e) => { if (e.key === 'Escape' && (S.dialog || S.menu)) { if (S.dialog) S.dialog.answer(null); else { S.menu = ''; draw(); } } });
/** the Android back button: first close what is open, then go up → false when the app may close */
window.elvarisBack = () => { if (S.dialog) S.dialog.answer(null); else if (S.menu) { S.menu = ''; draw(); } else if (S.ready && up(S.route)) go(up(S.route)); else if (S.ready && S.route.view !== 'home' && S.data.settings.welcomed) go('home'); else return false; return true; };
// turned sideways: lines of text break differently, so their boxes are measured again
let wide = innerWidth; addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; for (const el of document.querySelectorAll('textarea')) if (el.style.height) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; } } draw(); });
// while someone types, the bars make room for the keyboard
const typing = (e) => e.target.matches?.('textarea, input:not([type=range]):not([type=checkbox]):not([type=color]):not([type=file])'); addEventListener('focusin', (e) => typing(e) && document.body.classList.add('typing')); addEventListener('focusout', () => document.body.classList.remove('typing'));
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.install = e; draw(); }); addEventListener('unhandledrejection', (e) => console.error(e.reason));

const wrong = (e) => { console.error(e); const b = document.querySelector('#app'); b.innerHTML = '<div class="boot"><p></p><button class="btn main" type="button">Try again</button></div>'; b.querySelector('p').textContent = /IndexedDB|database|storage/i.test(e.message) ? 'The phone does not let the app store anything. Leave private browsing, or free some space.' : e.message; b.querySelector('button').onclick = () => location.reload(); };
(async () => {
  if (!inApp() && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.storage?.persist?.().catch(() => {});
  await boot({ onProblem: () => toast('The phone could not save this. Free some space and try again.', 'bad') }); readRoute(); if (!location.hash) history.replaceState(null, '', '#/home'); await start(); readRoute(); setDraw(app(document.getElementById('app'), view)); if (S.data.settings.welcomed && !S.data.voice.ready && !S.data.voice.busy) toast('The voices are not on this phone yet.', 'ok', { name: 'Download', go: () => act(() => post('/api/voice/setup')) });
})().catch(wrong);
