// Stands in for qwen.py: answers the same lines, with a tone instead of speech. Text with RAMBLE never stops the first time it is asked.
import fs from 'node:fs';
import readline from 'node:readline';
const seen = []; readline.createInterface({ input: process.stdin }).on('line', (l) => {
  const q = JSON.parse(l), say = (x) => process.stdout.write(`${JSON.stringify({ id: q.id, ok: true, ...x })}\n`); if (q.type === 'load') return say({}); seen.push(q); if (process.env.ELVARIS_TEST_LOG) fs.appendFileSync(process.env.ELVARIS_TEST_LOG, `${l}\n`);
  if (/NOROOM/.test(q.text)) return process.stdout.write(`${JSON.stringify({ id: q.id, ok: false, error: 'CUDA out of memory', code: 'memory' })}\n`);
  const first = seen.filter((x) => x.text === q.text).length === 1, n = q.words.length, seconds = /RAMBLE/.test(q.text) && first ? q.limit : 0.5 + n * 0.3, x = new Float32Array(Math.round(seconds * 24000)), loud = /whisper/.test(q.tone) ? 0.05 : 0.4;
  for (let i = 4800; i < x.length - 4800; i++) x[i] = loud * Math.sin(i * 0.06); fs.writeFileSync(q.out, Buffer.from(x.buffer)); say({ seconds, sure: true, times: q.words.map((w, i) => (w ? [0.25 + i * 0.3, 0.5 + i * 0.3] : null)) });
}).on('close', () => process.exit(0));
