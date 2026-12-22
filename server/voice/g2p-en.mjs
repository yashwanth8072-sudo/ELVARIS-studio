// English text → Kokoro phonemes. A JavaScript port of misaki's English G2P (hexgrad/misaki, Apache-2.0), with a small
// rule-based part-of-speech guesser in place of spaCy. Words the dictionaries don't know go to eSpeak NG (see g2p.mjs).
import fs from 'node:fs';
import zlib from 'node:zlib';
import { cardinal, ordinal, year, decimal } from './numbers.mjs';

const P1 = 'ˈ', P2 = 'ˌ';
const VOWELS = new Set('AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻ'), CONSONANTS = new Set('bdfhjklmnpstvwzðŋɡɹɾʃʒʤʧθ');
const NON_QUOTE = new Set(';:,.!?—…'), PUNCTS = new Set(';:,.!?—…"“”');
const JUNK = new Set("',-._‘’/");
const TAUS = new Set('AIOWYiuæɑəɛɪɹʊʌ');
const CURRENCY = { $: ['dollar', 'cent'], '£': ['pound', 'pence'], '€': ['euro', 'cent'], '₹': ['rupee', 'paisa'], '¥': ['yen', 'yen'] };
const SYMBOLS = { '%': 'percent', '&': 'and', '+': 'plus', '@': 'at', '=': 'equals', '°': 'degrees', '×': 'times' };
const ORDS = new Set(['st', 'nd', 'rd', 'th']);
const SCALES = new Set(['hundred', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'dozen']);
const has = (s, c) => s.includes(c);
const isAlpha = (w) => /^\p{L}+$/u.test(w), isDigits = (w) => /^[0-9]+$/.test(w);

export function applyStress(ps, stress) {
  if (stress === null || stress === undefined || !ps) return ps;
  const none = !has(ps, P1) && !has(ps, P2), restress = (s) => {   // move each mark to just before the vowel it belongs to
    const a = [...s], out = a.map((c, i) => [i, c]);
    a.forEach((c, i) => { if (c === P1 || c === P2) { let j = i; while (j < a.length && !VOWELS.has(a[j])) j++; if (j < a.length) out[i] = [j - 0.5, c]; } });
    return out.sort((x, y) => x[0] - y[0]).map((x) => x[1]).join('');
  };
  const voiced = [...ps].some((c) => VOWELS.has(c));
  if (stress < -1) return ps.replaceAll(P1, '').replaceAll(P2, '');
  if (stress === -1 || ((stress === 0 || stress === -0.5) && has(ps, P1))) return ps.replaceAll(P2, '').replaceAll(P1, P2);
  if ((stress === 0 || stress === 0.5 || stress === 1) && none) return voiced ? restress(P2 + ps) : ps;
  if (stress >= 1 && !has(ps, P1) && has(ps, P2)) return ps.replaceAll(P2, P1);
  if (stress > 1 && none) return voiced ? restress(P1 + ps) : ps;
  return ps;
}

const parentTag = (t) => (!t ? t : t.startsWith('VB') ? 'VERB' : t.startsWith('NN') ? 'NOUN' : /^(ADV|RB)/.test(t) ? 'ADV' : /^(ADJ|JJ)/.test(t) ? 'ADJ' : t);
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();

class Lexicon {
  constructor(file, british) {
    const raw = JSON.parse(zlib.brotliDecompressSync(fs.readFileSync(file)).toString('utf8'));
    this.british = british; this.gold = this.map(raw.gold); this.silver = this.map(raw.silver);
  }
  map(d) {   // "word" also answers to "Word", and a name answers to its lower-case form
    const m = new Map(Object.entries(d));
    for (const [k, v] of Object.entries(d)) {
      if (k.length < 2) continue;
      const lo = k.toLowerCase(), up = cap(k);
      if (k === lo) { if (k !== up && !m.has(up)) m.set(up, v); } else if (k === up && !m.has(lo)) m.set(lo, v);
    }
    return m;
  }
  spell(word) {   // letter by letter: FBI
    const parts = [...word].filter((c) => /\p{L}/u.test(c)).map((c) => this.gold.get(c.toUpperCase()));
    if (!parts.length || parts.some((p) => !p)) return null;
    const ps = applyStress(parts.map((p) => (typeof p === 'string' ? p : p.DEFAULT)).join(''), 0), i = ps.lastIndexOf(P2);
    return i < 0 ? ps : ps.slice(0, i) + P1 + ps.slice(i + 1);
  }
  special(word, tag, stress, ctx) {
    if (word in SYMBOLS) return this.lookup(SYMBOLS[word], null, null, ctx);
    if (word.replace(/^\.+|\.+$/g, '').includes('.') && isAlpha(word.replaceAll('.', '')) && Math.max(...word.split('.').map((s) => s.length)) < 3) return this.spell(word);
    if (word === 'a' || word === 'A') return tag === 'DT' ? 'ɐ' : 'ˈA';
    if (/^(am|Am|AM)$/.test(word)) {
      if (tag && tag.startsWith('NN')) return this.spell(word);
      return ctx.vowel === null || word !== 'am' || (stress && stress > 0) ? this.str('am') : 'ɐm';
    }
    if (/^(an|An|AN)$/.test(word)) return word === 'AN' && tag && tag.startsWith('NN') ? this.spell(word) : 'ɐn';
    if (word === 'I' && tag === 'PRP') return P2 + 'I';
    if (/^(by|By|BY)$/.test(word) && parentTag(tag) === 'ADV') return 'bˈI';
    if (/^(to|To)$/.test(word) || (word === 'TO' && (tag === 'TO' || tag === 'IN'))) return ctx.vowel === null ? this.str('to') : ctx.vowel ? 'tʊ' : 'tə';
    if (/^(in|In)$/.test(word) || (word === 'IN' && tag !== 'NNP')) return (ctx.vowel === null || tag !== 'IN' ? P1 : '') + 'ɪn';
    if (/^(the|The)$/.test(word) || (word === 'THE' && tag === 'DT')) return ctx.vowel === true ? 'ði' : 'ðə';
    if (/^vs\.?$/i.test(word)) return this.lookup('versus', null, null, ctx);
    if (/^used$/i.test(word)) { const u = this.gold.get('used'); return (tag === 'VBD' || tag === 'JJ') && ctx.to ? u.VBD : u.DEFAULT; }
    return null;
  }
  str(w) { const v = this.gold.get(w); return typeof v === 'string' ? v : v.DEFAULT; }
  known(word) {
    if (this.gold.has(word) || word in SYMBOLS || this.silver.has(word)) return true;
    if (!/^[A-Za-z]+$/.test(word)) return false;
    if (word.length === 1) return true;
    if (word === word.toUpperCase() && this.gold.has(word.toLowerCase())) return true;
    return word.slice(1) === word.slice(1).toUpperCase();
  }
  lookup(word, tag, stress, ctx) {
    let nnp = null;
    if (word === word.toUpperCase() && !this.gold.has(word)) { word = word.toLowerCase(); nnp = tag === 'NNP'; }
    let ps = this.gold.get(word);
    if (ps === undefined && !nnp) ps = this.silver.get(word);
    if (ps && typeof ps === 'object') {
      if (ctx && ctx.vowel === null && 'None' in ps) tag = 'None';
      else if (!(tag in ps)) tag = parentTag(tag);
      ps = ps[tag] ?? ps.DEFAULT;
    }
    if (ps === undefined || ps === null || (nnp && !has(ps, P1))) { const s = this.spell(word); if (s) return s; }
    return ps ? applyStress(ps, stress) : null;
  }
  _s(st) {
    if (!st) return null; const c = st.at(-1);
    return has('ptkfθ', c) ? st + 's' : has('szʃʒʧʤ', c) ? st + (this.british ? 'ɪ' : 'ᵻ') + 'z' : st + 'z';
  }
  _ed(st) {
    if (!st) return null; const c = st.at(-1);
    if (has('pkfθʃsʧ', c)) return st + 't';
    if (c === 'd') return st + (this.british ? 'ɪ' : 'ᵻ') + 'd';
    if (c !== 't') return st + 'd';
    if (this.british || st.length < 2) return st + 'ɪd';
    return TAUS.has(st.at(-2)) ? st.slice(0, -1) + 'ɾᵻd' : st + 'ᵻd';
  }
  _ing(st) {
    if (!st) return null;
    if (this.british) { if (has('əː', st.at(-1))) return null; } else if (st.length > 1 && st.at(-1) === 't' && TAUS.has(st.at(-2))) return st.slice(0, -1) + 'ɾɪŋ';
    return st + 'ɪŋ';
  }
  stemS(w, tag, stress, ctx) {
    if (w.length < 3 || !w.endsWith('s')) return null; let st;
    if (!w.endsWith('ss') && this.known(w.slice(0, -1))) st = w.slice(0, -1);
    else if ((w.endsWith("'s") || (w.length > 4 && w.endsWith('es') && !w.endsWith('ies'))) && this.known(w.slice(0, -2))) st = w.slice(0, -2);
    else if (w.length > 4 && w.endsWith('ies') && this.known(w.slice(0, -3) + 'y')) st = w.slice(0, -3) + 'y'; else return null;
    return this._s(this.lookup(st, tag, stress, ctx));
  }
  stemEd(w, tag, stress, ctx) {
    if (w.length < 4 || !w.endsWith('d')) return null; let st;
    if (!w.endsWith('dd') && this.known(w.slice(0, -1))) st = w.slice(0, -1);
    else if (w.length > 4 && w.endsWith('ed') && !w.endsWith('eed') && this.known(w.slice(0, -2))) st = w.slice(0, -2); else return null;
    return this._ed(this.lookup(st, tag, stress, ctx));
  }
  stemIng(w, tag, stress, ctx) {
    if (w.length < 5 || !w.endsWith('ing')) return null; let st; const b = w.slice(0, -3);
    if (w.length > 5 && this.known(b)) st = b; else if (this.known(b + 'e')) st = b + 'e';
    else if (w.length > 5 && /([bcdgklmnprstvxz])\1ing$|cking$/.test(w) && this.known(w.slice(0, -4))) st = w.slice(0, -4); else return null;
    return this._ing(this.lookup(st, tag, stress, ctx));
  }
  word(word, tag, stress, ctx) {
    const sp = this.special(word, tag, stress, ctx); if (sp) return sp;
    const wl = word.toLowerCase(), G = this.gold, S = this.silver;
    if (word.length > 1 && isAlpha(word.replaceAll("'", '')) && word !== wl && (tag !== 'NNP' || word.length > 7) && !G.has(word) && !S.has(word)
      && (word === word.toUpperCase() || word.slice(1) === word.slice(1).toLowerCase())
      && (G.has(wl) || S.has(wl) || this.stemS(wl, tag, stress, ctx) || this.stemEd(wl, tag, stress, ctx) || this.stemIng(wl, tag, stress, ctx))) word = wl;
    if (this.known(word)) return this.lookup(word, tag, stress, ctx);
    if (word.endsWith("s'") && this.known(word.slice(0, -2) + "'s")) return this.lookup(word.slice(0, -2) + "'s", tag, stress, ctx);
    if (word.endsWith("'") && this.known(word.slice(0, -1))) return this.lookup(word.slice(0, -1), tag, stress, ctx);
    return this.stemS(word, tag, stress, ctx) || this.stemEd(word, tag, stress, ctx) || this.stemIng(word, tag, stress ?? 0.5, ctx);
  }
  number(word, currency, head) {
    const suf = (word.match(/[a-z']+$/) || [null])[0]; if (suf) word = word.slice(0, -suf.length);
    const out = [], N = (w, st = null) => this.lookup(w, null, st, null);
    if (word.startsWith('-')) { out.push(N('minus')); word = word.slice(1); }
    const say = (words) => { for (const w of words) if (w !== 'and') out.push(w === 'oh' ? this.lookup('oh', null, null, null) : N(w, w === 'point' ? -2 : null)); };
    const digits = (s) => { for (const d of s) say(cardinal(d)); };
    if (isDigits(word) && ORDS.has(suf)) say(ordinal(word));
    else if (!out.length && word.length === 4 && !(currency in CURRENCY) && isDigits(word)) say(year(word));
    else if (!head && !word.includes('.')) {
      const n = word.replaceAll(',', '');
      if (n[0] === '0' || n.length > 3) digits(n);
      else if (n.length === 3 && !n.endsWith('00')) { say(cardinal(n[0])); if (n[1] === '0') { out.push(this.lookup('O', null, -2, null)); say(cardinal(n[2])); } else say(cardinal(n.slice(1))); } else say(cardinal(n));
    } else if (word.split('.').length > 2 || !head) {
      for (const n of word.replaceAll(',', '').split('.')) { if (!n) continue; if (n[0] === '0' || (n.length !== 2 && /[^0]/.test(n.slice(1)))) digits(n); else say(cardinal(n)); }
    } else if (currency in CURRENCY && (!word.includes('.') || word.split('.')[1].length < 3)) {
      let pairs = word.replaceAll(',', '').split('.').map((n, i) => [n ? n : '0', CURRENCY[currency][i]]);
      if (pairs.length > 1) { if (+pairs[1][0] === 0) pairs = pairs.slice(0, 1); else if (+pairs[0][0] === 0) pairs = pairs.slice(1); }
      pairs.forEach(([n, unit], i) => { if (i) out.push(N('and')); say(cardinal(String(+n))); out.push(+n !== 1 && !/^(pence|yen|paisa)$/.test(unit) ? this.stemS(unit + 's', null, null, null) : N(unit)); });
    } else {
      const n = word.replaceAll(',', '');
      if (n.includes('.')) say(n[0] === '.' ? ['point', ...[...n.slice(1)].flatMap((d) => cardinal(d))] : decimal(n)); else say(ORDS.has(suf) ? ordinal(n) : cardinal(n));
    }
    if (!out.length || out.some((p) => !p)) return null;
    const ps = out.join(' ');
    return suf === 's' || suf === "'s" ? this._s(ps) : suf === 'ed' || suf === "'d" ? this._ed(ps) : suf === 'ing' ? this._ing(ps) : ps;
  }
  isNumber(word, head) {
    if (!/[0-9]/.test(word)) return false;
    const w = word.replace(/(ing|'d|ed|'s|st|nd|rd|th|s)$/, '');
    return [...w].every((c, i) => /[0-9.,]/.test(c) || (head && i === 0 && c === '-'));
  }
  get(tok, ctx) {
    const word = tok.text.replace(/[‘’]/g, "'").normalize('NFKC');
    const stress = word === word.toLowerCase() ? null : word === word.toUpperCase() ? 2 : 0.5;
    let ps = this.word(word, tok.tag, stress, ctx);
    if (ps) {
      if (tok.currency) { const u = CURRENCY[tok.currency][0]; ps += ' ' + (u === 'yen' ? this.lookup('yen', null, null, null) : this.stemS(u + 's', null, null, null)); }
      return ps;
    }
    if (this.isNumber(word, tok.head)) return this.number(word, tok.currency, tok.head);
    return null;
  }
}

// ── part-of-speech guesses, only as good as the ~800 two-way words ("record", "live", "close") need ─────────────────
const DET = new Set("the a an this that these those my your his her its our their whose every each some any no another one's first second third last next single whole entire own same other of".split(' '));
const PREV_VERB = new Set("to can could will would shall should may might must do does did don't doesn't didn't can't cannot won't couldn't wouldn't shouldn't let's please i you we they who and never always also just really still actually cannot i'll you'll we'll they'll he'll she'll it'll i'd you'd we'd they'd he'd she'd".split(' '));
const HAVE_BE = new Set("have has had haven't hasn't hadn't having is are was were be been being isn't aren't wasn't weren't get gets got i've you've we've they've he's she's it's i'm you're we're they're that's".split(' '));
const PREP = new Set('in on at by with from into onto over under about after before between through during without within against toward towards like as for near inside outside behind beyond across around'.split(' '));
const PRON3 = new Set('he she it'.split(' '));
const BE = new Set("is are was were be been being isn't aren't wasn't weren't it's that's he's she's they're we're you're i'm".split(' '));

const THAT_NOUN = /^(night|day|book|moment|way|time|point|number|place|man|woman|thing|kind|year|guy|money|house|city|door|room|story|question|same|one|much|big|far|week|month|morning|person|object|signal|word|idea|feeling|sound|light|line|ship|island|tiny|little|single|very|exact|old|small)$/;
const ABBR = new Set('dr mr mrs ms st prof jr sr vs gen capt lt sgt rev hon'.split(' '));
function guessTag(toks, i) {
  const w = toks[i].text, lw = w.toLowerCase(), P = toks[i - 1], N = toks[i + 1];
  const prev = P && !P.endsClause ? P.text.toLowerCase() : null, next = N && !toks[i].endsClause ? N.text.toLowerCase() : null, prev2 = toks[i - 2] && P && !P.endsClause && !toks[i - 2].endsClause ? toks[i - 2].text.toLowerCase() : null;
  if (/^[0-9][0-9.,]*$/.test(w) || (SCALES.has(lw) && prev && /[0-9]$/.test(prev))) return 'CD';
  if (lw === 'a' || lw === 'an' || lw === 'the') return 'DT';
  if (w === 'I') return 'PRP';
  if (lw === 'to') return 'TO';
  if (lw === "that's") return prev ? 'IN' : 'DT';
  if (lw === 'that') return !next || (next && THAT_NOUN.test(next)) || (/^(and|but|so|or)$/.test(prev || '') && /^(is|was|means)$/.test(next || '')) || (prev && PREP.has(prev)) || (!prev && /^(is|was|means|makes|made|one|sounds|night|day|year|moment|same|single|would|could|will|might|leaves|leads)$/.test(next || '')) || (prev && /^(do|did|does|done|all|just|like|than|say|said)$/.test(prev)) ? 'DT' : 'IN';
  if (PREP.has(lw)) return (lw === 'in' || lw === 'by') && !next ? 'RP' : 'IN';
  if (lw === 'used') return next === 'to' && !(prev && BE.has(prev)) ? 'VBD' : 'VBN';
  if (w.length > 1 && w === w.toUpperCase() && /^[A-Z]+$/.test(w)) return 'NNP';
  const ed = lw === 'read', obj = next && (DET.has(next) || /^[0-9]/.test(next) || /^(it|them|him|me|us|you|yourself|that|there)$/.test(next));
  if (prev) {
    if (HAVE_BE.has(prev) || (HAVE_BE.has(prev2) && /^(not|never|always|been|just|also|already|really)$/.test(prev))) return ed ? 'VBN' : BE.has(prev) || BE.has(prev2) ? 'JJ' : 'VBN';
    if (prev === 'to' && prev2 && /^(due|according|thanks|from|close|next|back|down|up|led|leads|lead|get|got|access|response)$/.test(prev2)) return 'NN';
    if (PREV_VERB.has(prev)) { if (prev === 'and' && prev2 && !/ed$|s$/.test(prev2)) return /^(live|record|use|close|present|object|project)$/.test(lw) ? 'VB' : 'NN'; return ed && /^(i|you|we|they|who|and)$/.test(prev) ? 'VBD' : 'VB'; }
    if (PRON3.has(prev)) return ed ? 'VBD' : lw.endsWith('s') || lw.endsWith('ed') ? 'VBZ' : 'NN';
    if (DET.has(prev) || /[0-9]$/.test(prev) || prev.endsWith("'s")) return next && !/^(of|in|on|is|was|are|were|has|had|to|and|that|for|from|with|at|by|or|as|can|will|would|could|than|when|because|but|so)$/.test(next) && /^(live|close|separate|present|perfect|content|moderate|deliberate|elaborate|alternate|duplicate|appropriate|intimate|frequent|absent|compact|invalid)$/.test(lw) ? 'JJ' : 'NN';
    if (PREP.has(prev)) return 'NN';
    if (obj && next !== 'of' && next !== 'own' && (lw.endsWith('s') || (/[^s]s$/.test(prev) && !/^(this|its|has|was|is|his|yes|us|always|perhaps|plus|times)$/.test(prev)))) return lw.endsWith('s') ? 'VBZ' : 'VBP';
    if (/^(it|them|him|me|us)$/.test(next || '')) return 'VBP';
  } else if (/^(use|record|present|close|live|separate|estimate|project|object|contrast|import|export|read|house|abuse)$/.test(lw) && next && (DET.has(next) || /^(it|them|him|me|us|yourself)$/.test(next))) return 'VB';
  if (next && (DET.has(next) && next !== 'of') && lw.endsWith('s')) return 'VBZ';
  return /^[A-Z]/.test(w) && prev ? 'NNP' : 'NN';
}

const SUBTOKEN = /^['‘’]+|\p{Lu}(?=\p{Lu}\p{Ll})|(?:^-)?(?:[0-9]?[,.]?[0-9])+|[-_]+|['‘’]{2,}|\p{L}*?(?:['‘’]\p{L})*?\p{Ll}(?=\p{Lu})|\p{L}+(?:['‘’]\p{L})*|[^-_\p{L}'‘’0-9]|['‘’]+$/gu;
const weight = (ps) => [...ps].reduce((a, c) => a + (has('AIOQWYʤʧ', c) ? 2 : 1), 0);

export class EnglishG2P {
  /** fallback(words[]) → Promise<Map(word → phonemes)> for words no dictionary knows */
  constructor({ file, british = false, fallback }) { this.lex = new Lexicon(file, british); this.fallback = fallback; this.british = british; }

  /** → [{ text, ps }] one entry per whitespace-separated word of `text`; ps carries the punctuation that shapes the intonation */
  async words(text) {
    const raw = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const toks = raw.map((r) => {
      let s = r.replace(/\.\.\./g, '…').replace(/--+/g, '—'), lead = '', tail = '', cur = null;
      if (/^[-–—]+$/.test(s)) return { raw: r, text: '', lead: '—', tail: '', endsClause: true };
      let m = s.match(/^["“”'‘’«([{¿¡]+/); if (m && !/^['‘’](?:\d0s|tis|twas|em|cause|til)/i.test(s)) { lead = m[0].replace(/["“”«]/g, '“').replace(/[([{]/g, '(').replace(/['‘’¿¡]/g, ''); s = s.slice(m[0].length); }
      m = s.match(/["“”'’»)\]};:,.!?…—–*]+$/);
      if (m) {
        let t = m[0], core = s.slice(0, -t.length);
        if (/^(?:\p{L}\.)+\p{L}$/u.test(core) && t[0] === '.') { core += '.'; t = t.slice(1); }                       // U.S. keeps its dots
        if (/s$/.test(core) && /^['’]/.test(t) && !lead.includes('“')) { core += "'"; t = t.slice(1); }           // the scientists' lab
        if (ABBR.has(core.toLowerCase()) && t[0] === '.') t = t.slice(1);                                          // Dr. Ehman is not the end of a sentence
        s = core; tail = [...t].map((c) => (has('"“”»', c) ? '”' : has(')]}', c) ? ')' : c === '–' ? '—' : c)).filter((c) => PUNCTS.has(c) || c === ')').join('');
      }
      m = s.match(/^([$£€₹¥])(?=[\d.])/); if (m) { cur = m[1]; s = s.slice(1); }
      s = s.replace(/^(\d[\d,.]*)([$£€₹¥])$/, (_, n, c) => { cur = c; return n; });
      return { raw: r, text: s, lead, tail, currency: cur, endsClause: /[;:,.!?…—]/.test(tail) };
    });
    toks.forEach((t, i) => { t.tag = t.text ? guessTag(toks, i) : ':'; });
    toks.forEach((t, i) => {   // "$3.5 billion": the currency is said after the last number word
      if (!t.currency) return; let j = i; while (!toks[j].tail && toks[j + 1] && toks[j + 1].text && (SCALES.has(toks[j + 1].text.toLowerCase()))) j++;
      if (j > i) { toks[j].currency = t.currency; t.currency = null; }
    });
    const missing = new Set(), ctx0 = () => ({ vowel: null, to: false });
    const run = (oov) => {
      let ctx = ctx0();
      for (let i = toks.length - 1; i >= 0; i--) {
        const t = toks[i];
        if (!t.text) { t.ps = ''; ctx = { vowel: null, to: false }; continue; }
        if (t.endsClause) ctx = { vowel: null, to: false };
        const bare = t.text.replace(/[‘’]/g, "'");
        t.ps = this.unit(t, bare, ctx, missing, oov);
        const first = [...(t.ps || '')].find((c) => VOWELS.has(c) || CONSONANTS.has(c) || NON_QUOTE.has(c));
        ctx = { vowel: first === undefined ? ctx.vowel : NON_QUOTE.has(first) ? null : VOWELS.has(first), to: /^to$/i.test(bare) };
        if (t.lead.includes('—')) ctx = ctx0();
      }
    };
    run(null);
    if (missing.size && this.fallback) run(await this.fallback([...missing]));
    return toks.map((t) => ({ text: t.raw, ps: (t.lead + (t.ps || '') + t.tail).replace(/ɾ/g, 'T').replace(/ʔ/g, 't') }));
  }

  unit(t, bare, ctx, missing, oov) {
    const whole = this.lex.get({ text: bare, tag: t.tag, currency: t.currency, head: true }, ctx);
    if (whole) return whole;
    const parts = (bare.match(SUBTOKEN) || [bare]).map((x) => ({ text: x, ps: null }));
    let left = 0, right = parts.length, c = { ...ctx }, unknown = false;
    while (left < right) {
      const seg = parts.slice(left, right), text = seg.map((p) => p.text).join('');
      const ps = seg.some((p) => p.ps !== null) ? null : this.lex.get({ text, tag: t.tag === 'CD' && !/\d/.test(text) ? 'NN' : t.tag, currency: right === parts.length ? t.currency : null, head: left === 0 }, c);
      if (ps) { seg[0].ps = ps; for (const p of seg.slice(1)) p.ps = ''; const f = [...ps].find((q) => VOWELS.has(q) || CONSONANTS.has(q)); if (f) c = { vowel: VOWELS.has(f), to: false }; right = left; left = 0; }
      else if (left + 1 < right) left++;
      else { right--; const p = parts[right]; if (p.ps === null) { if ([...p.text].every((q) => JUNK.has(q))) p.ps = ''; else { unknown = true; if (/\p{L}/u.test(p.text)) { missing.add(p.text); p.ps = oov?.get(p.text) ?? ''; } else p.ps = ''; } } left = 0; }
    }
    if (unknown && parts.length > 1 && !/[-/_]/.test(bare) && /^\p{L}+(?:'\p{L}+)?$/u.test(bare)) { missing.add(bare); return oov?.get(bare) ?? ''; }   // CamelCase names: say them whole
    const said = parts.filter((p) => p.ps);
    const kinds = new Set([...bare].filter((q) => !JUNK.has(q)).map((q) => (/\p{L}/u.test(q) ? 0 : /\d/.test(q) ? 1 : 2)));
    if (bare.includes('/') || kinds.size > 1) return said.map((p) => p.ps).join(' ');
    if (said.length === 2 && parts.find((p) => p.ps).text.length === 1) said[1].ps = applyStress(said[1].ps, -0.5);
    else if (said.length >= 2 && said.filter((p) => has(p.ps, P1)).length > Math.floor((said.length + 1) / 2)) {
      said.map((p, i) => [has(p.ps, P1) ? 1 : 0, weight(p.ps), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).slice(0, Math.floor(said.length / 2)).forEach(([, , i]) => { said[i].ps = applyStress(said[i].ps, -0.5); });
    }
    return said.map((p) => p.ps).join('');
  }
}
