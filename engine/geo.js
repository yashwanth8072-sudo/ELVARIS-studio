// Small map maths: unpack TopoJSON, project it flat (a map) or round (a globe). No libraries, same code in browser and Node.
import { clamp } from './core.js';
const RAD = Math.PI / 180;
export function decodeTopo(topo, object) {
  const { scale: [kx, ky], translate: [dx, dy] } = topo.transform, arcs = topo.arcs.map((a) => { let x = 0, y = 0; return a.map((p) => { x += p[0]; y += p[1]; return [x * kx + dx, y * ky + dy]; }); });
  const ring = (ix) => { const out = []; for (const i of ix) { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; for (let j = out.length ? 1 : 0; j < a.length; j++) out.push(a[j]); } return out; };
  const geoms = topo.objects[object].geometries; return geoms.map((g) => ({ name: g.properties?.name, id: g.id, polys: (g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : []).map((p) => p.map(ring)) }));
}
/** trace every polygon on a turning sphere; points on the far side slide along the edge so shapes stay closed */
export function orthoPath(c, geoms, r, lon0, lat0) {
  const sp = Math.sin(lat0 * RAD), cp = Math.cos(lat0 * RAD); c.beginPath();
  for (const g of geoms) for (const poly of g.polys) for (const ring of poly) {
    let seen = false; const pts = ring.map(([lo, la]) => { const l = (lo - lon0) * RAD, p = la * RAD, cl = Math.cos(l), x = Math.cos(p) * Math.sin(l), y = cp * Math.sin(p) - sp * Math.cos(p) * cl, z = sp * Math.sin(p) + cp * Math.cos(p) * cl; if (z > 0) { seen = true; return [x * r, -y * r]; } const m = Math.hypot(x, y) || 1; return [(x / m) * r * 1.02, (-y / m) * r * 1.02]; });
    if (!seen) continue; pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath();
  }
}
/** flat projection (Miller): keeps familiar shapes without Mercator's giant poles */
export const miller = ([lo, la]) => [lo * RAD, -1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * clamp(la, -89, 89) * RAD))];
export function boundsOf(geoms, { main = true } = {}) {   // the box around a country; far-away islands are ignored so France means France
  let B = null; const all = []; for (const g of geoms) { const ps = g.polys.map((p) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, area = 0; const q = p[0].map(miller); q.forEach(([x, y], i) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); const n = q[(i + 1) % q.length]; area += x * n[1] - n[0] * y; }); return { x0, y0, x1, y1, area: Math.abs(area / 2) }; }); const top = Math.max(...ps.map((p) => p.area)); all.push(...(main ? ps.filter((p) => p.area > top * 0.12) : ps)); }
  for (const p of all) B = B ? { x0: Math.min(B.x0, p.x0), y0: Math.min(B.y0, p.y0), x1: Math.max(B.x1, p.x1), y1: Math.max(B.y1, p.y1) } : { ...p }; return B;
}
export function flatPath(c, geoms) { c.beginPath(); for (const g of geoms) for (const poly of g.polys) for (const ring of poly) { let px = null; ring.forEach((q, i) => { const p = miller(q); if (i && Math.abs(p[0] - px) > 3) c.moveTo(p[0], p[1]); else c[i ? 'lineTo' : 'moveTo'](p[0], p[1]); px = p[0]; }); c.closePath(); } }
/** outlines projected once and thinned to what one zoom level can show, so a map redraws quickly */
export function project(geoms, tol = 0) {
  return geoms.map((g) => { const rings = []; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const poly of g.polys) for (const ring of poly) { const out = []; let px = 1e9, py = 1e9, a = 1e9, b = 1e9, e = -1e9, f = -1e9; for (let i = 0; i < ring.length; i++) { const [x, y] = miller(ring[i]); a = Math.min(a, x); e = Math.max(e, x); b = Math.min(b, y); f = Math.max(f, y); if (i === ring.length - 1 || Math.abs(x - px) + Math.abs(y - py) > tol) { out.push(x, y); px = x; py = y; } } if (out.length < 6 || (e - a < tol * 2 && f - b < tol * 2)) continue; rings.push(out); x0 = Math.min(x0, a); x1 = Math.max(x1, e); y0 = Math.min(y0, b); y1 = Math.max(y1, f); } return { name: g.name, rings, b: { x0, y0, x1, y1 } }; });
}
export function shapePath(c, shapes) { c.beginPath(); for (const g of shapes) for (const r of g.rings) { let px = r[0]; c.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) { if (Math.abs(r[i] - px) > 3) c.moveTo(r[i], r[i + 1]); else c.lineTo(r[i], r[i + 1]); px = r[i]; } c.closePath(); } }
/** the middle of the biggest piece, for pins and labels */
export function centreOf(g) { let best = null, ba = -1; for (const p of g.polys) { let a = 0, x = 0, y = 0; const q = p[0].map(miller); q.forEach((u, i) => { const v = q[(i + 1) % q.length], k = u[0] * v[1] - v[0] * u[1]; a += k; x += (u[0] + v[0]) * k; y += (u[1] + v[1]) * k; }); if (Math.abs(a) > ba) { ba = Math.abs(a); best = [x / (3 * a), y / (3 * a)]; } } return best; }
const COUNTRY = { usa: 'united states of america', us: 'united states of america', america: 'united states of america', 'united states': 'united states of america', uk: 'united kingdom', britain: 'united kingdom', 'great britain': 'united kingdom', england: 'united kingdom', scotland: 'united kingdom', holland: 'netherlands', 'czech republic': 'czechia', burma: 'myanmar', persia: 'iran', uae: 'united arab emirates', 'democratic republic of the congo': 'dem rep congo', drc: 'dem rep congo', congo: 'congo', 'ivory coast': 'cote divoire', turkiye: 'turkey', 'bosnia and herzegovina': 'bosnia and herz', 'dominican republic': 'dominican rep', 'central african republic': 'central african rep', 'south sudan': 's sudan', 'equatorial guinea': 'eq guinea', eswatini: 'eswatini', 'north macedonia': 'macedonia', 'soviet union': 'russia', ussr: 'russia' };
/** the form in which a country is looked up: "The Czech Republic" → "czechia" */
export function countryKey(s) { const k = String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]/g, '').replace(/^the /, '').trim(); return COUNTRY[k] || k; }
