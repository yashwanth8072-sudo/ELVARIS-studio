// The window: the bar on top, the library on the left, the current view, and the video being made at the bottom.
import { STOP } from './views/stops.js';
import { app, h } from './lib/dom.js';
import { S, channel, clock, draw, go, on, pickChannel, readRoute, setDraw, start } from './lib/store.js';
import { Btn, Icon, Mark, Progress, Tally, statusLine, stopAll } from './lib/controls.js';
import { Square } from './lib/covers.js';
import { Home } from './views/home.js';
import { Make, begin } from './views/make.js';
import { Videos } from './views/videos.js';
import { Video, leaveVideo } from './views/video.js';
import { Plan } from './views/plan.js';
import { Channels } from './views/channels.js';
import { Styles } from './views/styles.js';
import { Settings } from './views/settings.js';
import { Welcome } from './views/welcome.js';

const VIEWS = { home: Home, make: Make, videos: Videos, video: Video, plan: Plan, channels: Channels, styles: Styles, settings: Settings }, TITLE = { home: 'Home', make: 'New video', videos: 'Videos', video: 'Video', plan: 'Daily plan', channels: 'Channels', styles: 'Styles', settings: 'Settings' };
/** the bar on top: home, the next topic, what waits for a yes, and the channel */
function Top() {
  const d = S.data, c = channel(), v = S.route.view, asks = d.jobs.filter((j) => j.status.startsWith('review')), open = S.menu === 'channels', start = (e) => { e.preventDefault(); const f = e.target, topic = new FormData(f).get('topic').trim(); f.reset(); if (topic) begin({ topic }); else go('make'); };
  return h('header', { class: 'top', key: 'top' }, h('a', { class: 'brand', href: '#/home', 'aria-label': 'ELVARIS studio' }, h('img', { src: '/icon.svg', width: 34, height: 34, alt: '' }), h('span', {}, h('b', {}, 'ELVARIS'), ' studio')),
    h('div', { class: 'find' }, h('a', { class: `round${v === 'home' ? ' on' : ''}`, href: '#/home', 'aria-label': 'Home', title: 'Home' }, Icon({ n: 'home', s: 22 })), h('form', { onsubmit: start }, Icon({ n: 'make', s: 20 }), h('input', { name: 'topic', 'aria-label': 'Topic of the next video', placeholder: 'What is the next video about?', autocomplete: 'off', maxlength: 400 }), h(Btn, { kind: 'main', type: 'submit' }, 'Start'))),
    h('div', { class: 'top-end' }, h('a', { class: 'round', href: '#/videos', 'aria-label': `${asks.length} waiting for your yes`, title: 'Waiting for your yes' }, Icon({ n: 'bell', s: 21 }), asks.length > 0 && h('em', {}, asks.length)), h('a', { class: `round${v === 'settings' ? ' on' : ''}`, href: '#/settings', 'aria-label': 'Settings', title: 'Settings' }, Icon({ n: 'settings', s: 21 }), (!d.voice.ready && !d.voice.busy) && h('em', { title: 'The voices are missing' }, '!')),
      h('div', { class: 'who' }, h('button', { type: 'button', class: 'who-now', 'aria-haspopup': 'listbox', 'aria-expanded': String(open), onclick: (e) => { e.stopPropagation(); S.menu = open ? '' : 'channels'; draw(); } }, h(Mark, { c }), h('span', {}, c?.name || 'No channel'), Icon({ n: 'down', s: 16 })), open && h('div', { class: 'menu-list wide-list', role: 'listbox', 'aria-label': 'Channel' }, d.channels.map((x) => h('button', { type: 'button', role: 'option', key: x.id, 'aria-selected': String(x.id === c?.id), onclick: () => { S.menu = ''; pickChannel(x.id); } }, h(Mark, { c: x }), h('span', {}, x.name), x.id === c?.id && Icon({ n: 'check', s: 16 }))), h('button', { type: 'button', onclick: () => { S.menu = ''; go('channels/new'); } }, h('span', { class: 'mark new' }, Icon({ n: 'plus', s: 14 })), h('span', {}, 'Add a channel'))))));
}
/** the pages, and under them every video */
const KINDS = [['all', 'All'], ['short', 'Shorts'], ['long', 'Long'], ['done', 'Finished']];
function Library() {
  const d = S.data, v = S.route.view, kind = S.lib || 'all', plans = d.plan.filter((p) => p.on && p.today), done = plans.reduce((n, p) => n + p.done.short + p.done.long, 0), all = plans.reduce((n, p) => n + p.target.short + p.target.long, 0), rank = (j) => (j.status.startsWith('review') ? 0 : ['done', 'failed', 'cancelled'].includes(j.status) ? 2 : 1), list = d.jobs.filter((j) => kind === 'all' || (kind === 'done' ? j.status === 'done' : j.format === kind)).sort((a, b) => rank(a) - rank(b) || b.updatedAt - a.updatedAt);
  const nav = (id, icon, name, extra) => h('a', { href: `#/${id}`, key: id, class: v === id ? 'on' : '', 'aria-current': v === id ? 'page' : undefined, title: name }, Icon({ n: icon, s: 21 }), h('span', {}, name), extra);
  return h('nav', { class: 'lib', key: 'lib', 'aria-label': 'Studio' }, h('div', { class: 'nav' }, nav('make', 'make', 'New video'), nav('plan', 'plan', 'Daily plan', all ? h('em', {}, `${done} of ${all}`) : null), nav('channels', 'channels', 'Channels'), nav('styles', 'styles', 'Styles')),
    h('div', { class: 'shelf-box' }, h('header', {}, h('h2', {}, h('a', { href: '#/videos' }, 'Your videos')), h(Btn, { icon: 'plus', small: true, 'aria-label': 'New video', onclick: () => go('make') })), h('div', { class: 'chips' }, KINDS.map(([id, name]) => h('button', { type: 'button', key: id, class: kind === id ? 'on' : '', 'aria-pressed': String(kind === id), onclick: () => { S.lib = id; draw(); } }, name))),
      h('div', { class: 'mine' }, list.length ? list.slice(0, 60).map((j) => h('a', { key: j.id, href: `#/video/${j.id}`, class: `${rank(j) === 0 ? 'you' : ''}${S.route.id === j.id ? ' on' : ''}`, title: j.title }, h(Square, { j }), h('div', {}, h('b', {}, j.title), h('small', {}, j.status === 'done' ? `${j.format === 'long' ? 'Long' : 'Short'} · ${j.channelName}` : statusLine(j))), h(Tally, { job: j }))) : h('p', { class: 'hint', style: 'padding:8px' }, 'Your videos show up here.'))));
}
/** the bar at the bottom: the video being made right now */
function NowBar() {
  const d = S.data, now = d.jobs.filter((j) => j.live).sort((a, b) => (b.stage?.u || 0) - (a.stage?.u || 0)), j = now[0], waits = d.jobs.filter((x) => !x.live && !x.status.startsWith('review') && !['done', 'failed', 'cancelled'].includes(x.status)).length + now.length - 1;
  if (!j) return h('footer', { class: 'bar-now idle', key: 'bar' }, d.voice.busy ? `Downloading the voices, ${Math.round(d.voice.progress * 100)}%` : S.offline ? 'Not connected to the studio' : 'Nothing is being made right now');
  return h('footer', { class: 'bar-now', key: 'bar' }, h('a', { class: 'what', href: `#/video/${j.id}` }, h(Square, { j }), h('div', {}, h('b', {}, j.title), h('small', {}, j.channelName))), h('div', { class: 'how-far' }, statusLine(j), h('div', {}, h('span', {}, `${Math.round((j.stage?.u || 0) * 100)}%`), h(Progress, { job: j }), h('span', {}, j.stage?.eta > 3 ? `${clock(j.stage.eta)} left` : ''))), h('div', { class: 'next' }, waits > 0 ? h('a', { class: 'btn', href: '#/videos' }, `${waits} more in line`) : null));
}
function Dialog() { const q = S.dialog; if (!q) return null; return h('div', { class: 'veil', key: 'dialog', onclick: (e) => { if (e.target === e.currentTarget) q.answer(null); } }, h('div', { class: 'dialog', role: 'alertdialog', 'aria-modal': 'true', 'aria-label': q.title, mount: (el) => (el.querySelector('[data-first]') || el.querySelector('button'))?.focus() }, h('h2', {}, q.title), q.text && h('p', {}, q.text), h('div', { class: 'line end' }, h(Btn, { kind: 'plain', onclick: () => q.answer(null) }, q.no || 'Cancel'), h(Btn, { kind: q.bad ? 'danger' : 'main', 'data-first': true, onclick: () => q.answer(true) }, q.yes || 'Yes')))); }
let last = '';
function view() {
  if (!S.ready) return h('p', { class: 'boot' }, 'Opening the studio'); const c = channel(), r = S.route; if (!S.data.settings.welcomed || !c) return [h(Welcome, { key: 'welcome' }), Toasts()];
  const at = `${r.view}/${r.view === 'video' ? r.id : ''}`; if (at !== last) { if (last.startsWith('video/')) leaveVideo(); last = at; stopAll(); requestAnimationFrame(() => document.querySelector('main.main')?.scrollTo(0, 0)); } document.title = `${r.view === 'video' ? S.data.jobs.find((j) => j.id === r.id)?.title || 'Video' : TITLE[r.view] || 'Studio'} · ELVARIS studio`;
  return [Top(), Library(), h('main', { class: 'main', key: 'main' }, S.offline && h('p', { class: 'offline', role: 'status' }, 'The studio is not answering. If you stopped it, start it again; this window reconnects by itself.'), h('div', { class: `view v-${r.view}`, key: at, style: r.view === 'home' ? `--tint:${c.color}` : '' }, (VIEWS[r.view] || Home)(r))), NowBar(), Dialog(), Toasts()];
}
const Toasts = () => h('div', { class: 'toasts', key: 'toasts', role: 'status', 'aria-live': 'polite' }, S.toasts.map((t) => h('div', { key: t.id, class: `toast ${t.kind}` }, h('span', {}, t.text), t.action && h('button', { type: 'button', onclick: t.action.go }, t.action.name))));

// messages outside the window, when the owner allowed them
const notify = (title, body, id) => { if (!S.data.settings.notify || document.hasFocus() || !('Notification' in window) || Notification.permission !== 'granted') return; const n = new Notification(title, { body, tag: id, icon: '/icon.svg' }); n.onclick = () => { window.focus(); go(`video/${id}`); n.close(); }; };
on('ask', (j) => notify(STOP[j.status]?.q || 'A video needs your yes', `${j.title} (${j.channelName})`, j.id)); on('done', (j) => notify('Video finished', j.title, j.id)); on('failed', (j) => notify('A video did not work', `${j.title}: ${j.error?.message || ''}`, j.id));
addEventListener('hashchange', () => { readRoute(); draw(); }); addEventListener('click', () => { if (S.menu) { S.menu = ''; draw(); } }); addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (S.dialog) S.dialog.answer(null); else if (S.menu) { S.menu = ''; draw(); } } }); addEventListener('resize', () => draw());
readRoute(); setDraw(app(document.getElementById('app'), view)); start().then(draw, (e) => { document.getElementById('app').innerHTML = ''; const p = document.createElement('p'); p.className = 'boot'; p.textContent = e.message; document.getElementById('app').append(p); setTimeout(() => location.reload(), 4000); });
