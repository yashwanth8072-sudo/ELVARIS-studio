// Developer tool: packs Microsoft Fluent Emoji (MIT) into one small file the studio can read object by object.
//   node tools/build-objects.mjs <node_modules folder that has @iconify-json/fluent-emoji and emojibase-data>
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const NM = process.argv[2];
const OUT = path.resolve('assets/objects');
const J = JSON.parse(fs.readFileSync(path.join(NM, '@iconify-json/fluent-emoji/icons.json'), 'utf8'));
const E = JSON.parse(fs.readFileSync(path.join(NM, 'emojibase-data/en/data.json'), 'utf8'));
const G = JSON.parse(fs.readFileSync(path.join(NM, 'emojibase-data/meta/groups.json'), 'utf8'));
const slug = (s) => s.toLowerCase().replace(/[’'“”".,:()!]/g, '').replace(/&/g, 'and').replace(/ñ/g, 'n').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const byName = new Map();
for (const e of E) byName.set(slug(e.label), e);

const TONE = /-(light|medium-light|medium|medium-dark|dark)$/;
const names = Object.keys(J.icons).filter((n) => !TONE.test(n)).sort();
const index = {}; const chunks = []; let off = 0; const unmatched = [];
// not useful as a picture in a video: kept in the pack, hidden from the prop list
const HIDE = new Set(['keycap', 'alphanum', 'zodiac', 'geometric', 'gender', 'av-symbol', 'country-flag', 'subdivision-flag', 'transport-sign', 'religion', 'arrow', 'punctuation', 'skin-tone', 'hair-style', 'other-symbol', 'person-symbol', 'family']);
const KEEP = new Set(['recycling-symbol', 'infinity', 'question-mark', 'exclamation-mark', 'red-question-mark', 'red-exclamation-mark', 'check-mark-button', 'cross-mark', 'hollow-red-circle', 'red-circle', 'atom-symbol', 'peace-symbol', 'trident-emblem', 'fleur-de-lis', 'medical-symbol', 'footprints', 'bust-in-silhouette', 'busts-in-silhouette', 'speaking-head', 'people-hugging', 'family', 'dim-button', 'bright-button', 'play-button', 'pirate-flag', 'chequered-flag', 'triangular-flag', 'white-flag', 'crossed-flags', 'wheelchair-symbol', 'sparkle', 'copyright', 'trade-mark', 'registered', 'star-of-david', 'latin-cross', 'star-and-crescent', 'wheel-of-dharma', 'yin-yang', 'om', 'menorah', 'place-of-worship', 'currency-exchange', 'heavy-dollar-sign', 'fast-forward-button', 'repeat-button', 'down-arrow', 'up-arrow', 'antenna-bars', 'cinema', 'vibration-mode', 'loudspeaker']);
for (const n of names) {
  const ic = J.icons[n], w = ic.width || J.width || 32, h = ic.height || J.height || 32;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${ic.body}</svg>`;
  const z = zlib.brotliCompressSync(Buffer.from(svg), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: svg.length } });
  const e = byName.get(n) || byName.get(n.replace(/^(man|woman|person)-/, '')) || null;
  if (!e) unmatched.push(n);
  const sub = e && e.subgroup != null ? G.subgroups[e.subgroup] : 'other';
  const grp = e && e.group != null ? G.groups[e.group] : 'other';
  const rec = { o: off, l: z.length, t: e ? e.tags || [] : [], g: grp, s: sub };
  if (HIDE.has(sub) && !KEEP.has(n)) rec.h = 1;
  index[n] = rec; chunks.push(z); off += z.length;
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'objects.bin'), Buffer.concat(chunks));
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index));
console.log(names.length, 'objects', (off / 1e6).toFixed(1), 'MB; hidden', Object.values(index).filter((r) => r.h).length, '; no keywords', unmatched.length, unmatched.slice(0, 60).join(' '));
