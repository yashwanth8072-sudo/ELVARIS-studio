// The window: the rail on the left, the current view, messages and questions on top.
import { STOP } from './views/stops.js';
import { app, h } from './lib/dom.js';
import { S, channel, clock, draw, go, on, pickChannel, readRoute, setDraw, start } from './lib/store.js';
import { Btn, Icon, Mark, Progress, statusLine, stopAll } from './lib/controls.js';
import { Home } from './views/home.js';
import { Make } from './views/make.js';
import { Videos } from './views/videos.js';
import { Video, leaveVideo } from './views/video.js';
import { Plan } from './views/plan.js';
import { Channels } from './views/channels.js';
import { Styles } from './views/styles.js';
import { Settings } from './views/settings.js';
import { Welcome } from './views/welcome.js';

const VIEWS = { home: Home, make: Make, videos: Videos, video: Video, plan: Plan, channels: Channels, styles: Styles, settings: Settings }, TITLE = { home: 'Dashboard', make: 'New video', videos: 'Videos', video: 'Video', plan: 'Daily plan', channels: 'Channels', styles: 'Styles', settings: 'Settings' };
function Rail() {
  const d = S.data, c = channel(), v = S.route.view, asks = d.jobs.filter((j) => j.status.startsWith('review')).length, plans = d.plan.filter((p) => p.on && p.today), done = plans.reduce((n, p) => n + p.done.short + p.done.long, 0), all = plans.reduce((n, p) => n + p.target.short + p.target.long, 0), now = d.jobs.filter((j) => j.live).sort((a, b) => (b.stage?.u || 0) - (a.stage?.u || 0)), open = S.menu === 'channels';
  const nav = (id, icon, name, extra) => h('a', { href: `#/${id}`, key: id, class: v === id || (id === 'videos' && v === 'video') ? 'on' : '', 'aria-current': v === id ? 'page' : undefined, title: name }, h('i', { class: 'nav-i' }, Icon({ n: icon, s: 17 })), h('span', {}, name), extra);
  return h('nav', { class: 'rail', 'aria-label': 'Studio' }, h('a', { class: 'brand', href: '#/home', 'aria-label': 'ELVARIS studio' }, h('img', { src: '/icon.svg', width: 30, height: 30, alt: '' }), h('span', {}, h('b', {}, 'ELVARIS'), ' studio')),
    h('div', { class: 'who' }, h('button', { type: 'button', class: 'who-now', 'aria-haspopup': 'listbox', 'aria-expanded': String(open), onclick: (e) => { e.stopPropagation(); S.menu = open ? '' : 'channels'; draw(); } }, h(Mark, { c }), h('span', {}, c?.name || 'No channel'), Icon({ n: 'down', s: 16 })), open && h('div', { class: 'menu-list wide-list', role: 'listbox', 'aria-label': 'Channel' }, d.channels.map((x) => h('button', { type: 'button', role: 'option', key: x.id, 'aria-selected': String(x.id === c?.id), onclick: () => { S.menu = ''; pickChannel(x.id); } }, h(Mark, { c: x }), h('span', {}, x.name), x.id === c?.id && Icon({ n: 'check', s: 16 }))), h('button', { type: 'button', onclick: () => { S.menu = ''; go('channels/new'); } }, h('span', { class: 'mark new' }, Icon({ n: 'plus', s: 14 })), h('span', {}, 'Add a channel')))),
    h('div', { class: 'nav' }, nav('home', 'home', 'Dashboard'), nav('make', 'make', 'New video'), nav('videos', 'videos', 'Videos', asks ? h('em', { class: 'needs', title: `${asks} waiting for your yes` }, asks) : null), nav('plan', 'plan', 'Daily plan', all ? h('em', {}, `${done}/${all}`) : null), nav('channels', 'channels', 'Channels'), nav('styles', 'styles', 'Styles'), nav('settings', 'settings', 'Settings', (!d.voice.ready && !d.voice.busy) ? h('em', { class: 'needs', title: 'The voices are missing' }, '!') : null)),
    h('div', { class: 'now' }, d.voice.busy && h('div', { class: 'now-job' }, h('b', {}, 'Downloading the voices'), h('div', { class: 'progress' }, h('i', { style: `width:${(d.voice.progress * 100).toFixed(1)}%` }))), now.slice(0, 3).map((j) => h('a', { href: `#/video/${j.id}`, key: j.id, class: 'now-job' }, h('b', {}, j.title), h('span', {}, statusLine(j), j.stage?.eta > 3 ? h('i', {}, `${clock(j.stage.eta)} left`) : null), h(Progress, { job: j }))), !now.length && !d.voice.busy && h('p', {}, S.offline ? 'Not connected to the studio' : 'Nothing in the works')));
}
function Dialog() { const q = S.dialog; if (!q) return null; return h('div', { class: 'veil', key: 'dialog', onclick: (e) => { if (e.target === e.currentTarget) q.answer(null); } }, h('div', { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': q.title, mount: (el) => (el.querySelector('[data-first]') || el.querySelector('button'))?.focus() }, h('h2', {}, q.title), q.text && h('p', {}, q.text), h('div', { class: 'line end' }, h(Btn, { kind: 'plain', onclick: () => q.answer(null) }, q.no || 'Cancel'), h(Btn, { kind: q.bad ? 'danger' : 'main', 'data-first': true, onclick: () => q.answer(true) }, q.yes || 'Yes')))); }
let last = '';
function view() {
  if (!S.ready) return h('p', { class: 'boot' }, 'Opening the studio'); const c = channel(), r = S.route; if (!S.data.settings.welcomed || !c) return [h(Welcome, { key: 'welcome' }), Toasts()];
  const at = `${r.view}/${r.view === 'video' ? r.id : ''}`; if (at !== last) { if (last.startsWith('video/')) leaveVideo(); last = at; stopAll(); requestAnimationFrame(() => document.querySelector('.main')?.scrollTo(0, 0)); } document.title = `${r.view === 'video' ? S.data.jobs.find((j) => j.id === r.id)?.title || 'Video' : TITLE[r.view] || 'Studio'} · ELVARIS studio`;
  return [Rail(), h('main', { class: 'main', key: 'main' }, S.offline && h('p', { class: 'offline', role: 'status' }, 'The studio is not answering. If you stopped it, start it again; this window reconnects by itself.'), h('div', { class: `view v-${r.view}`, key: at }, (VIEWS[r.view] || Home)(r))), Dialog(), Toasts()];
}
const Toasts = () => h('div', { class: 'toasts', key: 'toasts', role: 'status', 'aria-live': 'polite' }, S.toasts.map((t) => h('div', { key: t.id, class: `toast ${t.kind}` }, h('span', {}, t.text), t.action && h('button', { type: 'button', onclick: t.action.go }, t.action.name))));

// messages outside the window, when the owner allowed them
const notify = (title, body, id) => { if (!S.data.settings.notify || document.hasFocus() || !('Notification' in window) || Notification.permission !== 'granted') return; const n = new Notification(title, { body, tag: id, icon: '/icon.svg' }); n.onclick = () => { window.focus(); go(`video/${id}`); n.close(); }; };
on('ask', (j) => notify(STOP[j.status]?.q || 'A video needs your yes', `${j.title} (${j.channelName})`, j.id)); on('done', (j) => notify('Video finished', j.title, j.id)); on('failed', (j) => notify('A video did not work', `${j.title}: ${j.error?.message || ''}`, j.id));
addEventListener('hashchange', () => { readRoute(); draw(); }); addEventListener('click', () => { if (S.menu) { S.menu = ''; draw(); } }); addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (S.dialog) S.dialog.answer(null); else if (S.menu) { S.menu = ''; draw(); } } }); addEventListener('resize', () => draw());
readRoute(); setDraw(app(document.getElementById('app'), view)); start().then(draw, (e) => { document.getElementById('app').innerHTML = ''; const p = document.createElement('p'); p.className = 'boot'; p.textContent = e.message; document.getElementById('app').append(p); setTimeout(() => location.reload(), 4000); });
