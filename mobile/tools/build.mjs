// Builds the app into dist/: one folder of plain files that works on any web address and inside the Android app.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { deflateSync } from 'fflate';
import { PATCHES } from './patches.mjs';
const HERE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), ROOT = path.join(HERE, '..'), OUT = path.resolve(process.env.ELVARIS_DIST || path.join(HERE, 'dist')), A = (...p) => path.join(ROOT, 'assets', ...p), O = (...p) => path.join(OUT, ...p), { version } = JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8'));
fs.rmSync(OUT, { recursive: true, force: true }); for (const d of ['lib', 'assets/map', 'assets/lexicon', 'icons']) fs.mkdirSync(O(d), { recursive: true }); const src = (f) => path.join(HERE, 'src', f);

// ── code ──
const SWAP = { 'server/paths.mjs': 'local/paths.js', 'server/media.mjs': 'local/media.js', 'server/render.mjs': 'local/render.js', 'server/net.mjs': 'local/net.js', 'server/voice/client.mjs': 'local/voice-client.js', 'engine/env-web.js': 'local/env.js', 'engine/clips.js': 'local/media.js', 'engine/pack-node.mjs': 'local/env.js' };
const NODE = { 'node:fs': 'shim/fs.js', 'node:crypto': 'shim/crypto.js', 'node:child_process': 'shim/child_process.js', 'node:os': 'shim/node.js', 'node:zlib': 'shim/node.js', 'node:module': 'shim/node.js', 'node:url': 'shim/node.js', '@anthropic-ai/sdk': 'local/sdk.js', 'onnxruntime-node': 'local/ort.js', 'elvaris-local': 'local/api.js' };
const used = new Set(), ours = (worker) => ({ name: 'elvaris', setup(b) {
  b.onResolve({ filter: /^(node:|@anthropic-ai\/sdk$|onnxruntime-node$|elvaris-local$)/ }, (a) => { if (a.path === 'node:path') return b.resolve('path-browserify', { resolveDir: HERE, kind: a.kind }); if (a.path === 'node:events') return b.resolve('events', { resolveDir: HERE, kind: a.kind }); if (a.path === '@anthropic-ai/sdk' && a.importer.endsWith('local/sdk.js')) return undefined; if (a.path === 'onnxruntime-node' && !worker) return { path: a.path, external: true }; const f = NODE[a.path]; if (!f) throw new Error(`${a.path} has no stand-in on the phone (${a.importer})`); return { path: src(f) }; });
  b.onResolve({ filter: /^(\/engine\/|\.)/ }, (a) => { const f = a.path.startsWith('/engine/') ? path.join(ROOT, a.path) : path.resolve(a.resolveDir, a.path), rel = path.relative(ROOT, f).split(path.sep).join('/'); if (rel === 'server/writer/providers.mjs' && !a.importer.endsWith('local/providers.js')) return { path: src('local/providers.js') }; return SWAP[rel] ? { path: src(SWAP[rel]) } : a.path.startsWith('/engine/') ? { path: f } : undefined; });
  b.onLoad({ filter: /[\\/](ui|server)[\\/].*\.m?js$/ }, (a) => { const rel = path.relative(ROOT, a.path).split(path.sep).join('/'), list = PATCHES[rel]; if (!list) return undefined; let t = fs.readFileSync(a.path, 'utf8'); for (const [from, to] of list) { if (t.split(from).length !== 2) throw new Error(`${rel}: expected exactly once, found ${t.split(from).length - 1} times: ${from.slice(0, 90)}`); t = t.replace(from, () => to); } used.add(rel); return { contents: t, loader: 'js' }; });
} });
const base = { bundle: true, format: 'esm', target: ['chrome109', 'safari16.4'], minify: true, legalComments: 'none', logLevel: 'warning', inject: [src('shim/globals.js')], define: { __VERSION__: JSON.stringify(version) }, nodePaths: [path.join(HERE, 'node_modules')], external: ['*.wasm'], logOverride: { 'empty-import-meta': 'silent' } };
await build({ ...base, entryPoints: { app: src('app/main.js') }, outdir: OUT, splitting: true, chunkNames: 'lib/[name]-[hash]', plugins: [ours(false)] });
await build({ ...base, entryPoints: { 'sound-worker': src('local/sound-worker.js'), 'voice-worker': src('local/voice-worker.js') }, outdir: O('lib'), plugins: [ours(true)] });
for (const f of Object.keys(PATCHES)) if (!used.has(f)) throw new Error(`${f} is patched but not part of the app`);
const nm = (f) => path.join(HERE, 'node_modules', f); for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) fs.copyFileSync(nm(`onnxruntime-web/dist/${f}`), O('lib', f)); for (const f of ['espeak-ng.js', 'espeak-ng.wasm']) fs.copyFileSync(nm(`espeak-ng/dist/${f}`), O('lib', f));

// ── style sheets, page ──
// a phone held sideways has room for the form and the picture side by side, so the computer's rules for narrow windows start later
const sheet = fs.readFileSync(path.join(ROOT, 'ui/style.css'), 'utf8'), narrow = '@media (max-width: 860px)'; if (sheet.split(narrow).length !== 3) throw new Error(`ui/style.css: expected "${narrow}" exactly twice`);
fs.writeFileSync(O('style.css'), (sheet.replaceAll(narrow, '@media (max-width: 639px)') + '\n' + fs.readFileSync(src('app/mobile.css'), 'utf8')).replaceAll('url(/assets/', 'url(assets/').replaceAll('url(/fonts/', 'url(fonts/')); fs.cpSync(path.join(ROOT, 'ui/fonts'), O('fonts'), { recursive: true }); fs.copyFileSync(path.join(ROOT, 'ui/theme.js'), O('theme.js'));
for (const f of ['index.html', 'manifest.webmanifest']) fs.copyFileSync(src(`app/${f}`), O(f)); fs.copyFileSync(path.join(ROOT, 'ui/icon.svg'), O('icon.svg')); fs.cpSync(src('app/icons'), O('icons'), { recursive: true });

// ── drawings, fonts, maps, dictionaries ── (browsers have no Brotli for page code, so those files are packed again)
const index = JSON.parse(fs.readFileSync(A('objects/index.json'), 'utf8')), bin = fs.readFileSync(A('objects/objects.bin')), extra = JSON.parse(fs.readFileSync(A('objects/extra/extra.json'), 'utf8')), packed = []; let at = 0;
const add = (name, svg, rest) => { const b = deflateSync(svg, { level: 9 }); index[name] = { ...rest, o: at, l: b.length }; packed.push(b); at += b.length; }; for (const [n, r] of Object.entries(index)) add(n, zlib.brotliDecompressSync(bin.subarray(r.o, r.o + r.l)), r); for (const [n, t] of Object.entries(extra)) add(n, fs.readFileSync(A(`objects/extra/${n}.svg`)), { x: 1, t });
fs.writeFileSync(O('assets/objects.json'), JSON.stringify(index)); fs.writeFileSync(O('assets/objects.bin'), Buffer.concat(packed)); fs.cpSync(A('fonts'), O('assets/fonts'), { recursive: true }); for (const n of ['110', '50']) fs.copyFileSync(A(`map/countries-${n}m.json`), O(`assets/map/countries-${n}m.json`));
for (const n of ['us', 'gb']) fs.writeFileSync(O(`assets/lexicon/${n}.json.br`), deflateSync(zlib.brotliDecompressSync(fs.readFileSync(A(`lexicon/${n}.json.br`))), { level: 9 })); fs.copyFileSync(A('lexicon/kokoro-vocab.json'), O('assets/lexicon/kokoro-vocab.json'));
fs.writeFileSync(O('assets/pack.json'), JSON.stringify({ skills: Object.fromEntries(fs.readdirSync(path.join(ROOT, 'skills')).map((d) => [d, fs.readFileSync(path.join(ROOT, 'skills', d, 'SKILL.md'), 'utf8')])) }));
fs.cpSync(path.join(ROOT, 'LICENSES'), O('licenses'), { recursive: true }); fs.copyFileSync(path.join(HERE, 'THIRD-PARTY.md'), O('licenses/THIRD-PARTY.md'));

// ── offline copy ──
const files = []; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else files.push(path.relative(OUT, p).split(path.sep).join('/')); } })(OUT); const mark = crypto.createHash('sha1'); for (const f of files.sort()) mark.update(f).update(fs.readFileSync(O(f)));
fs.writeFileSync(O('sw.js'), fs.readFileSync(src('app/sw.js'), 'utf8').replace('__FILES__', JSON.stringify(files.filter((f) => !f.startsWith('licenses/')))).replace('__MARK__', mark.digest('hex').slice(0, 10)));
const total = files.reduce((n, f) => n + fs.statSync(O(f)).size, 0); console.log(`dist: ${files.length} files, ${(total / 1e6).toFixed(1)} MB, version ${version}`);
