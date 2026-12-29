// Home: what needs you, a few tips, your own script, the styles as covers, saved topics and today's plan. Every number comes from the studio itself.
import { h } from '../lib/dom.js';
import { S, channel, go, pickChannel } from '../lib/store.js';
import { Btn, Mark, Pic, statusLine } from '../lib/controls.js';
import { Cover, Square, tone } from '../lib/covers.js';
import { begin } from './make.js';

const DAY = 864e5, dayStart = (t) => new Date(t).setHours(0, 0, 0, 0), many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** styles shown first, chosen so that neighbours differ */
const LEAD = ['zack-3d', 'what-if', 'true-story', 'science-simple', 'mind-tricks', 'space-journey', 'stickman-hero', 'wild-nature', 'history', 'money-stories'];
const Row = ({ title, to, more = 'Show all', kids }) => h('section', { class: 'row-s', key: title }, h('header', {}, h('h2', {}, title), to && h('a', { href: `#/${to}` }, more)), kids);

/** half a ring: how much of today's plan is finished */
function Gauge({ done, all }) {
  const u = all ? Math.min(1, done / all) : 0, L = Math.PI * 80, line = { d: 'M20 100a80 80 0 0 1 160 0', fill: 'none', 'stroke-width': 17, 'stroke-linecap': 'round' };
  return h('div', { class: 'gauge', role: 'img', 'aria-label': all ? `${done} of ${all} planned videos are finished today` : 'Nothing is planned today' }, h('svg', { viewBox: '0 0 200 112' }, h('path', { ...line, style: 'stroke:var(--raise2)' }), u > 0 && h('path', { ...line, style: 'stroke:var(--green)', 'stroke-dasharray': `${u * L} ${L * 2}` })), h('div', {}, h('b', {}, all ? `${done} of ${all}` : '–'), h('small', {}, all ? 'finished today' : 'Nothing planned')));
}
/** finished videos per day; Shorts and long videos stacked */
function Chart({ jobs, days = 14 }) {
  const from = dayStart(Date.now() - (days - 1) * DAY + DAY / 24), D = Array.from({ length: days }, (_, i) => { const d = new Date(from); d.setDate(d.getDate() + i); return { t: d.getTime(), short: 0, long: 0 }; });
  for (const j of jobs) { const d = D.find((x) => x.t === dayStart(j.finishedAt)); if (d) d[j.format === 'long' ? 'long' : 'short']++; }
  const W = 520, H = 170, l = 22, b = 26, top = Math.max(2, ...D.map((d) => d.short + d.long)), step = Math.ceil(top / 2), max = step * 2, y = (n) => (H - b) - (n / max) * (H - b - 10), w = (W - l) / days, bw = Math.min(22, w * 0.62), name = (t) => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' });
  const col = (x, a, z, fill, end) => { const y0 = y(a), y1 = y(z) + (end ? 0 : 2), r = end ? 4 : 0; return h('path', { d: `M${x} ${y0}V${y1 + r}q0 ${-r} ${r} ${-r}h${bw - 2 * r}q${r} 0 ${r} ${r}V${y0}z`, style: `fill:var(--${fill})` }); };
  return h('div', { class: 'chart' }, h('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Finished videos per day: ${D.filter((d) => d.short + d.long).map((d) => `${name(d.t)}: ${many(d.short, 'Short')}, ${many(d.long, 'long video')}`).join('; ') || 'none yet'}` },
    [0, 1, 2].map((i) => h('g', { key: `g${i}` }, h('line', { x1: l, x2: W, y1: y(i * step), y2: y(i * step), style: 'stroke:var(--line)' }), h('text', { x: l - 8, y: y(i * step) + 4, 'text-anchor': 'end' }, i * step))),
    D.map((d, i) => { const x = l + w * i + (w - bw) / 2; return h('g', { key: `d${i}` }, h('title', {}, `${name(d.t)}: ${many(d.short, 'Short')}, ${many(d.long, 'long video')}`), h('rect', { class: 'hit', x: l + w * i, y: 6, width: w, height: H - b - 6, rx: 6 }), d.short > 0 && col(x, 0, d.short, 'sky', !d.long), d.long > 0 && col(x, d.short, d.short + d.long, 'violet', true), (days - 1 - i) % 4 === 0 && h('text', { x: l + w * (i + 0.5), y: H - 6, 'text-anchor': 'middle' }, i === days - 1 ? 'Today' : name(d.t))); })));
}
const Tile = ({ j }) => h('a', { class: 't6', href: `#/video/${j.id}`, key: j.id }, h(Square, { j }), h('div', {}, h('b', {}, j.title), !j.status.startsWith('review') && h('small', {}, statusLine(j))), j.status.startsWith('review') && h('span', { class: 'pill' }, 'Review'));
const Tip = ({ c, title, text, pic, does, onclick }) => h('button', { type: 'button', class: 'tip', style: `--c:var(--${c})`, onclick, key: title }, h('div', {}, h('b', {}, title), h('p', {}, text)), h('span', {}, does), Pic({ name: pic, s: 138 }));

export function Home() {
  const d = S.data, c = channel(), J = d.jobs, asks = J.filter((j) => j.status.startsWith('review')), work = J.filter((j) => !['done', 'failed', 'cancelled'].includes(j.status) && !j.status.startsWith('review')), done = J.filter((j) => j.status === 'done').sort((a, b) => b.finishedAt - a.finishedAt), P = d.plan.filter((p) => p.on && p.today), pDone = P.reduce((n, p) => n + p.done.short + p.done.long, 0), pAll = P.reduce((n, p) => n + p.target.short + p.target.long, 0), hour = new Date().getHours(), first = [...asks, ...work, ...done].slice(0, 6);
  const mine = new Set(c.styles || []), lead = (s) => { const i = LEAD.indexOf(s.id); return i < 0 ? 99 : i; }, styles = [...d.skills].sort((a, b) => b.own - a.own || mine.has(b.id) - mine.has(a.id) || lead(a) - lead(b)), topics = d.topics.filter((t) => t.channelId === c.id).slice(0, 6);
  const tips = [!c.logo && { c: 'coral', title: 'Make it yours', text: 'Every video gets your name or logo.', pic: 'framed picture', does: 'Add a logo', onclick: () => go(`channels/${c.id}`) }, !c.plan.on && { c: 'green', title: 'Fill the week by itself', text: 'Pick how many videos you want a day.', pic: 'spiral calendar', does: 'Set a daily plan', onclick: () => go('plan') }, !d.skills.some((s) => s.own) && { c: 'sky', title: 'Teach it your style', text: 'Paste a script you like to start from.', pic: 'artist palette', does: 'Add a style', onclick: () => go('styles/new') }, { c: 'yellow', title: 'Stuck for a topic?', text: 'The studio finds ideas that fit you.', pic: 'light bulb', does: 'Give me ideas', onclick: () => go('make') }].filter(Boolean).slice(0, 3);
  return h('div', { class: 'page' }, h('h1', { class: 'hi' }, `${hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'}, ${c.name}`),
    first.length > 0 && h('div', { class: 'tiles6' }, first.map((j) => Tile({ j }))),
    Row({ title: 'Getting started', kids: h('div', { class: 'tips' }, tips.map(Tip)) }),
    h('section', { class: 'promo' }, h('div', {}, h('h2', {}, 'Already wrote it? Bring your script.'), h('p', {}, 'Paste it in and the studio speaks it word for word, then adds the pictures, music and captions.'), h(Btn, { onclick: () => begin({ own: true }) }, 'Paste a script')), h('div', { class: 'art', 'aria-hidden': 'true' }, h('i', {}), Pic({ name: 'scroll', s: 164 }), Pic({ name: 'microphone', s: 88 }))),
    Row({ title: 'Styles to make next', to: 'styles', kids: h('div', { class: 'covers' }, styles.slice(0, 12).map((s) => h('button', { type: 'button', class: 'cov', key: s.id, onclick: () => begin({ style: s.id, format: s.formats.length === 1 ? s.formats[0] : undefined }) }, Cover({ s }), h('p', { style: 'margin-top:0' }, s.description)))) }),
    topics.length > 0 && Row({ title: `Topics saved for ${c.name}`, to: 'plan', kids: h('div', { class: 'covers radio' }, topics.map((t, i) => { const s = d.skills.find((x) => x.id === t.style), [a, b] = tone(t.title, i); return h('button', { type: 'button', class: 'cov', key: t.id, onclick: () => begin({ topic: t.title, style: t.style || 'auto', format: t.format || undefined, notes: t.angle ? `Angle: ${t.angle}` : '' }) }, h('div', { class: 'face', style: `--c:var(--${a});--c2:var(--${b})` }, h('b', {}, h('span', {}, s?.title || 'Any style'), t.format === 'long' && h('span', {}, 'Long')), h('i', {}), h('i', {}), h('i', {}), Pic({ name: t.icon || s?.icon || 'light bulb', s: 96 })), h('b', {}, t.title)); })) }),
    Row({ title: 'Today in the studio', to: 'plan', more: 'Daily plan', kids: h('div', { class: 'dash' },
      h('div', { class: 'card w3' }, h('header', {}, h('h3', {}, 'Plan')), h(Gauge, { done: pDone, all: pAll })),
      h('div', { class: 'card w4' }, h('header', {}, h('h3', {}, 'Channels')), h('div', { class: 'chan' }, d.channels.slice(0, 3).map((x, i) => { const p = P.find((q) => q.channelId === x.id), n = p ? p.done.short + p.done.long : 0, all = p ? p.target.short + p.target.long : 0; return h('a', { href: '#/plan', key: x.id, onclick: () => pickChannel(x.id) }, h(Mark, { c: x }), h('b', {}, x.name), h('span', {}, p ? `${n} of ${all}` : 'Plan off'), h('div', { class: 'bar' }, h('i', { style: `--c:${x.color};width:${all ? Math.min(100, (n / all) * 100) : 0}%` }))); }))),
      h('div', { class: 'card w5' }, h('header', {}, h('h3', {}, 'Finished, last 14 days'), h('div', { class: 'legend' }, h('span', {}, h('i', { style: '--c:var(--sky)' }), 'Shorts'), h('span', {}, h('i', { style: '--c:var(--violet)' }), 'Long'))), h(Chart, { jobs: done }))) }));
}
