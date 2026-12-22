// Developer tool: packs the misaki English pronunciation dictionaries (Apache-2.0) for the voice engine.
//   node tools/build-lexicon.mjs <misaki/data folder>
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const SRC = process.argv[2];
for (const v of ['us', 'gb']) {
  const gold = JSON.parse(fs.readFileSync(path.join(SRC, `${v}_gold.json`), 'utf8')), silver = JSON.parse(fs.readFileSync(path.join(SRC, `${v}_silver.json`), 'utf8'));
  for (const k of Object.keys(silver)) if (k in gold) delete silver[k];
  const raw = Buffer.from(JSON.stringify({ gold, silver }));
  const z = zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_LGWIN]: 24, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } });
  fs.writeFileSync(`assets/lexicon/${v}.json.br`, z); console.log(v, (raw.length / 1e6).toFixed(1), 'MB →', (z.length / 1e6).toFixed(2), 'MB');
}
