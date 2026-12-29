// Step by step: the studio stops five times, and changes come back to the same stop. The slow parts are replaced by quick stand-ins.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { clean, until } from './helpers.mjs';
const Store = await import('../server/store.mjs'), { Studio } = await import('../server/studio.mjs'), { cleanChannel, cleanPlan } = await import('../server/options.mjs'); after(clean);
Store.saveSettings({ provider: 'none' }); Store.getChannels().push(cleanChannel({ name: 'Night Atlas' }, { id: 'c1' }));
const own = 'Honey never spoils. Jars from ancient Egypt were still good after three thousand years. Would you taste it?';
function studio() { const s = new Studio(), ran = [], home = s.building; s.voicing = async () => { ran.push('voice'); return 'building'; }; s.building = async (j) => { ran.push('build'); return j.mode === 'auto' ? 'rendering' : j.mode === 'steps' ? j.at || 'review-voice' : 'review-video'; }; s.rendering = async () => { ran.push('draw'); return 'finishing'; }; s.finishing = async (j) => { fs.writeFileSync(s.file(j, 'video.mp4'), 'x'); return j.mode === 'steps' ? 'review-final' : 'done'; }; s.saving = async () => { ran.push('save'); return 'done'; }; void home; return { s, ran, at: (id, status) => until(() => { const j = s.summary(s.job(id)); return j.status === status && !j.live && j; }) }; }
const begin = async (mode) => { const x = studio(), j = x.s.create({ channelId: 'c1', own, topic: 'Honey', mode, options: { format: 'short', seconds: 15 } }); await x.at(j.id, 'review-script'); return { ...x, id: j.id }; };

test('step by step stops at the script, voice, characters, frames and finished video', async () => {
  const { s, ran, at, id } = await begin('steps'); for (const next of ['review-voice', 'review-cast', 'review-frames', 'review-final']) { s.approve(id); await at(id, next); } assert.deepEqual(ran, ['voice', 'build', 'draw']); s.approve(id); await at(id, 'done'); assert.equal(ran.at(-1), 'save'); assert.throws(() => s.approve(id)); s.stop();
});
test('a change comes back to the same stop', async () => {
  const { s, at, id } = await begin('steps'); s.approve(id); await at(id, 'review-voice'); s.setOptions(id, { options: { speed: 1.2 } }); assert.equal(s.job(id).status, 'voicing'); await at(id, 'review-voice'); s.approve(id); const scenes = structuredClone(Store.loadScript(id).scenes); scenes[0].visual = { type: 'spotlight', items: [{ icon: 'fox' }] }; s.setScript(id, { scenes }); await at(id, 'review-cast'); assert.equal(Store.loadScript(id).scenes[0].visual.items[0].icon, 'fox'); s.approve(id); s.setOptions(id, { options: { look: 'noir' } }); await at(id, 'review-frames'); s.approve(id); await at(id, 'review-final');
  s.setScript(id, { meta: { title: 'A better title' } }); assert.equal(s.job(id).status, 'review-final', 'a new title needs no new video'); s.setScript(id, { thumb: { words: 'Sweet' } }); await at(id, 'review-final'); s.setOptions(id, { options: { look: 'retro' } }); await at(id, 'review-frames'); s.stop();
});
test('earlier stops can be opened again, later ones cannot', async () => {
  const { s, ran, at, id } = await begin('steps'); assert.throws(() => s.back(id, 'voice')); for (const next of ['review-voice', 'review-cast', 'review-frames', 'review-final']) { s.approve(id); await at(id, next); } s.back(id, 'voice'); assert.equal(s.job(id).status, 'review-voice'); assert.throws(() => s.back(id, 'frames')); assert.throws(() => s.back(id, 'nonsense')); s.approve(id, { auto: true }); await at(id, 'done'); assert.equal(ran.filter((x) => x === 'draw').length, 2); s.stop();
});
test('the other two ways of working are unchanged, and the way can be switched', async () => {
  const a = await begin('ask'); a.s.approve(a.id); await a.at(a.id, 'review-video'); assert.throws(() => a.s.back(a.id, 'script')); a.s.setMode(a.id, 'steps'); assert.equal(a.s.job(a.id).status, 'review-frames'); a.s.setMode(a.id, 'ask'); assert.equal(a.s.job(a.id).status, 'review-video'); a.s.approve(a.id); await a.at(a.id, 'done'); a.s.stop();
  const b = studio(), j = b.s.create({ channelId: 'c1', own, topic: 'Honey', mode: 'auto', options: { format: 'short', seconds: 15 } }); await b.at(j.id, 'done'); b.s.stop(); assert.equal(cleanPlan({ mode: 'steps' }).mode, 'steps'); assert.equal(cleanPlan({ mode: 'other' }).mode, 'ask');
});
test('stopping and going on keeps the place', async () => { const { s, at, id } = await begin('steps'); s.approve(id); await at(id, 'review-voice'); s.approve(id); s.cancel(id); s.retry(id); assert.equal(s.job(id).status, 'review-cast'); s.stop(); });
