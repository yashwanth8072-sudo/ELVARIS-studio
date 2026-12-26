// Puts a finished video on the Desktop, in a folder of its own, with everything needed to publish it.
import fs from 'node:fs';
import path from 'node:path';
import { outputDir, today } from './store.mjs';
import { detailsFile } from './writer/meta.mjs';
import { toSRT } from '../engine/captions.js';
/** a title as a file name that Windows, Mac and Linux accept */
export function fileTitle(t, max = 70) { let s = String(t || 'Video').normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, ''); if (s.length > max) s = s.slice(0, max).replace(/\s+\S*$/, '').replace(/[ ,;.\-]+$/, ''); return !s || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s) ? `${s || 'Video'} video` : s; }
const clock = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, r = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`; };
/** chapter marks in the form YouTube reads: from 0:00, at least three, each ten seconds or longer */
export function chapterMarks(scenes, spans, first = 'Intro') { const list = []; scenes.forEach((s, i) => { if (s.visual.type === 'chapter') list.push([spans[i].s, s.visual.title]); }); if (!list.length) return []; if (list[0][0] >= 10) list.unshift([0, first]); else list[0][0] = 0; const ok = list.filter((x, i) => !i || x[0] - list[i - 1][0] >= 10); return ok.length >= 3 ? ok.map(([t, n]) => `${clock(t)} ${n}`) : []; }
const move = (a, b) => { try { fs.renameSync(a, b); } catch { fs.copyFileSync(a, b); fs.rmSync(a, { force: true }); } };
export function deliver({ video, thumb, script, words, spans, channel, format, srt: spoken = true, date = new Date() }) {
  const title = fileTitle(script.meta.title), home = path.join(outputDir(), fileTitle(channel, 60)); fs.mkdirSync(home, { recursive: true }); let folder = path.join(home, `${today(date)} ${title}`); for (let n = 2; fs.existsSync(folder); n++) folder = path.join(home, `${today(date)} ${title} (${n})`); fs.mkdirSync(folder);
  const file = path.join(folder, `${title}.mp4`); move(video, file); let picture = ''; if (thumb && fs.existsSync(thumb)) { picture = path.join(folder, 'Thumbnail.jpg'); fs.copyFileSync(thumb, picture); }
  const srt = spoken ? path.join(folder, 'Captions.srt') : ''; if (srt) fs.writeFileSync(srt, toSRT(words)); const details = path.join(folder, 'Title, description and hashtags.txt'); fs.writeFileSync(details, '\ufeff' + detailsFile({ meta: script.meta, channel, facts: script.facts || [], sources: script.sources || [], chapters: format === 'long' ? chapterMarks(script.scenes, spans) : [] }));
  return { folder, file, thumb: picture, srt, details };
}
