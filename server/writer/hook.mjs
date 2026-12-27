// The first five seconds. Every script the studio writes opens with a spoken hook; this says what counts as one.
import { estimate } from '../../engine/estimate.js';

export const HOOK_SECONDS = 5;
/** ways to begin that are not questions, or that people often write without a question mark */
const FORMS = {
  en: ['why', 'how', 'did you know', 'this is how', 'this is why', 'this is what', 'here is how', 'here is why', "here's how", "here's why"],
  hi: ['क्यों', 'क्या आप जानते', 'इस तरह', 'ऐसे ही', 'यही वजह है', 'यही कारण है'],
  es: ['por qué', 'cómo', 'sabías que', 'así es como', 'así', 'por esto', 'por eso'],
  fr: ['pourquoi', 'comment', 'saviez-vous', 'savais-tu', 'voici comment', 'voici pourquoi', "c'est ainsi", "c'est pour ça"],
  it: ['perché', 'come', 'sapevi che', 'lo sapevi', 'ecco come', 'ecco perché'],
  pt: ['por que', 'como', 'você sabia', 'é assim que', 'é por isso que', 'veja como', 'veja por que'],
};
const spoken = (scenes) => scenes.filter((s) => s.say).slice(0, 4), END = /[.!?।]["”’»)]*(?=\s|$)/;
/** the first sentence of a script, which may run over more than one scene */
export function firstSentence(scenes) { const t = spoken(scenes).map((s) => s.say).join(' '), m = t.match(END); return (m ? t.slice(0, m.index + m[0].length) : t).trim(); }
/** how many scenes at the start hold that sentence */
export function hookScenes(scenes) { const n = firstSentence(scenes).length; let k = 0, c = 0; while (k < scenes.length && c < n) c += scenes[k].say.length + (c ? 1 : 0), k++; return k; }
/** seconds until the first sentence has been said */
export const hookSeconds = (scenes, { pace = 1, speed = 1 } = {}) => estimate([firstSentence(scenes)], { rate: speed / pace, tail: 0 }).words.at(-1)?.e || 0;
/** a question or one of the known forms, finished within the first five seconds */
export function hasHook(scenes, { lang = 'en', pace, speed } = {}) {
  const s = firstSentence(scenes), start = s.toLowerCase().replace(/’/g, "'").replace(/^[^\p{L}\p{N}]+/u, ''); if (!s) return false;
  return (/\?["”’»)]*$/.test(s) || (FORMS[lang] || FORMS.en).some((f) => start === f || start.startsWith(`${f} `))) && hookSeconds(scenes, { pace, speed }) <= HOOK_SECONDS;
}
