// The exact shape of what the writer returns. Every field is required, so an empty string or 0 means "not used".
import { typesFor } from './catalog.mjs';
import { FEELINGS } from '../voice/voices.mjs';
const S = { type: 'string' }, N = { type: 'number' }, obj = (p) => ({ type: 'object', additionalProperties: false, required: Object.keys(p), properties: p }), arr = (items) => ({ type: 'array', items });
export const item = obj({ icon: S, label: S, value: N, note: S, motion: S, at: S });
export const scene = (format) => obj({ say: S, feeling: { type: 'string', enum: FEELINGS }, visual: obj({ type: { type: 'string', enum: typesFor(format) }, title: S, place: S, camera: S, items: arr(item), text: S, unit: S }), emphasis: arr(S) });
export const fact = obj({ claim: S, source: S });
export const thumb = obj({ words: S, hot: S, icon: S, icon2: S, place: S, layout: { type: 'string', enum: ['side', 'spot', 'band'] } });
export const meta = obj({ title: S, alternatives: arr(S), line1: S, line2: S, paragraph: S, signoff: S, hashtags: arr(S), tags: arr(S) });
export const shortScript = obj({ scenes: arr(scene('short')), facts: arr(fact), thumb, meta });
export const longPart = obj({ scenes: arr(scene('long')), facts: arr(fact) });
export const outline = obj({ title: S, promise: S, opening: S, chapters: arr(obj({ title: S, icon: S, covers: arr(S), ends_on: S })), closing: S });
export const packaging = obj({ thumb, meta });
export const ideas = obj({ ideas: arr(obj({ title: S, angle: S, hook: S })) });
export const oneScene = (format) => obj({ scenes: arr(scene(format)) });
export const skillFile = obj({ title: S, name: S, description: S, look: S, captions: S, voice: S, music: S, body: S });
