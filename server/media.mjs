// The owner's own pictures, clips and music. Files stay in their folders; videos are cut into frames only for the scene that shows them.
import fs from 'node:fs';
import path from 'node:path';
import { DIRS } from './paths.mjs';
import { ff } from './audio/mix.mjs';
const KIND = { image: /\.(png|jpe?g|webp|avif|gif|bmp)$/i, video: /\.(mp4|mov|m4v|webm|mkv|avi)$/i, music: /\.(mp3|wav|m4a|aac|ogg|flac|opus)$/i };
const list = (dir, kinds) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((f) => f.isFile() && !f.name.startsWith('.')).map((f) => { const kind = kinds.find((k) => KIND[k].test(f.name)); if (!kind) return null; const s = fs.statSync(path.join(dir, f.name)); return { name: f.name, kind, bytes: s.size, at: s.mtimeMs }; }).filter(Boolean).sort((a, b) => b.at - a.at) : []);
export const listMedia = () => list(DIRS.media, ['image', 'video']);
export const listMusic = () => list(DIRS.music, ['music']);
/** a name that is safe on every system and does not replace another file */
export function safeName(name, dir) { const raw = path.basename(String(name).replace(/\\/g, '/')), ext = path.extname(raw).toLowerCase(), base = path.basename(raw, path.extname(raw)).normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80) || 'file'; let n = base + ext; for (let i = 2; dir && fs.existsSync(path.join(dir, n)); i++) n = `${base} ${i}${ext}`; return n; }
export function addFile(kind, name, buf) { const dir = kind === 'music' ? DIRS.music : DIRS.media, ok = kind === 'music' ? KIND.music.test(name) : KIND.image.test(name) || KIND.video.test(name); if (!ok) throw new Error(kind === 'music' ? 'Use an MP3, WAV, M4A, OGG or FLAC file.' : 'Use a picture (PNG, JPG, WebP) or a video (MP4, MOV, WebM).'); const n = safeName(name, dir); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, n), buf); return n; }
export const inside = (dir, name) => { const f = path.resolve(dir, String(name)); return f.startsWith(path.resolve(dir) + path.sep) && fs.existsSync(f) ? f : null; };
/** pictures and frames for every scene that uses the owner's media → the map the engine takes */
export async function prepareMedia(scenes, spans, { dir, W, H, fps = 30, signal }) {
  const map = {}; let any = false; for (const [i, s] of scenes.entries()) {
    const file = s.visual?.file && inside(DIRS.media, s.visual.file); if (!file) continue; any = true; const at = path.join(dir, 'media'), d = spans[i].e - spans[i].s; fs.mkdirSync(at, { recursive: true }); const st = fs.statSync(file), key = `${i}-${Math.round(d * 1000)}-${W}x${H}-${st.size}-${Math.round(st.mtimeMs)}`.replace(/[^\w-]/g, ''), cover = `scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1`;
    if (KIND.image.test(file)) { const out = path.join(at, `${key}.jpg`); if (!fs.existsSync(out)) await ff(['-y', '-i', file, '-frames:v', '1', '-vf', cover, '-q:v', '2', out], null, { signal }); map[i] = { file: out }; continue; }
    const folder = path.join(at, key), done = path.join(folder, 'ok'); if (!fs.existsSync(done)) { fs.rmSync(folder, { recursive: true, force: true }); fs.mkdirSync(folder, { recursive: true }); const n = Math.ceil((d + 0.6) * fps); await ff(['-y', '-stream_loop', '-1', '-ss', String(Math.max(0, Number(s.visual.from) || 0)), '-i', file, '-an', '-t', String(d + 0.7), '-vf', `${cover},fps=${fps}`, '-frames:v', String(n), '-q:v', '3', path.join(folder, '%05d.jpg')], null, { signal }); fs.writeFileSync(done, ''); }
    const count = fs.readdirSync(folder).filter((f) => f.endsWith('.jpg')).length; if (count) map[i] = { dir: folder, count, fps };
  } return any ? map : null;
}
