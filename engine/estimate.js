// Word times without a voice: used to preview a script before it is narrated, and for captions-only videos.
const SYL = /[aeiouyáéíóúàèìòùâêîôûãõäëïöüœæ]+/gi;
export function syllables(w) { if (/[\u0900-\u097f]/.test(w)) return Math.max(1, (w.match(/[\u0904-\u0939\u0958-\u0961]/g) || []).length * 0.8); const d = (w.match(/\d/g) || []).length; return Math.max(1, (w.toLowerCase().replace(/e$/, '').match(SYL) || []).length + d * 1.6); }
export function estimate(parts, { rate = 1, lead = 0.25, tail = 0.6 } = {}) {
  let t = lead; const words = []; parts.forEach((p, part) => { const ws = String(p.text ?? p).split(/\s+/).filter(Boolean); ws.forEach((w) => { const d = (0.115 + syllables(w) * 0.128) / rate; words.push({ w, part, s: +t.toFixed(3), e: +(t + d).toFixed(3) }); t += d + (/[.!?…]["”’)]*$/.test(w) ? 0.42 : /[,;:—–]["”’)]*$/.test(w) ? 0.2 : 0.012) / rate; }); t += Number(p.pause) || 0; }); return { words, duration: +(t + tail).toFixed(3) };
}
/** a page is read, not spoken: every paragraph gets an equal share of the time, so the cuts come at a steady beat */
export function pageTiming(parts, seconds) { const step = seconds / Math.max(1, parts.length), words = []; parts.forEach((p, part) => { const ws = String(p.text ?? p).split(/\s+/).filter(Boolean), a = part * step + 0.12, d = Math.max(0.05, step - 0.17) / Math.max(1, ws.length); ws.forEach((w, i) => words.push({ w, part, s: +(a + i * d).toFixed(3), e: +(a + (i + 1) * d).toFixed(3) })); }); return { words, duration: seconds }; }
