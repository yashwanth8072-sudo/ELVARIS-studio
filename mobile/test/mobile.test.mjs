// The parts the phone app replaces: storage, checksums, sound, and the passages that are swapped while building.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import disk, { hold } from '../src/shim/fs.js';
import { sha1 } from '../src/shim/crypto.js';
import * as D from '../src/local/dsp.js';
import { PATCHES } from '../tools/patches.mjs';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'), SR = 48000, sine = (f, a, sec, rate = SR) => Float32Array.from({ length: rate * sec }, (_, i) => a * Math.sin((2 * Math.PI * f * i) / rate));

test('checksums match those of the computer version', () => {
  for (const n of [0, 1, 55, 56, 63, 64, 1000]) { const b = crypto.randomBytes(n); assert.equal(sha1(b), crypto.createHash('sha1').update(b).digest('hex')); }
});

test('the storage behaves like a disk', () => {
  assert.throws(() => disk.writeFileSync('/app/none/a.txt', 'x'), { code: 'ENOENT' }); disk.mkdirSync('/app/t/sub'); disk.writeFileSync('/app/t/a.txt', 'héllo'); disk.writeFileSync('/app/t/sub/b.txt', 'b');
  assert.equal(disk.readFileSync('/app/t/a.txt', 'utf8'), 'héllo'); assert.equal(disk.statSync('/app/t/a.txt').size, 6); assert.deepEqual(disk.readdirSync('/app/t').sort(), ['a.txt', 'sub']);
  disk.renameSync('/app/t/a.txt', '/app/t/c.txt'); assert.equal(disk.existsSync('/app/t/a.txt'), false); disk.copyFileSync('/app/t/c.txt', '/app/t/sub/d.txt'); assert.equal(disk.readFileSync('/app/t/sub/d.txt', 'utf8'), 'héllo');
  hold('/app/t/v.bin', new Uint8Array(5)); assert.equal(disk.readFileSync('/app/t/v.bin').length, 5); assert.throws(() => disk.readFileSync('/app/t/zzz'), { code: 'ENOENT' });
});

test('the narration keeps its tone when its sample rate is doubled', () => {
  const y = D.upsample2(sine(440, 0.5, 1, 24000)), want = sine(440, 0.5, 1); let worst = 0; for (let i = 200; i < want.length - 200; i++) worst = Math.max(worst, Math.abs(y[i] - want[i])); assert.ok(worst < 0.005, `off by ${worst}`);
});

test('loudness follows the broadcast standard', () => { const s = sine(1000, 10 ** (-23 / 20), 4), v = D.loudness(s, s); assert.ok(Math.abs(v + 23) < 0.1, `${v} LUFS`); });

test('the finished sound is as loud as YouTube plays it and stays under the peak limit', () => {
  const L = sine(220, 0.05, 6).map((v, i) => v * (i % 24000 < 600 ? 7 : 1)), R = Float32Array.from(L), r = D.master(L, R), v = D.loudness(L, R), top = 20 * Math.log10(D.truePeak(L, R)); assert.ok(Math.abs(v + 14) < 0.5, `${v} LUFS`); assert.ok(Math.abs(r.lufs - v) < 0.2, `reported ${r.lufs}, is ${v}`); assert.ok(top < -1.4, `peak ${top} dB`);
});

test('the menu has every entry of the computer version, and the videos and settings that stand elsewhere there', () => {
  const entries = (f) => [...fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/nav\('(\w+)', '(\w+)', '([^']+)'/g)].map((m) => m.slice(1).join(' ')), here = entries('mobile/src/app/main.js'), there = entries('ui/app.js'); assert.ok(there.length > 3); assert.deepEqual(here.filter((x) => there.includes(x)), there); assert.deepEqual(here.filter((x) => !there.includes(x)), ['videos videos Videos', 'settings settings Settings']);
});

test('a voice that only works on a computer cannot be chosen', async () => {
  const f = 'server/voice/voices.mjs', [[from, to]] = PATCHES[f], V = await import(`data:text/javascript,${encodeURIComponent(fs.readFileSync(path.join(ROOT, f), 'utf8').replace(from, () => to))}`); assert.ok(V.VOICES.length > 20); assert.equal(V.VOICES.some((v) => v.emotion), false); assert.equal(V.hasEmotion('nt_paul'), false); assert.equal(V.parseVoice('nt_paul')[0].id, 'am_michael');
});

test('every passage that reads differently on a phone still exists exactly once', () => {
  for (const [f, list] of Object.entries(PATCHES)) { let t = fs.readFileSync(path.join(ROOT, f), 'utf8'); for (const [from, to] of list) { assert.equal(t.split(from).length, 2, `${f}: ${from.slice(0, 80)}`); t = t.replace(from, () => to); } }
});
