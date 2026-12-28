// What the writer can choose from: scene types, pictures, places and motions, described in words.
import { MOVES } from '../../engine/solid/turn.js';
import { SCENES } from '../../engine/scenes/index.js';
import { MOTIONS } from '../../engine/actors.js';
import { PLACE_NAMES } from '../../engine/backdrops.js';
import { makeLibrary } from '../../engine/library.js';
import { PEOPLE, POSE_NAMES } from '../../engine/solid/index.js';
import { objectIndex } from '../../engine/pack-node.mjs';
const PERSON = new RegExp(`^3d (${PEOPLE.join('|')})( |$)`); let lib; export const library = () => (lib ||= makeLibrary(objectIndex()));
export const typesFor = (format) => Object.keys(SCENES).filter((t) => t !== 'chapter' && t !== 'footage' && (format === 'long' || t !== 'board' || true));
const plain = (n) => n.replace(/-/g, ' ');
/** names worth showing: variants that differ only by gender, direction or the hour on a clock are left out (they still work) */
export function pictureNames() { const all = library().names, set = new Set(all); return all.filter((n) => !/-facing-right$|-oclock$|-tilted-right$|^(man|woman)-./.test(n) && !(/^person-.*-(motorized|manual)-/.test(n)) && !(/^(blue|green|purple|brown|orange|yellow|grey|pink|white|black|light-blue)-(heart|circle|square)$/.test(n)) && !(/^(large|small)-(blue|orange)-diamond$/.test(n)) && set.has(n)).map(plain); }
let cached; export function catalogText(format) {
  cached ||= {}; if (cached[format]) return cached[format]; const T = typesFor(format).map((t) => { const s = SCENES[t], [a, b] = s.items; return `- ${t} (${a === b ? a : `${a} to ${b}`} item${b === 1 ? '' : 's'}): ${s.use}`; });
  return (cached[format] = `SCENE TYPES for visual.type\n${T.join('\n')}\n\nLIVE OBJECTS for "icon", drawn moving, the best choice when they fit: ${library().specials.join(', ')}\n\nSTICKMAN CAST for "icon", one drawn character in many poses, only for a style that asks for stickmen: ${library().cast.join(', ')}\n\n3D CAST for "icon", modelled people, X-ray bodies, organs and cutaways, only for a style that asks for 3D: a person is "3d", then who (${PEOPLE.join(', ')}), then optionally what they do (${POSE_NAMES.join(', ')}), such as "3d old woman sleeping"; everything else has one name: ${library().solids.filter((n) => !PERSON.test(n)).join(', ')}\n\nPICTURES for "icon" (people can also be asked for as "man …" or "woman …"): ${pictureNames().join(', ')}\n\nPLACES for "place": ${PLACE_NAMES.join(', ')}\n\nCAMERA for "camera", only in a style that asks for 3D, otherwise empty: ${Object.entries(MOVES).map(([k, v]) => `${k} (${v})`).join(', ')}\n\nMOTIONS for "motion": ${MOTIONS.join(', ')}. vanish and explode happen on the item's "at" word; the others run while the item is on screen.`);
}
export { SCENES, MOTIONS, PLACE_NAMES };
