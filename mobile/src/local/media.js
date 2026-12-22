// The owner's own pictures, clips and music. Pictures are fitted once; clips are read straight from the file while drawing.
import fs, { getBlob, putBlob } from '../shim/fs.js';
import path from 'path-browserify';
import { DIRS } from './paths.js';
import { ALL_FORMATS, BlobSource, CanvasSink, Input } from 'mediabunny';
const KIND = { image: /\.(png|jpe?g|webp|avif|gif|bmp|heic|heif)$/i, video: /\.(mp4|mov|m4v|webm|mkv|3gp)$/i, music: /\.(mp3|wav|m4a|aac|ogg|flac|opus)$/i };
const list = (dir, kinds) => (fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((f) => f.isFile()).map((f) => { const kind = kinds.find((k) => KIND[k].test(f.name)), s = fs.statSync(path.join(dir, f.name)); return kind && { name: f.name, kind, bytes: s.size, at: s.mtimeMs }; }).filter(Boolean).sort((a, b) => b.at - a.at) : []);
export const listMedia = () => list(DIRS.media, ['image', 'video']), listMusic = () => list(DIRS.music, ['music']);
export const inside = (dir, name) => { const f = path.resolve('/', dir, String(name)); return f.startsWith(dir + '/') && fs.existsSync(f) ? f : null; };
export function safeName(name, dir) { const raw = path.basename(String(name).replace(/\\/g, '/')), ext = path.extname(raw).toLowerCase(), base = path.basename(raw, path.extname(raw)).normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80) || 'file'; let n = base + ext; for (let i = 2; dir && fs.existsSync(path.join(dir, n)); i++) n = `${base} ${i}${ext}`; return n; }
const EXT = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/heic': '.heic', 'video/mp4': '.mp4', 'video/quicktime': '.mov', 'video/webm': '.webm', 'audio/mpeg': '.mp3', 'audio/mp4': '.m4a', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/ogg': '.ogg', 'audio/flac': '.flac' };
export async function addFile(kind, name, blob) { const dir = kind === 'music' ? DIRS.music : DIRS.media, ok = (n) => (kind === 'music' ? KIND.music.test(n) : KIND.image.test(n) || KIND.video.test(n)); if (!ok(name) && EXT[blob.type]) name += EXT[blob.type]; if (!ok(name)) throw new Error(kind === 'music' ? 'Use an MP3, WAV, M4A, OGG or FLAC file.' : 'Use a picture (PNG, JPG, WebP) or a video (MP4, MOV, WebM).'); const n = safeName(name, dir); await putBlob(path.join(dir, n), blob); return n; }
export const jpeg = (cv, q = 0.92) => new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be saved.'))), 'image/jpeg', q));

const problem = (message) => Object.assign(new Error(message), { code: 'request' });
async function track(file) { const input = new Input({ source: new BlobSource(await getBlob(file)), formats: ALL_FORMATS }), v = await input.getPrimaryVideoTrack().catch(() => null); if (!v || !(await v.canDecode())) { input.dispose(); throw problem(`This phone cannot read the clip "${path.basename(file)}". Try it as an MP4.`); } return { input, v }; }
/** pictures and clips for every scene that uses the owner's media → the map the engine takes */
export async function prepareMedia(scenes, spans, { dir, W, H, signal }) {
  const map = {}; let any = false; for (const [i, s] of scenes.entries()) {
    const file = s.visual?.file && inside(DIRS.media, s.visual.file); if (!file) continue; if (signal?.aborted) break; any = true;
    if (KIND.video.test(file)) { const { input } = await track(file); input.dispose(); map[i] = { clip: file, from: Math.max(0, Number(s.visual.from) || 0) }; continue; }
    const st = fs.statSync(file), out = path.join(dir, 'media', `${i}-${W}x${H}-${st.size}-${Math.round(st.mtimeMs)}.jpg`); if (!fs.existsSync(out)) { const im = await createImageBitmap(await getBlob(file)).catch(() => { throw problem(`This phone cannot read the picture "${path.basename(file)}". Try it as a JPG.`); }), k = Math.max(W / im.width, H / im.height), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(im, (W - im.width * k) / 2, (H - im.height * k) / 2, im.width * k, im.height * k); im.close(); await putBlob(out, await jpeg(cv)); } map[i] = { file: out };
  } return any ? map : null;
}
/** what engine/clips.js does with numbered pictures, done with the clip itself; clips repeat when a scene is longer */
export function makeMedia(env, map = {}, { width = 1080 } = {}) {
  return async (q) => {
    const m = map?.[q.i]; if (!m) return null; if (m.file) { const im = await env.loadImage(m.file); return { still: true, frame: () => im }; }
    const { input, v } = await track(m.clip), first = await v.getFirstTimestamp(), total = (await v.computeDuration()) - first, from = total > 0.1 ? m.from % total : 0, sink = new CanvasSink(v, { width: Math.min(width, v.displayWidth), poolSize: 0 }); let run = null, cur = null, next = null, pos = -1; void input;
    return { async load(t) { const want = first + ((from + Math.max(0, t)) % Math.max(0.1, total)); if (!run || want < pos || want > pos + 1.5) { await run?.return?.(); run = sink.canvases(want); cur = (await run.next()).value || cur; next = (await run.next()).value || null; } while (next && next.timestamp <= want) { cur = next; next = (await run.next()).value || null; } pos = want; }, frame: () => cur?.canvas || null };
  };
}
