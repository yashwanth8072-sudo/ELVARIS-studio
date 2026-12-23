// Step by step: what the owner sees and can change at each stop between the script and the finished video.
import { h } from '../lib/dom.js';
import { S, clock, draw } from '../lib/store.js';
import { Btn, Pic, Still, Text, library } from '../lib/controls.js';
import { frameOf } from '../lib/player.js';

/** each stop: its name in the row of steps, the question, what a yes does, and the button */
export const STOP = {
  'review-script': { step: 'script', name: 'Script', q: 'Is this script OK?', then: 'Next the voice is recorded.', yes: 'Yes, record it', open: 'Read the script' },
  'review-voice': { step: 'voice', name: 'Voice', q: 'Is the voice OK?', then: 'Press play to hear it. Next come the characters and pictures.', yes: 'Yes, next: characters', open: 'Hear the voice' },
  'review-cast': { step: 'cast', name: 'Characters', q: 'Are the characters and pictures OK?', then: 'Next you see frames of the video.', yes: 'Yes, next: frames', open: 'See the characters' },
  'review-frames': { step: 'frames', name: 'Frames', q: 'Are these frames OK?', then: 'Next the whole video is drawn.', yes: 'Yes, make the video', open: 'See the frames' },
  'review-video': { step: 'video', name: 'Preview', q: 'Is this preview OK?', then: 'Next the final video is drawn and saved on your Desktop.', yes: 'Yes, make the video', open: 'Watch the preview' },
  'review-final': { step: 'final', name: 'Video', q: 'Is the finished video OK?', then: 'A yes saves it on your Desktop with its title, description and hashtags.', yes: 'Yes, save it', open: 'Watch the video' },
};
export const ORDER = ['review-script', 'review-voice', 'review-cast', 'review-frames', 'review-final'];
export const MODES = [{ id: 'steps', name: 'Step by step', hint: 'Asks at the script, voice, characters, frames and finished video' }, { id: 'ask', name: 'Ask me first', hint: 'Asks at the script and the preview' }, { id: 'auto', name: 'Autopilot', hint: 'No questions' }];
export const MODE_NAME = { steps: 'Step by step', ask: 'Asks first', auto: 'Autopilot' };

const nice = (n) => String(n).replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
/** every drawing in the video with the lines it appears in, the most used first */
export function castOf(scenes) { const m = new Map(); scenes.forEach((s, i) => { if (s.visual?.file) return; for (const n of new Set((s.visual?.items || []).map((x) => x.icon).filter(Boolean))) m.set(n, [...(m.get(n) || []), i]); }); return [...m].map(([name, at]) => ({ name, at })).sort((a, b) => b.at.length - a.at.length || a.at[0] - b.at[0]); }
/** ask the writer for other pictures; the spoken words stay */
const Ask = ({ v, can, send, hint }) => can && S.data.settings.provider !== 'none' && h('div', { class: 'change' }, h(Text, { id: 'redraw', label: 'Ask for changes in your own words', rows: 1, value: v.redraw || '', maxlength: 2000, placeholder: hint, onInput: (x) => { v.redraw = x; draw(); } }), h(Btn, { busy: v.busy === 'redraw', disabled: !v.redraw?.trim(), onclick: send }, 'Change'));

export function Cast({ v, can, starts, seek, swap, edit, send }) {
  const list = castOf(v.scenes), lib = library(), own = v.scenes.map((s, i) => [s.visual?.file, i]).filter((x) => x[0]), find = v.find || '', hits = v.swap && find.trim() ? (lib?.search(find.trim(), 24) || []) : [];
  return h('div', { class: 'stack' }, h('p', { class: 'hint' }, 'Everyone and everything that appears. Change one here and it changes in every line it appears in.'),
    h('div', { class: 'cast' }, list.map((c) => h('article', { key: c.name, class: v.swap === c.name ? 'open' : '' }, Pic({ name: c.name, s: 72 }), h('b', {}, nice(c.name)), h('div', { class: 'cast-at' }, c.at.slice(0, 6).map((i) => h('button', { key: i, type: 'button', title: `Show line ${i + 1}`, onclick: () => seek((starts[i] || 0) + 0.8) }, clock(starts[i] || 0))), c.at.length > 6 && h('span', {}, `+${c.at.length - 6}`)), can && h(Btn, { small: true, 'aria-label': `Change ${nice(c.name)}`, onclick: () => { v.swap = v.swap === c.name ? '' : c.name; v.find = ''; draw(); } }, v.swap === c.name ? 'Close' : 'Change')))),
    !list.length && h('p', { class: 'hint' }, 'This video uses words, charts or your own files only, no drawings.'),
    can && v.swap && list.some((c) => c.name === v.swap) && h('div', { class: 'swap', key: `swap-${v.swap}` }, h(Text, { id: 'swap', label: `Use instead of ${nice(v.swap)}`, value: find, placeholder: 'Search the drawings: fox, detective, robot', onInput: (x) => { v.find = x; draw(); } }), find.trim() && (hits.length ? h('div', { class: 'swap-grid' }, hits.map((n) => h('button', { key: n, type: 'button', title: nice(n), onclick: () => swap(v.swap, n) }, Pic({ name: n, s: 44 }), h('span', {}, nice(n))))) : h('p', { class: 'hint' }, 'No drawing found. Try a simpler word.'))),
    own.length > 0 && h('p', { class: 'hint' }, `Your own files are used in ${own.length === 1 ? 'line' : 'lines'} ${own.map((x) => x[1] + 1).join(', ')}.`), can && h('p', { class: 'hint' }, 'To use your own photo or clip for a line, ', h('button', { type: 'button', class: 'link', onclick: edit }, 'open the script'), ' and press the picture of that line.'), Ask({ v, can, send, hint: 'For example: make the main character a fox, show a map in line 3' }));
}

const SOME = 12;
export function Frames({ v, d, can, starts, seek, Form, send }) {
  const F = v.film, n = v.scenes.length, all = v.allFrames || n <= SOME, pick = all ? v.scenes.map((_, i) => i) : [...new Set(Array.from({ length: SOME }, (_, k) => Math.round((k * (n - 1)) / (SOME - 1))))]; if (!F) return null; const same = F.story.scenes.length === n, at = (i) => { const s = starts[i] || 0, e = starts[i + 1] ?? F.timing.duration; return Math.min(F.timing.duration - 0.05, s + (e - s) * 0.62); };
  return h('div', { class: 'stack' }, h('p', { class: 'hint' }, can ? 'One frame from each moment. Press a frame to change its picture.' : 'One frame from each moment.'), h('div', { class: `frames ${d.format}` }, pick.map((i) => h('button', { key: i, type: 'button', class: v.open === i ? 'on' : '', 'aria-label': `Line ${i + 1}: ${v.scenes[i].say || v.scenes[i].visual?.title || ''}`, 'aria-pressed': String(v.open === i), onclick: () => { v.open = v.open === i ? -1 : i; seek(at(i)); draw(); } }, same && h(Still, { ratio: d.format === 'long' ? '16/9' : '9/16', id: `frame|${v.id}|${v.filmAt}|${i}`, make: frameOf(F, at(i), { width: d.format === 'long' ? 260 : 150 }) }), h('span', {}, h('b', {}, clock(starts[i] || 0)), v.scenes[i].say || v.scenes[i].visual?.title)))),
    !all && h('div', { class: 'line' }, h(Btn, { small: true, onclick: () => { v.allFrames = true; draw(); } }, `Show all ${n} frames`)), can && v.open >= 0 && v.scenes[v.open] && h('div', { class: 'frame-form', key: `form-${v.open}` }, h('b', {}, `Line ${v.open + 1}: ${v.scenes[v.open].say || 'chapter'}`), Form(v.open)), Ask({ v, can, send, hint: 'For example: darker backgrounds at night, show the ship bigger in line 4' }));
}
