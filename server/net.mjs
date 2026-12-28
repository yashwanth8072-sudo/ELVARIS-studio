// Downloads that survive slow connections: resume where they stopped, check the size, honour a proxy if the computer has one.
import fs from 'node:fs';
import path from 'node:path';

/** fetch(); bin/elvaris.mjs switches on Node's own proxy support when the computer uses one */
export const webFetch = (url, opts = {}) => fetch(url, opts);

export async function download(url, file, { onProgress, minBytes = 1, tries = 5, headers = {} } = {}) {
  if (fs.existsSync(file) && fs.statSync(file).size >= minBytes) return file;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const part = file + '.part'; let last;
  for (let n = 0; n < tries; n++) {
    try {
      let have = fs.existsSync(part) ? fs.statSync(part).size : 0;
      const r = await webFetch(url, { headers: { ...headers, ...(have ? { Range: `bytes=${have}-` } : {}) }, redirect: 'follow' });
      if (r.status === 416) { fs.rmSync(part, { force: true }); continue; }
      if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
      if (have && r.status !== 206) { fs.rmSync(part, { force: true }); have = 0; }
      const total = have + +(r.headers.get('content-length') || 0), fd = fs.openSync(part, 'a'); let got = have, tick = 0;
      try { for await (const chunk of r.body) { fs.writeSync(fd, chunk); got += chunk.length; if (onProgress && Date.now() - tick > 250) { tick = Date.now(); onProgress(got, total); } } } finally { fs.closeSync(fd); }
      if (total && got < total) throw new Error('connection dropped');
      if (got < minBytes) throw new Error('file came back too small');
      fs.renameSync(part, file); onProgress?.(got, got); return file;
    } catch (e) { last = e; await new Promise((r) => setTimeout(r, 1500 * (n + 1))); }
  }
  throw new Error(`Could not download ${path.basename(file)}: ${last?.cause?.code || last?.message}`);
}
