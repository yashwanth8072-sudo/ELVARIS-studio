// The narrators, all on this computer: no account, no cost per video. Kokoro-82M (Apache-2.0) speaks every language of the studio;
// NeuTTS-2E (Apache-2.0, `emotion`) speaks English, follows a feeling per line, and is set up separately.
export const VOICES = [
  { id: 'am_michael', name: 'Michael', lang: 'en-us', sex: 'm', feel: 'Steady explainer', top: 1 }, { id: 'am_fenrir', name: 'Fenrir', lang: 'en-us', sex: 'm', feel: 'Deep, cinematic', top: 1 },
  { id: 'am_puck', name: 'Puck', lang: 'en-us', sex: 'm', feel: 'Lively, playful', top: 1 }, { id: 'am_onyx', name: 'Onyx', lang: 'en-us', sex: 'm', feel: 'Low and dark' },
  { id: 'am_echo', name: 'Echo', lang: 'en-us', sex: 'm', feel: 'Neutral' }, { id: 'am_eric', name: 'Eric', lang: 'en-us', sex: 'm', feel: 'Casual' }, { id: 'am_liam', name: 'Liam', lang: 'en-us', sex: 'm', feel: 'Young, quick' },
  { id: 'af_heart', name: 'Heart', lang: 'en-us', sex: 'f', feel: 'Warm, most natural', top: 1 }, { id: 'af_bella', name: 'Bella', lang: 'en-us', sex: 'f', feel: 'Bright, energetic', top: 1 },
  { id: 'af_nicole', name: 'Nicole', lang: 'en-us', sex: 'f', feel: 'Soft, close whisper' }, { id: 'af_sarah', name: 'Sarah', lang: 'en-us', sex: 'f', feel: 'Clear, newsroom' }, { id: 'af_aoede', name: 'Aoede', lang: 'en-us', sex: 'f', feel: 'Calm storyteller' },
  { id: 'af_kore', name: 'Kore', lang: 'en-us', sex: 'f', feel: 'Confident' }, { id: 'af_nova', name: 'Nova', lang: 'en-us', sex: 'f', feel: 'Modern' }, { id: 'af_alloy', name: 'Alloy', lang: 'en-us', sex: 'f', feel: 'Even, neutral' },
  { id: 'bm_george', name: 'George', lang: 'en-gb', sex: 'm', feel: 'British documentary', top: 1 }, { id: 'bm_fable', name: 'Fable', lang: 'en-gb', sex: 'm', feel: 'British storyteller' }, { id: 'bm_lewis', name: 'Lewis', lang: 'en-gb', sex: 'm', feel: 'British, deep' },
  { id: 'bm_daniel', name: 'Daniel', lang: 'en-gb', sex: 'm', feel: 'British, crisp' }, { id: 'bf_emma', name: 'Emma', lang: 'en-gb', sex: 'f', feel: 'British, calm', top: 1 }, { id: 'bf_isabella', name: 'Isabella', lang: 'en-gb', sex: 'f', feel: 'British, bright' },
  { id: 'hm_omega', name: 'Omega', lang: 'hi', sex: 'm', feel: 'Hindi, steady', top: 1 }, { id: 'hm_psi', name: 'Psi', lang: 'hi', sex: 'm', feel: 'Hindi, deep' }, { id: 'hf_alpha', name: 'Alpha', lang: 'hi', sex: 'f', feel: 'Hindi, warm', top: 1 }, { id: 'hf_beta', name: 'Beta', lang: 'hi', sex: 'f', feel: 'Hindi, bright' },
  { id: 'em_alex', name: 'Alex', lang: 'es', sex: 'm', feel: 'Spanish', top: 1 }, { id: 'ef_dora', name: 'Dora', lang: 'es', sex: 'f', feel: 'Spanish', top: 1 }, { id: 'ff_siwis', name: 'Siwis', lang: 'fr', sex: 'f', feel: 'French', top: 1 },
  { id: 'im_nicola', name: 'Nicola', lang: 'it', sex: 'm', feel: 'Italian', top: 1 }, { id: 'if_sara', name: 'Sara', lang: 'it', sex: 'f', feel: 'Italian', top: 1 }, { id: 'pm_alex', name: 'Alex', lang: 'pt', sex: 'm', feel: 'Brazilian Portuguese', top: 1 }, { id: 'pf_dora', name: 'Dora', lang: 'pt', sex: 'f', feel: 'Brazilian Portuguese', top: 1 },
  { id: 'nt_paul', name: 'Paul', lang: 'en-us', sex: 'm', feel: 'Man, with feelings', emotion: true, speaker: 'paul' }, { id: 'nt_steven', name: 'Steven', lang: 'en-us', sex: 'm', feel: 'Man, with feelings', emotion: true, speaker: 'steven' },
  { id: 'nt_emily', name: 'Emily', lang: 'en-us', sex: 'f', feel: 'Woman, with feelings', emotion: true, speaker: 'emily' }, { id: 'nt_sophie', name: 'Sophie', lang: 'en-us', sex: 'f', feel: 'Woman, with feelings', emotion: true, speaker: 'sophie' },
];
export const voiceById = (id) => VOICES.find((v) => v.id === id);
/** "am_michael" or a private blend, "am_michael:60,am_fenrir:40" */
export function parseVoice(spec) {
  const mix = String(spec || 'am_michael').split(',').map((p) => { const [id, w] = p.trim().split(':'); return { id, w: w === undefined ? 1 : Math.max(0, +w || 0) }; }).filter((m) => voiceById(m.id) && m.w > 0);
  if (!mix.length) mix.push({ id: 'am_michael', w: 1 });
  const first = mix.find((m) => voiceById(m.id).emotion); if (first) return [{ id: first.id, w: 1 }];   // these cannot be blended
  const sum = mix.reduce((a, m) => a + m.w, 0); for (const m of mix) m.w /= sum;
  return mix;
}
/** the feelings the emotional voice knows; anything else counts as neutral, which is written as '' */
export const FEELINGS = ['neutral', 'happy', 'sad', 'angry', 'surprised', 'fearful', 'disgusted'];
export const feelingOf = (x) => { const f = String(x || '').trim().toLowerCase(); return f !== 'neutral' && FEELINGS.includes(f) ? f : ''; };
export const hasEmotion = (spec) => !!voiceById(parseVoice(spec)[0].id).emotion;
export const voiceLang = (spec) => voiceById(parseVoice(spec)[0].id).lang;
/** how much slower than the engine's rough estimate a voice really speaks (measured); the studio corrects these as it narrates */
const PACE = { am_michael: 1.08, af_heart: 0.98, am_fenrir: 0.99, am_puck: 0.98, am_onyx: 0.93, af_sarah: 0.99, bm_george: 1.04, bf_emma: 0.94, hm_omega: 1.11, em_alex: 0.91 }, PACE_LANG = { 'en-us': 0.99, 'en-gb': 1, hi: 1.1, es: 0.93 };
export const voicePace = (spec, learned = {}) => { const mix = parseVoice(spec); return mix.reduce((a, m) => a + m.w * (learned[m.id] || PACE[m.id] || PACE_LANG[voiceById(m.id).lang] || 0.97), 0); };
