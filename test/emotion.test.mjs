// The emotional voice, with a stand-in for the engine that needs a graphics card.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HOME, clean, until } from './helpers.mjs';
const LOG = path.join(HOME, 'asked.jsonl'); process.env.ELVARIS_TEST_LOG = LOG;
const Store = await import('../server/store.mjs'), { letters, takesOf, readCard, obstacle, emotionReady } = await import('../server/voice/emotion.mjs'), { speak, stopVoice } = await import('../server/voice/client.mjs'), { parseVoice, voiceById, hasEmotion } = await import('../server/voice/voices.mjs'), { cleanOptions, resolve, cleanChannel } = await import('../server/options.mjs'), { cleanScript, cleanTone } = await import('../server/writer/clean.mjs'), { Studio } = await import('../server/studio.mjs'), W = await import('../server/writer/index.mjs');
after(() => { stopVoice(); clean(); }); const asked = () => fs.readFileSync(LOG, 'utf8').trim().split('\n').map(JSON.parse), out = path.join(HOME, 'voice.f32');

test('words are written the way they are spoken', () => { for (const [w, s] of [['1925,', 'NINETEEN TWENTY FIVE'], ['40%', 'FORTY PERCENT'], ['$3.5', 'THREE POINT FIVE DOLLARS'], ['21st', 'TWENTY FIRST'], ['107,000', 'ONE HUNDRED AND SEVEN THOUSAND'], ['“Don’t!”', "DON'T"], ['well-known', 'WELL KNOWN'], ['café', 'CAFE'], ['—', '']]) assert.equal(letters(w), s, w); });
test('a take keeps one tone and never cuts a sentence', () => {
  const parts = [{ tone: 'calm', pause: 0 }, { tone: 'angry', pause: 0 }, { tone: 'angry', pause: 0 }, { tone: 'angry', pause: 2 }, { tone: 'angry', pause: 0 }], text = ['The door was open,', 'and nobody knew why.', 'Who did this?', 'Tell me now.', 'It was me.'], words = text.flatMap((t, part) => t.split(' ').map((w, i, a) => ({ w, part, last: i === a.length - 1 })));
  const t = takesOf(words, parts).map((x) => [x.tone, x.words.map((w) => w.w).join(' ')]); assert.deepEqual(t, [['calm', 'The door was open, and nobody knew why.'], ['angry', 'Who did this? Tell me now.'], ['angry', 'It was me.']]);
  const long = Array.from({ length: 200 }, (_, i) => ({ w: i % 9 === 8 ? 'word,' : 'word', part: 0, last: i === 199 })), cut = takesOf(long, [{ tone: '', pause: 0 }]); assert.ok(cut.length > 2 && cut.every((x) => x.words.map((w) => w.w).join(' ').length < 420)); assert.equal(cut.flatMap((x) => x.words).length, 200);
});
test('the card is read and judged in plain words', () => {
  const c = readCard('NVIDIA GeForce RTX 3050 6GB Laptop GPU, 6144, 550.120\n'); assert.equal(c.memory, 6144); assert.equal(obstacle(c, 100, 'linux x64'), ''); assert.match(obstacle({ name: 'GTX 1650', memory: 4096 }, 100, 'linux x64'), /4 GB/); assert.match(obstacle(null, 100, 'linux x64'), /NVIDIA/); assert.match(obstacle(c, 5, 'linux x64'), /disk/); assert.match(obstacle(c, 100, 'darwin arm64'), /Linux or Windows/); assert.equal(readCard('command failed'), null);
});
test('it cannot be blended, speaks English only, and is never chosen by itself', () => {
  assert.deepEqual(parseVoice('am_michael:40,qw_ryan:60'), [{ id: 'qw_ryan', w: 1 }]); assert.ok(hasEmotion('qw_sohee') && !hasEmotion('am_michael')); assert.equal(voiceById('qw_aiden').speaker, 'aiden'); assert.equal(resolve(cleanOptions({ voice: 'qw_ryan' }), {}).voice, 'qw_ryan'); assert.ok(!hasEmotion(resolve(cleanOptions({ voice: 'qw_ryan', lang: 'hi' }), {}).voice)); assert.ok(!hasEmotion(resolve(cleanOptions({}), {}).voice));
});
test('a tone stays with its line, cleaned', () => { assert.equal(cleanTone(' **Whispering**, [scared]. '), 'Whispering, scared'); const { scenes } = cleanScript([{ say: 'Something moved.', tone: 'whispering, full of fear', visual: { type: 'words', items: [] } }, { say: 'It was a cat.', tone: '', visual: { type: 'words', items: [] } }], {}); assert.equal(scenes[0].tone, 'whispering, full of fear'); assert.ok(!('tone' in scenes[1])); assert.deepEqual(W.tonedParts(scenes)[0], { text: 'Something moved.', pause: 0, tone: 'whispering, full of fear' }); assert.ok(!('tone' in W.partsOf(scenes)[0])); });
test('without a setup it says what to do, and does not try again and again', async () => { if (emotionReady()) return; await assert.rejects(speak({ parts: [{ text: 'Hello there.' }], voice: 'qw_ryan' }, out), (e) => e.code === 'emotion' && /Settings/.test(e.message)); stopVoice(); });
test('the narration: tones, word times, speed, pauses, levels, a second try', async () => {
  process.env.ELVARIS_EMOTION_CMD = JSON.stringify([process.execPath, fileURLToPath(new URL('./stand-ins/emotion.mjs', import.meta.url))]);
  const parts = [{ text: 'Listen closely.', tone: 'whispering' }, { text: '', pause: 2 }, { text: 'It has 40% more power!', tone: 'thrilled' }, { text: 'RAMBLE on and on.', tone: 'calm' }], loads = [], r = await speak({ parts, voice: 'qw_ryan' }, out, { onProgress: (p) => loads.push(p) });
  const q = asked(); assert.deepEqual(q.map((x) => x.tone), ['whispering', 'thrilled', 'calm', 'calm']); assert.notEqual(q[2].seed, q[3].seed); assert.equal(q[0].speaker, 'ryan'); assert.deepEqual(q[1].words, ['IT', 'HAS', 'FORTY PERCENT', 'MORE', 'POWER']); assert.equal(loads[0].stage, 'load');
  assert.deepEqual(r.words.map((w) => w.w), 'Listen closely. It has 40% more power! RAMBLE on and on.'.split(' ')); assert.deepEqual([...new Set(r.words.map((w) => w.part))], [0, 2, 3]); for (let i = 1; i < r.words.length; i++) assert.ok(r.words[i].s >= r.words[i - 1].s); assert.ok(r.words[2].s - r.words[1].e > 2, 'the chapter card has its time'); const raw = fs.readFileSync(out), x = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)); assert.ok(Math.abs(x.length / 24000 - r.duration) < 0.01);
  const top = (a, b) => x.slice(a * 24000, b * 24000).reduce((m, v) => Math.max(m, Math.abs(v)), 0), quiet = top(r.words[0].s, r.words[1].e), loud = top(r.words[2].s, r.words[6].e); assert.ok(quiet > 0.08 && quiet < loud, `${quiet} ${loud}`); assert.ok(loud <= 1);
  const fast = await speak({ parts: [parts[2]], voice: 'qw_ryan', speed: 1.25 }, out), slow = await speak({ parts: [parts[2]], voice: 'qw_ryan' }, out), span = (y) => y.words.at(-1).e - y.words[0].s; assert.ok(Math.abs(span(slow) / span(fast) - 1.25) < 0.06, `${span(slow)} ${span(fast)}`);
  await assert.rejects(speak({ parts: [{ text: 'NOROOM here.' }], voice: 'qw_ryan' }, out), (e) => e.code === 'emotion' && /graphics card ran out of memory/.test(e.message));
});
test('changing how a line is said records it again, but only for a voice that acts', async () => {
  Store.saveSettings({ provider: 'none' }); Store.getChannels().push(cleanChannel({ name: 'Night Atlas' }, { id: 'c1' })); const s = new Studio(), j = s.create({ channelId: 'c1', own: 'Honey never spoils. Jars from ancient Egypt were still good. Would you taste it?', topic: 'Honey', mode: 'ask', options: { format: 'short', seconds: 15, voice: 'qw_ryan' } }), job = s.job(j.id); await until(() => job.status === 'review-script' && !s.running.has(j.id));
  const before = Store.loadScript(j.id), scenes = structuredClone(before.scenes); scenes[0].tone = 'hushed'; s.setScript(j.id, { scenes }); const after = Store.loadScript(j.id); assert.equal(after.scenes[0].tone, 'hushed'); assert.notEqual(s.voiceKey(job, before), s.voiceKey(job, after)); s.setOptions(j.id, { options: { voice: 'am_michael' } }); assert.equal(s.voiceKey(job, before), s.voiceKey(job, after));
  s.setOptions(j.id, { options: { voice: 'qw_ryan' } }); assert.equal(await s.voicing(job, new AbortController().signal), 'building'); const film = s.film(job); assert.equal(film.real, true); assert.equal(film.timing.words.length, 14); s.stop();
});
