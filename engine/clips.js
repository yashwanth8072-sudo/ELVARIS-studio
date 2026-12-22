// Pictures and clips for "footage" scenes: a still, or numbered frames cut from a video, ready for any moment in time.
export function makeMedia(env, map = {}, src = (f) => f) {
  return async (q) => {
    const m = map?.[q.i]; if (!m) return null;
    if (m.file) { const im = await env.loadImage(src(m.file)); return { still: true, frame: () => im }; }
    const seen = new Map(), at = (t) => Math.max(0, Math.min(m.count - 1, Math.floor(Math.max(0, t) * m.fps)));
    return {
      async load(t) { const n = at(t); if (seen.has(n)) return; seen.set(n, await env.loadImage(src(`${m.dir}/${String(n + 1).padStart(5, '0')}.jpg`))); if (seen.size > 4) seen.delete(seen.keys().next().value); },
      frame(t) { return seen.get(at(t)) || [...seen.values()].at(-1) || null; },
    };
  };
}
