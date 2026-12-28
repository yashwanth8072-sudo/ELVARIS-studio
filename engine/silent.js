// Films without written words: no captions, titles, labels or big words. Whatever a script wanted to write on the screen is
// acted out instead: the voice says the line while a stickman plays it in the place where the story is.
import { placeName } from './backdrops.js';

const CAST = /stickman/, KEEP = new Set(['hero', 'setting', 'versus', 'change', 'footage']);
/** what a line is about → who stands there; the first group that differs from the scene before is taken */
const PLAY = [
  [/\b(crying|cried|cries|tears?|alone|lonely|lost|sad|hurt|wept|sobb\w*)\b/i, [['sad stickman'], ['stickman hero helping', 'sad stickman']]],
  [/\b(nobody|no one|everyone|everybody|people|crowd|strangers?|hundreds?|thousands?|walk(ed|s)? (past|by))\b/i, [['sad stickman', 'stickman crowd'], ['stickman hero', 'stickman crowd']]],
  [/\b(fear|afraid|scared|doubt|dark(ness)?|shadow|bully|enemy|evil|monster)\b/i, [['stickman hero', 'shadow stickman'], ['stickman hero shielding', 'shadow stickman']]],
  [/\b(protect\w*|shield\w*|defend\w*|stood in the way|guard\w*)\b/i, [['stickman hero shielding'], ['stickman hero sheltering child']]],
  [/\b(help\w*|gave|give|carr(y|ied)|share[ds]?|kind(ness)?|lift(ed)?|saved?)\b/i, [['stickman hero helping'], ['stickman hero sheltering child']]],
  [/\b(ran|run|running|rushed|charged|chased|hurr(y|ied))\b/i, [['stickman hero charging'], ['stickman hero walking']]],
  [/\b(walk(ed|s|ing)?|went|left|road|journey|followed|came back|turned around)\b/i, [['stickman hero walking'], ['stickman hero']]],
  [/\b(tired|fell|weak|exhausted|gave up|broken|lost his|knees)\b/i, [['stickman hero tired'], ['sad stickman']]],
  [/\b(smil\w+|happy|laugh\w*|thank\w*|together|friends?)\b/i, [['stickman hero', 'happy stickman'], ['happy stickman']]],
  [/\b(won|win|victory|morning|sunrise|finally|proud|stood up|rose)\b/i, [['stickman hero victorious'], ['stickman hero', 'happy stickman']]],
];
const ANY = [['stickman hero'], ['stickman hero walking'], ['stickman hero victorious'], ['stickman hero helping'], ['stickman hero', 'happy stickman']];
/** the stickmen for one line; a closing question is asked by the hero, who looks at the viewer */
function pose(say, before, i, last) {
  const asks = /[?？]\s*$/.test(say), sets = asks && last ? [['stickman hero'], ['stickman hero victorious']] : PLAY.find(([r]) => r.test(say))?.[1] || ANY.slice(i % ANY.length).concat(ANY);
  return sets.find((s) => s[0] !== before) || sets[0];
}
/** the same story with nothing to read in it; one scene for every scene, so the voice still fits. `inWorld(place)` says whether a place is 3D */
export function silent(scenes, inWorld = () => false) {
  let before = '', stood = ''; return scenes.map((sc, i) => {
    const v = sc.visual || {}, say = sc.say || '', here = placeName(v.place); if (v.type === 'footage') { before = ''; return { ...sc, visual: { ...v, title: '', text: '', unit: '', items: [] } }; } stood = here || stood;
    const items = (v.items || []).filter((I) => I?.icon).map((I) => ({ icon: I.icon, motion: I.motion || (CAST.test(I.icon) || !KEEP.has(v.type) ? 'still' : ''), at: I.at || I.label || '', flip: I.flip })), cast = items.filter((I) => CAST.test(I.icon)), pair = items.length === 2 && cast.length > 0; let type = KEEP.has(v.type) ? v.type : 'hero', list = items;
    if (!cast.length) list = [...pose(say, before, i, i === scenes.length - 1).map((icon) => ({ icon, motion: 'still' })), ...items.slice(0, 2)];
    if ((type === 'versus' && !(pair && inWorld(stood))) || (type === 'change' && !pair)) type = 'setting'; if (type === 'hero' && list.filter((I) => CAST.test(I.icon)).length > 1) type = 'setting';
    before = list[0].icon; return { ...sc, emphasis: [], visual: { type, place: v.place, items: list.slice(0, type === 'hero' ? 4 : 5) } };
  });
}
