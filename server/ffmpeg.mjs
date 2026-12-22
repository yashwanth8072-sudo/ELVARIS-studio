// Finds the video tool: the copy that ships with the studio, or one already on the computer.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
let found; const require = createRequire(import.meta.url);
export function ffmpegPath() {
  if (found) return found; const tries = [process.env.ELVARIS_FFMPEG]; try { tries.push(require('ffmpeg-static')); } catch { /* not installed */ } for (const p of tries) if (p && fs.existsSync(p)) return (found = p);
  const r = spawnSync('ffmpeg', ['-version'], { windowsHide: true }); if (r.status === 0) return (found = 'ffmpeg'); throw new Error('The video tool (ffmpeg) is missing. Run the installer again.');
}
