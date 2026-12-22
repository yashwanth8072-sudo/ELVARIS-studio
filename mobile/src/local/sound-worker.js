// Mixing takes a few seconds of hard work, so it happens beside the app, not in it.
import { mixdown, musicSample } from './mix.js';
self.onmessage = ({ data: m }) => { try { const r = m.mix ? mixdown({ ...m.mix, onProgress: (u) => self.postMessage({ u }) }) : musicSample(m.music.mood, m.music.seconds); self.postMessage({ done: r }, [r.wav]); } catch (e) { self.postMessage({ error: e.message }); } };
