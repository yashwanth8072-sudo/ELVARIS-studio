// A short example film that shows the chosen settings at once, before there is a script.
import { cleanOptions, cleanWatermark, resolve, filmSettings } from './options.mjs';
import { getSkill } from './skills.mjs';
import { getSettings } from './store.mjs';
import { highlightsIn } from './writer/director.mjs';
import { voicePace } from './voice/voices.mjs';
import { estimate, pageTiming } from '../engine/estimate.js';

const say = {
  en: ['Honey never spoils.', 'Jars from ancient Egypt were still good after three thousand years.', 'It is only about seventeen percent water,', 'so nothing can live in it.', (c) => `Follow ${c} for more.`],
  hi: ['शहद कभी खराब नहीं होता।', 'प्राचीन मिस्र के घड़ों का शहद तीन हज़ार साल बाद भी अच्छा था।', 'इसमें केवल सत्रह प्रतिशत पानी होता है,', 'इसलिए इसमें कुछ भी जीवित नहीं रह सकता।', (c) => `ऐसी और बातों के लिए ${c} को फ़ॉलो करें।`],
  es: ['La miel nunca se estropea.', 'Las jarras del antiguo Egipto seguían buenas después de tres mil años.', 'Solo tiene un diecisiete por ciento de agua,', 'así que nada puede vivir en ella.', (c) => `Sigue a ${c} para ver más.`],
  fr: ['Le miel ne se gâte jamais.', 'Des jarres de l’Égypte ancienne étaient encore bonnes après trois mille ans.', 'Il ne contient que dix-sept pour cent d’eau,', 'donc rien ne peut y vivre.', (c) => `Suivez ${c} pour en voir plus.`],
  it: ['Il miele non va mai a male.', 'I vasi dell’antico Egitto erano ancora buoni dopo tremila anni.', 'Contiene solo il diciassette per cento di acqua,', 'quindi niente può viverci.', (c) => `Segui ${c} per saperne di più.`],
  pt: ['O mel nunca estraga.', 'Jarros do antigo Egito ainda estavam bons depois de três mil anos.', 'Ele tem só dezessete por cento de água,', 'então nada consegue viver nele.', (c) => `Siga ${c} para ver mais.`],
};
const LABEL = { en: ['3,000 years old', 'water in honey', 'Dry sugar'], hi: ['3,000 साल पुराना', 'शहद में पानी', 'सूखी चीनी'], es: ['3.000 años', 'agua en la miel', 'Azúcar seco'], fr: ['3 000 ans', 'd’eau dans le miel', 'Sucre sec'], it: ['3.000 anni', 'acqua nel miele', 'Zucchero secco'], pt: ['3.000 anos', 'água no mel', 'Açúcar seco'] };
/** → { story, timing, settings, final } for the live picture */
export function demoFilm({ options, style = '', channel, watermark }) {
  const o = cleanOptions(options || channel.options), skill = getSkill(style || (o.style !== 'auto' ? o.style : '')) || getSkill('true-story'), R = resolve(o, skill, { seed: 1 }), T = say[R.lang] || say.en, L = LABEL[R.lang] || LABEL.en, name = channel.name || 'Your channel';
  const pics = [{ type: 'hero', items: [{ icon: 'honey pot', motion: 'glow' }] }, { type: 'setting', place: 'desert', items: [{ icon: 'pyramid' }, { icon: 'amphora', label: L[0] }] }, { type: 'stat', unit: '%', items: [{ label: L[1], value: 17, icon: 'droplet' }] }, { type: 'change', items: [{ icon: 'microbe', motion: 'shake' }, { icon: 'honey pot', label: L[2], motion: 'still' }] }, { type: 'cta', items: [] }];
  const scenes = T.map((s, i) => ({ say: typeof s === 'function' ? s(name) : s, visual: pics[i] })).slice(0, R.cta ? 5 : 4); if (R.layout) scenes.forEach((s, i) => { s.emphasis = i ? highlightsIn(s.say) : []; }); const timing = R.layout ? pageTiming(scenes.map((s) => s.say), R.seconds) : estimate(scenes.map((s) => ({ text: s.say, pause: 0 })), { rate: R.pace / voicePace(R.voice, getSettings().paces) });
  return { story: { format: o.format, look: R.look, lang: R.lang, channel: name, seed: 5, scenes }, timing, settings: filmSettings(R, cleanWatermark(watermark || channel.watermark, name)), final: { look: R.look, captions: R.captions.style, voice: R.voice, music: R.music, pace: R.pace, layout: R.layout }, real: false };
}
