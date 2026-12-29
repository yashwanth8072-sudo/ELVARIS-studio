// What the phone itself offers: saving to the gallery, sharing, staying awake, vibration and messages. Inside the Android app the
// shell (android/…/MainActivity.java) does the work; in a browser its own functions do.
import { getBlob } from '../shim/fs.js';
const N = () => window.ElvarisNative || null; export const inApp = () => !!N(), ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const base64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).slice(String(r.result).indexOf(',') + 1)); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
const sent = new Map();   // what is in the gallery already is not stored a second time
async function hand(blob, name) { const n = N(), known = `${name}|${blob.size}`; if (sent.has(known) && n.has(sent.get(known))) return sent.get(known); const id = n.begin(name, blob.type || 'application/octet-stream', blob.size); if (!id) throw new Error('The phone could not save this. Is there enough space?'); const step = 1.5 * 2 ** 20; try { for (let o = 0; o < blob.size; o += step) if (!n.chunk(id, await base64(blob.slice(o, o + step)))) throw new Error('The phone could not save this. Is there enough space?'); const uri = n.end(id); if (!uri) throw new Error('The phone could not save this.'); sent.set(known, uri); return uri; } catch (e) { n.drop(id); throw e; } }
/** put a file into the gallery (Android app) or the downloads → a sentence that says where it went */
export async function saveFile(path, name, type) {
  const blob = await getBlob(path, type); if (N()) { await hand(blob, name); return /^(video|image)/.test(type) ? 'Saved in your gallery, album ELVARIS' : 'Saved in Downloads, folder ELVARIS'; }
  if (ios && canShare(blob, name)) { await share([new File([blob], name, { type })]); return ''; } const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); return 'Saved in Downloads';
}
const canShare = (blob, name) => { try { return !!navigator.canShare?.({ files: [new File([blob.slice(0, 10)], name, { type: blob.type })] }); } catch { return false; } };
const share = (files, text) => navigator.share({ files, ...(text ? { text } : {}) }).catch((e) => { if (e.name !== 'AbortError') throw new Error('The phone did not open the share menu. Tap again.'); });
/** the phone's share sheet: YouTube, WhatsApp, Drive … */
export async function shareFile(path, name, type) { const blob = await getBlob(path, type); if (N()) { N().share(await hand(blob, name), type); return ''; } if (canShare(blob, name)) { await share([new File([blob], name, { type })]); return ''; } return saveFile(path, name, type); }
if (N()) Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t) => N().copy(String(t)), readText: async () => N().paste() } });
/** bright or dark: the bars of the phone take the colours of the page */
const paint = window.setTheme; window.setTheme = (name) => { paint?.(name); N()?.theme?.(name === 'dark'); };
let lock = null, want = false; const awake = async () => { if (N()) return N().awake(want); try { if (want && !lock && document.visibilityState === 'visible') { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => { lock = null; }); } else if (!want && lock) { await lock.release(); lock = null; } } catch { /* battery saver */ } };
/** the screen stays on while a video is being made: phones pause apps that are out of sight */
export function stayAwake(on) { if (on !== want) { want = on; awake(); } } document.addEventListener('visibilitychange', () => want && awake());
export const buzz = (ms = 12) => { try { navigator.vibrate?.(ms); } catch { /* not here */ } };
