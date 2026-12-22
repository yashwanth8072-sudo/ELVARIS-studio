// Text → phonemes per word, for every language the studio's voices speak.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { EnglishG2P } from './g2p-en.mjs';
import { APP, DIRS } from '../paths.mjs';

export const LANGS = {
  'en-us': { name: 'English (US)', espeak: 'en-us' }, 'en-gb': { name: 'English (UK)', espeak: 'en-gb' }, hi: { name: 'Hindi', espeak: 'hi' },
  es: { name: 'Spanish', espeak: 'es' }, fr: { name: 'French', espeak: 'fr-fr' }, it: { name: 'Italian', espeak: 'it' }, pt: { name: 'Portuguese (Brazil)', espeak: 'pt-br' },
};

// ── eSpeak NG (WebAssembly) ──────────────────────────────────────────────────────────────────────────────────────────
let mod;
async function espeak(text, voice) {
  if (!mod) mod = (await import(pathToFileURL(createRequire(import.meta.url).resolve('espeak-ng')).href)).default;
  const e = await mod({ arguments: ['-q', '--ipa=1', '--tie=^', '-v', voice, '--phonout', 'out', '-f', 'in.txt'], preRun: [(m) => m.FS.writeFile('in.txt', text)], print() {}, printErr() {} });
  return e.FS.readFile('out', { encoding: 'utf8' });
}

const toKokoroEn = (ps, gb) => {   // eSpeak IPA → the phoneme alphabet Kokoro was trained on (misaki's EspeakFallback)
  for (const [a, b] of [['ʔˌn\u0329', 'ʔn'], ['ʔn\u0329', 'ʔn'], ['a^ɪ', 'I'], ['a^ʊ', 'W'], ['d^ʒ', 'ʤ'], ['e^ɪ', 'A'], ['t^ʃ', 'ʧ'], ['ɔ^ɪ', 'Y'], ['ə^l', 'ᵊl'], ['ʲo', 'jo'], ['ʲə', 'jə'],
    ...(gb ? [['e^ə', 'ɛː'], ['ə^ʊ', 'Q']] : [['o^ʊ', 'O']]), ['e', 'A'], ['ʲ', ''], ['ɚ', 'əɹ'], ['r', 'ɹ'], ['x', 'k'], ['ç', 'k'], ['ɐ', 'ə'], ['ɬ', 'l'], ['\u0303', '']]) ps = ps.replaceAll(a, b);
  ps = ps.replace(/(\S)\u0329/gu, 'ᵊ$1').replaceAll('\u0329', '');
  if (gb) ps = ps.replaceAll('iə', 'ɪə').replaceAll('i^ə', 'ɪə'); else ps = ps.replaceAll('ɜː^ɹ', 'ɜɹ').replaceAll('ɜːɹ', 'ɜɹ').replaceAll('ɜː', 'ɜɹ').replaceAll('ɪə', 'iə').replaceAll('ː', '');
  return ps.replaceAll('^', '').replaceAll('o', 'ɔ').trim();
};
const toKokoro = (ps) => {
  for (const [a, b] of [['a^ɪ', 'I'], ['a^ʊ', 'W'], ['d^z', 'ʣ'], ['d^ʒ', 'ʤ'], ['e^ɪ', 'A'], ['o^ʊ', 'O'], ['ə^ʊ', 'Q'], ['s^s', 'S'], ['t^s', 'ʦ'], ['t^ʃ', 'ʧ'], ['ɔ^ɪ', 'Y']]) ps = ps.replaceAll(a, b);
  return ps.replace(/\([a-z-]+\)/g, '').replaceAll('^', '').replaceAll('-', '').normalize('NFC').trim();
};

// a small on-disk memory of looked-up words, so a script is only looked up once
let cache, cacheFile, dirty = false;
function memory() {
  if (!cache) { cacheFile = path.join(DIRS.cache, 'pronunciations.json'); try { cache = JSON.parse(fs.readFileSync(cacheFile, 'utf8')); } catch { cache = {}; } }
  return cache;
}
const saveMemory = () => { if (!dirty) return; dirty = false; fs.mkdirSync(path.dirname(cacheFile), { recursive: true }); fs.writeFileSync(cacheFile, JSON.stringify(cache)); };

async function lookupEach(words, voice, map) {   // one word per line keeps the answer lined up with the question
  const m = memory(), out = new Map(), ask = [];
  for (const w of words) { const k = voice + '|' + w; if (k in m) out.set(w, m[k]); else ask.push(w); }
  if (ask.length) {
    const lines = (await espeak(ask.map((w) => w.replace(/[.?!,;:\n]+/g, ' ').trim() + '.').join('\n'), voice)).split('\n').map((s) => s.trim()).filter(Boolean);
    if (lines.length === ask.length) ask.forEach((w, i) => out.set(w, map(lines[i])));
    else for (const w of ask) out.set(w, map((await espeak(w, voice)).replace(/\n/g, ' ')));
    for (const w of ask) m[voice + '|' + w] = out.get(w); dirty = true; saveMemory();
  }
  return out;
}

const english = {};
function englishFor(lang) {
  const gb = lang === 'en-gb';
  return english[lang] ||= new EnglishG2P({ file: path.join(APP, 'assets/lexicon', gb ? 'gb.json.br' : 'us.json.br'), british: gb, fallback: (ws) => lookupEach(ws, gb ? 'en-gb' : 'en-us', (p) => toKokoroEn(p, gb)) });
}

/** → [{ text, ps }] : one entry per whitespace-separated word, in order */
export async function phonemize(text, lang = 'en-us') {
  if (lang.startsWith('en')) return englishFor(lang).words(text);
  const voice = LANGS[lang].espeak, raw = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const parts = raw.map((r) => {
    const m = r.match(/^([^\p{L}\p{M}\p{N}]*)(.*?)([^\p{L}\p{M}\p{N}%°₹$€£]*)$/u);
    const punct = (s) => [...s.replace(/\.\.\./g, '…').replace(/[।॥]/g, '.')].map((c) => ('"”»'.includes(c) ? '”' : c === '–' || c === '-' ? '—' : c)).filter((c) => ';:,.!?—…”'.includes(c)).join('');
    return { text: r, core: m[2], tail: punct(m[3]), lead: /["“«]/.test(m[1]) ? '“' : '' };
  });
  // whole clauses first (natural linking between words); word by word where the counts don't line up, e.g. with numbers
  const clauses = []; let cur = [];
  for (const p of parts) { cur.push(p); if (/[;:,.!?—…]/.test(p.tail)) { clauses.push(cur); cur = []; } }
  if (cur.length) clauses.push(cur);
  const speakable = clauses.map((c) => c.filter((p) => p.core));
  const lines = (await espeak(speakable.map((c) => c.map((p) => p.core).join(' ') + '.').join('\n'), voice)).split('\n').map((s) => s.trim()).filter(Boolean);
  const single = [];
  speakable.forEach((c, i) => {
    const w = lines.length === speakable.length ? toKokoro(lines[i]).split(/\s+/) : [];
    if (w.length === c.length) c.forEach((p, k) => { p.ps = w[k]; }); else single.push(...c);
  });
  if (single.length) { const got = await lookupEach([...new Set(single.map((p) => p.core))], voice, toKokoro); for (const p of single) p.ps = got.get(p.core); }
  return parts.map((p) => ({ text: p.text, ps: p.lead + (p.ps || '') + p.tail }));
}
