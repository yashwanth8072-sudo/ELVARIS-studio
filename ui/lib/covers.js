// Flat bright covers: every style keeps its own two colours and shape, so it is recognised at a glance.
import { h } from './dom.js';
import { skill } from './store.js';
import { Pic } from './controls.js';

const PAIRS = [['yellow', 'coral'], ['pink', 'yellow'], ['sky', 'lime'], ['violet', 'pink'], ['green', 'yellow'], ['coral', 'pink'], ['lime', 'green'], ['orange', 'yellow'], ['sky', 'violet'], ['violet', 'sky'], ['pink', 'coral'], ['green', 'sky']];
const FIXED = { 'zack-3d': [3, 0], 'what-if': [2, 3], 'true-story': [0, 2], 'stickman-hero': [7, 1], history: [5, 0], 'space-journey': [9, 0], 'science-simple': [4, 3], 'mind-tricks': [1, 3], 'money-stories': [6, 1], 'wild-nature': [11, 2], 'creepy-tales': [8, 2], 'deep-dive': [2, 0], 'how-to': [7, 0], 'myth-or-fact': [10, 2], 'stoic-motivation': [0, 1], 'tech-explained': [8, 1], 'top-list': [1, 0], 'unsolved-mystery': [3, 2] };
const sum = (t) => [...String(t)].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
/** two colours of the palette for any text; `i` keeps neighbours apart */
export const tone = (t, i) => PAIRS[(i ?? sum(t)) % PAIRS.length];
export const face = (id) => { const [p, s] = FIXED[id] || [sum(id) % PAIRS.length, sum(id) % 4]; return { pair: PAIRS[p], shape: s }; };
export const Cover = ({ s }) => { const f = face(s.id); return h('div', { class: `face s${f.shape}`, style: `--c:var(--${f.pair[0]});--c2:var(--${f.pair[1]})` }, h('i', {}), h('b', {}, s.title), Pic({ name: s.icon || 'clapper board', s: 110 })); };
/** a video as a small square: its thumbnail, or its style's colour while there is none */
export const Square = ({ j }) => h('span', { class: 'sq', style: j.thumb ? '' : `background:var(--${face(j.style).pair[0]})` }, j.thumb ? h('img', { src: `/api/jobs/${j.id}/thumb?v=${j.thumb}`, alt: '', loading: 'lazy' }) : Pic({ name: skill(j.style)?.icon || 'clapper board', s: 34 }));
