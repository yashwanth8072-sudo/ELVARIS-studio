// The phone's window: the same menu on the left as on the computer, the current view, messages and questions on top.
import { app, h } from '../../../ui/lib/dom.js';
import { S, act, channel, clock, draw, go, on, pickChannel, post, readRoute, setDraw, start, toast } from '../../../ui/lib/store.js';
import { Btn, Icon, Mark, Progress, statusLine, stopAll } from '../../../ui/lib/controls.js';
import { Make } from '../../../ui/views/make.js';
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
const VIEWS = { make: Make, videos: Videos, video: Video, plan: Plan, channels: Channels, styles: Styles, settings: Settings };
/** where "back" leads from here */
const up = (r) => (r.view === 'video' ? 'videos' : ['channels', 'styles'].includes(r.view) && r.id ? r.view : '');
const working = () => S.data.jobs.filter((j) => j.live).sort((a, b) => (b.stage?.u || 0) - (a.stage?.u || 0)), loading = () => h('div', { class: 'progress' }, h('i', { style: `width:${(S.data.voice.progress * 100).toFixed(1)}%` }));

/** the menu on the left, the same as in ui/app.js */
function Rail() {
  const d = S.data, c = channel(), v = VIEWS[S.route.view] ? S.route.view : 'make', asks = d.jobs.filter((j) => j.status.startsWith('review')).length, plans = d.plan.filter((p) => p.on && p.today), done = plans.reduce((n, p) => n + p.done.short + p.done.long, 0), all = plans.reduce((n, p) => n + p.target.short + p.target.long, 0), now = working(), open = S.menu === 'channels';
  const nav = (id, icon, name, extra) => h('a', { href: `#/${id}`, key: id, class: v === id || (id === 'videos' && v === 'video') ? 'on' : '', 'aria-current': v === id ? 'page' : undefined, onclick: () => buzz(8) }, Icon({ n: icon, s: 21 }), h('span', {}, name), extra);
  return h('nav', { class: 'rail', key: 'rail', 'aria-label': 'Studio' }, h('a', { class: 'brand', href: '#/make', 'aria-label': 'ELVARIS studio' }, h('img', { src: 'icon.svg', width: 32, height: 32, alt: '' }), h('span', {}, h('b', {}, 'ELVARIS'), ' studio')),
    h('div', { class: 'who' }, h('button', { type: 'button', class: 'who-now', 'aria-haspopup': 'listbox', 'aria-expanded': String(open), 'aria-label': `Channel: ${c.name}`, onclick: (e) => { e.stopPropagation(); S.menu = open ? '' : 'channels'; draw(); } }, h(Mark, { c }), h('span', {}, c.name), Icon({ n: 'down', s: 16 })), open && h('div', { class: 'menu-list wide-list', role: 'listbox', 'aria-label': 'Channel' }, d.channels.map((x) => h('button', { type: 'button', role: 'option', key: x.id, 'aria-selected': String(x.id === c.id), onclick: () => { S.menu = ''; pickChannel(x.id); } }, h(Mark, { c: x }), h('span', {}, x.name), x.id === c.id && Icon({ n: 'check', s: 16 }))), h('button', { type: 'button', key: 'new', onclick: () => { S.menu = ''; go('channels/new'); } }, h('span', { class: 'mark new' }, Icon({ n: 'plus', s: 14 })), h('span', {}, 'Add a channel')))),
    h('div', { class: 'nav' }, nav('make', 'make', 'New video'), nav('videos', 'videos', 'Videos', asks ? h('em', { class: 'needs' }, asks) : null), nav('plan', 'plan', 'Daily plan', all ? h('em', {}, `${done}/${all}`) : null), nav('channels', 'channels', 'Channels'), nav('styles', 'styles', 'Styles'), nav('settings', 'settings', 'Settings', !d.voice.ready && !d.voice.busy ? h('em', { class: 'needs' }, '!') : null)),
    h('div', { class: 'now' }, d.voice.busy && h('div', { class: 'now-job' }, h('b', {}, 'Downloading the voices'), loading()), now.slice(0, 3).map((j) => h('a', { href: `#/video/${j.id}`, key: j.id, class: 'now-job' }, h('b', {}, j.title), h('span', {}, statusLine(j), j.stage?.eta > 3 ? h('i', {}, `${clock(j.stage.eta)} left`) : null), h(Progress, { job: j }))), !now.length && !d.voice.busy && h('p', {}, 'Nothing in the works')));
}
/** the same on a narrow screen: a bar at the bottom shows what the phone is working on */
function NowBar() {
  const d = S.data, j = working()[0]; if (j) return h('a', { class: 'now-b', key: 'now', href: `#/video/${j.id}` }, h('span', {}, h('b', {}, j.title), h('small', {}, statusLine(j), j.stage?.eta > 3 ? `, ${clock(j.stage.eta)} left` : '')), h(Progress, { job: j }));
  return d.voice.busy && S.route.view !== 'settings' ? h('a', { class: 'now-b', key: 'now', href: '#/settings' }, h('span', {}, h('b', {}, 'Downloading the voices'), h('small', {}, `${Math.round(d.voice.progress * 100)} %`)), loading()) : null;
}
function Dialog() { const q = S.dialog; if (!q) return null; return h('div', { class: 'veil', key: 'dialog', onclick: (e) => { if (e.target === e.currentTarget) q.answer(null); } }, h('div', { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': q.title }, h('h2', {}, q.title), q.text && h('p', {}, q.text), h('div', { class: 'line end' }, h(Btn, { kind: 'plain', onclick: () => q.answer(null) }, q.no || 'Cancel'), h(Btn, { kind: q.bad ? 'danger' : 'main', onclick: () => q.answer(true) }, q.yes || 'Yes')))); }
const Toasts = () => h('div', { class: 'toasts', key: 'toasts', role: 'status', 'aria-live': 'polite' }, S.toasts.map((t) => h('div', { key: t.id, class: `toast ${t.kind}` }, h('span', {}, t.text), t.action && h('button', { type: 'button', onclick: t.action.go }, t.action.name))));

let last = '', drawing = false, menu = '';
function view() {
  if (!S.ready) return []; const c = channel(), r = S.route; document.documentElement.style.setProperty('--ch', c?.color || '#ffc64f'); if (!S.data.settings.welcomed || !c) return [h(Welcome, { key: 'welcome' }), Dialog(), Toasts()];
  const busy = S.data.jobs.some((j) => j.live) || S.data.voice.busy, draws = S.data.jobs.some((j) => j.live && j.status === 'rendering'); stayAwake(busy); if (draws && !drawing) setTimeout(() => stopAll()); drawing = draws;   // previews pause so that the phone's power goes into the video
  if (S.menu !== menu) { menu = S.menu; if (menu) requestAnimationFrame(() => document.querySelector('.main .menu-list')?.scrollIntoView({ block: 'nearest' })); }   // a menu near the bottom edge comes into sight
  const at = `${r.view}/${r.id}`; if (at !== last) { if (last.startsWith('video/')) leaveVideo(); last = at; stopAll(); requestAnimationFrame(() => document.querySelector('.main')?.scrollTo(0, 0)); } const v = VIEWS[r.view] ? r.view : 'make', own = v === 'video'; return [Rail(), h('main', { class: 'main', key: 'main' }, h('div', { class: `view v-${v}`, key: at }, VIEWS[v](r))), !own && NowBar(), Dialog(), Toasts()];
}
/** a moment later, because the window may be on its way to that video already */
const here = (j) => S.route.view === 'video' && S.route.id === j.id, tell = (j, text) => setTimeout(() => { buzz(40); if (!here(j)) toast(text, 'ok', { name: 'Open', go: () => go(`video/${j.id}`) }); }, 700);
on('ask', (j) => tell(j, j.status === 'review-script' ? 'A script needs your yes' : 'A preview needs your yes')); on('done', (j) => tell(j, 'Your video is ready')); on('failed', (j) => tell(j, `Did not work: ${j.error?.message || j.title}`));

addEventListener('hashchange', () => { readRoute(); draw(); }); addEventListener('click', () => { if (S.menu) { S.menu = ''; draw(); } }); addEventListener('keydown', (e) => { if (e.key === 'Escape' && (S.dialog || S.menu)) { if (S.dialog) S.dialog.answer(null); else { S.menu = ''; draw(); } } });
/** the Android back button: first close what is open, then go up → false when the app may close */
window.elvarisBack = () => { if (S.dialog) S.dialog.answer(null); else if (S.menu) { S.menu = ''; draw(); } else if (S.ready && up(S.route)) go(up(S.route)); else if (S.ready && S.route.view !== 'make' && S.data.settings.welcomed) go('make'); else return false; return true; };
// turned sideways: lines of text break differently, so their boxes are measured again
let wide = innerWidth; addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; for (const el of document.querySelectorAll('textarea')) if (el.style.height) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; } } draw(); });
// while someone types, the bars make room for the keyboard
const typing = (e) => e.target.matches?.('textarea, input:not([type=range]):not([type=checkbox]):not([type=color]):not([type=file])'); addEventListener('focusin', (e) => typing(e) && document.body.classList.add('typing')); addEventListener('focusout', () => document.body.classList.remove('typing'));
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.install = e; draw(); }); addEventListener('unhandledrejection', (e) => console.error(e.reason));

const wrong = (e) => { console.error(e); const b = document.querySelector('#app'); b.innerHTML = '<div class="boot"><p></p><button class="btn main" type="button">Try again</button></div>'; b.querySelector('p').textContent = /IndexedDB|database|storage/i.test(e.message) ? 'The phone does not let the app store anything. Leave private browsing, or free some space.' : e.message; b.querySelector('button').onclick = () => location.reload(); };
(async () => {
  if (!inApp() && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.storage?.persist?.().catch(() => {});
  await boot({ onProblem: () => toast('The phone could not save this. Free some space and try again.', 'bad') }); readRoute(); if (!location.hash) history.replaceState(null, '', '#/make'); await start(); readRoute(); setDraw(app(document.getElementById('app'), view)); if (S.data.settings.welcomed && !S.data.voice.ready && !S.data.voice.busy) toast('The voices are not on this phone yet.', 'ok', { name: 'Download', go: () => act(() => post('/api/voice/setup')) });
})().catch(wrong);
