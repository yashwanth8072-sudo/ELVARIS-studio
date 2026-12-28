// Turns meshes into a lit picture without a graphics card, so the preview and the finished video are the same everywhere.
// Soft daylight from the upper left, sky light from above, real shadows, a little shine and clean edges.
const { sqrt, min, max, floor, ceil, abs } = Math;

const GAMMA = new Uint8Array(4097); for (let i = 0; i < 4097; i++) { const v = i / 1024, t = v < 0.75 ? v : 0.75 + (1 - Math.exp(-(v - 0.75) * 2.2)) * 0.25; GAMMA[i] = Math.round(255 * min(1, t) ** (1 / 2.2)); }
const FOUR = [[0, 0], [1, 0], [0, 1], [1, 1]], pool = {}; const take = (key, T, n) => { let a = pool[key]; if (!a || a.length < n) a = pool[key] = new T(Math.ceil(n * 1.25)); return a; };
const unit = (v) => { const l = Math.hypot(...v); return v.map((q) => q / l); };
export const DAYLIGHT = { dir: unit([-0.46, 0.7, 0.8]), sun: [1.3, 1.2, 1.06], sky: [0.5, 0.56, 0.66], floor: [0.36, 0.32, 0.29], fog: null };

/** parts: [{ mesh, m: 3×4 matrix or null, bones: [3×4...], ghost, shift }], cam: { eye, f, cx, cy, pitch, yaw } (yaw walks the
 *  camera round the middle of the scene, to the right when positive; the light stays where it is).
 *  Returns { data, x, y, w, h }: colours for a window of the w×h picture, empty where nothing was drawn. */
export function render(parts, cam, w, h, { ss = 2, light = DAYLIGHT, shadow = 420, full = false, sky = null, occlude = 0, keep = null } = {}) {
  const solid = parts.filter((p) => !p.ghost), ghost = parts.filter((p) => p.ghost); let nv = 0, nt = 0; for (const p of parts) { nv += p.mesh.n; nt += p.mesh.I.length / 3; }
  const X = take('X', Float32Array, nv), Y = take('Y', Float32Array, nv), Q = take('Q', Float32Array, nv), G = take('G', Float32Array, nv * 3), N = take('N', Float32Array, nv * 3);
  const yc = Math.cos(cam.yaw || 0), ys = Math.sin(cam.yaw || 0), [ec, ey, ed] = cam.eye, ex = ec * yc + ed * ys, ez = ed * yc - ec * ys, f = cam.f * ss, cx = cam.cx * ss, cy = cam.cy * ss, cp = Math.cos(cam.pitch || 0), sp = Math.sin(cam.pitch || 0), W0 = w * ss, H0 = h * ss; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, v = 0; const base = new Map();
  for (const p of parts) {
    const { mesh: { P, N: M, n, J, W }, bones, m } = p; base.set(p, v);
    for (let i = 0; i < n; i++, v++) {
      const a = i * 3, o = v * 3, px = P[a], py = P[a + 1], pz = P[a + 2], qx = M[a], qy = M[a + 1], qz = M[a + 2]; let gx = px, gy = py, gz = pz, hx = qx, hy = qy, hz = qz;
      const B = bones ? bones[J[i * 2]] : m; if (B) { gx = B[0] * px + B[1] * py + B[2] * pz + B[3]; gy = B[4] * px + B[5] * py + B[6] * pz + B[7]; gz = B[8] * px + B[9] * py + B[10] * pz + B[11]; hx = B[0] * qx + B[1] * qy + B[2] * qz; hy = B[4] * qx + B[5] * qy + B[6] * qz; hz = B[8] * qx + B[9] * qy + B[10] * qz; }
      if (bones && W[i] < 0.999) { const D = bones[J[i * 2 + 1]], s = W[i], r = 1 - s; gx = gx * s + r * (D[0] * px + D[1] * py + D[2] * pz + D[3]); gy = gy * s + r * (D[4] * px + D[5] * py + D[6] * pz + D[7]); gz = gz * s + r * (D[8] * px + D[9] * py + D[10] * pz + D[11]); hx = hx * s + r * (D[0] * qx + D[1] * qy + D[2] * qz); hy = hy * s + r * (D[4] * qx + D[5] * qy + D[6] * qz); hz = hz * s + r * (D[8] * qx + D[9] * qy + D[10] * qz); }
      G[o] = gx; G[o + 1] = gy; G[o + 2] = gz; N[o] = hx; N[o + 1] = hy; N[o + 2] = hz; const dx = gx - ex, dz = ez - gz, rx = dx * yc + dz * ys, ry = gy - ey, rz = dz * yc - dx * ys, Z = max(0.05, rz * cp - ry * sp), yy = ry * cp + rz * sp, iz = 1 / Z, sx = cx + f * rx * iz, sy = cy - f * yy * iz; X[v] = sx; Y[v] = sy; Q[v] = iz; if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
    }
  }
  if (full) { x0 = y0 = 0; x1 = W0; y1 = H0; } x0 = max(0, floor(x0 / ss) * ss - ss); y0 = max(0, floor(y0 / ss) * ss - ss); x1 = min(W0, ceil(x1 / ss) * ss + ss); y1 = min(H0, ceil(y1 / ss) * ss + ss); const bw = x1 - x0, bh = y1 - y0; if (bw <= 0 || bh <= 0) return null;
  const np = bw * bh, D = take('D', Float32Array, np), T = take('T', Int32Array, np), U = take('U', Float32Array, np), V = take('V', Float32Array, np), tri = take('tri', Uint32Array, nt * 3), own = take('own', Uint16Array, nt);
  let nT = 0;
  const raster = (list) => { for (const p of list) {
    const I = p.mesh.I, b = base.get(p), at = parts.indexOf(p), two = p.mesh.two; for (let i = 0; i < I.length; i += 3) {
      const a = b + I[i], c = b + I[i + 1], d = b + I[i + 2], ax = X[a] - x0, ay = Y[a] - y0, bx = X[c] - x0, by = Y[c] - y0, gx = X[d] - x0, gy = Y[d] - y0, ar = (bx - ax) * (gy - ay) - (by - ay) * (gx - ax); if (ar >= 0 && !two) continue; if (abs(ar) < 1e-9 || Q[a] > 15 || Q[c] > 15 || Q[d] > 15) continue;
      const l = max(0, ceil(min(ax, bx, gx) - 0.5)), r = min(bw - 1, floor(max(ax, bx, gx) - 0.5)), t = max(0, ceil(min(ay, by, gy) - 0.5)), e = min(bh - 1, floor(max(ay, by, gy) - 0.5)); if (l > r || t > e) continue;
      const k = 1 / ar, ua = (by - gy) * k, ub = (gx - bx) * k, va = (gy - ay) * k, vb = (ax - gx) * k, z0 = Q[a], z1 = Q[c], z2 = Q[d], id = nT; tri[nT * 3] = a; tri[nT * 3 + 1] = c; tri[nT * 3 + 2] = d; own[nT] = at; nT++;
      for (let y = t; y <= e; y++) { let u = (l + 0.5 - gx) * ua + (y + 0.5 - gy) * ub, q = (l + 0.5 - gx) * va + (y + 0.5 - gy) * vb, o = y * bw + l; for (let x = l; x <= r; x++, o++, u += ua, q += va) { if (u < 0 || q < 0 || u + q > 1) continue; const z = z0 * u + z1 * q + z2 * (1 - u - q); if (z <= D[o]) continue; D[o] = z; T[o] = id; U[o] = u; V[o] = q; } }
    } } };
  D.fill(0, 0, np); T.fill(-1, 0, np); raster(solid);

  // the same meshes seen from the lamp tell us what lies in shadow
  const [lx, ly, lz] = light.dir, rl = Math.hypot(lx, lz) || 1, r0 = lz / rl, r2 = -lx / rl, SN = shadow; let SM = null, sx0 = 1e9, sx1 = -1e9, sy0 = 1e9, sy1 = -1e9; const ux = -ly * lx / rl, uy = rl, uz = -ly * lz / rl;
  if (SN) {
    const LX = take('LX', Float32Array, nv), LY = take('LY', Float32Array, nv), LZ = take('LZ', Float32Array, nv); for (const p of solid) { if (!p.mesh.cast) continue; const b = base.get(p); for (let i = b; i < b + p.mesh.n; i++) { const o = i * 3, x = G[o], y = G[o + 1], z = G[o + 2], a = x * r0 + z * r2, c = x * ux + y * uy + z * uz; LX[i] = a; LY[i] = c; LZ[i] = x * lx + y * ly + z * lz; if (a < sx0) sx0 = a; if (a > sx1) sx1 = a; if (c < sy0) sy0 = c; if (c > sy1) sy1 = c; } }
    const kx = (SN - 4) / (sx1 - sx0 || 1), ky = (SN - 4) / (sy1 - sy0 || 1); SM = take('SM', Float32Array, SN * SN); SM.fill(-1e9, 0, SN * SN);
    for (const p of solid) { if (!p.mesh.cast) continue; const I = p.mesh.I, b = base.get(p); for (let i = 0; i < I.length; i += 3) { const a = b + I[i], c = b + I[i + 1], d = b + I[i + 2], ax = (LX[a] - sx0) * kx + 2, ay = (LY[a] - sy0) * ky + 2, bx = (LX[c] - sx0) * kx + 2, by = (LY[c] - sy0) * ky + 2, gx = (LX[d] - sx0) * kx + 2, gy = (LY[d] - sy0) * ky + 2, ar = (bx - ax) * (gy - ay) - (by - ay) * (gx - ax); if (abs(ar) < 1e-9) continue; const l = max(0, floor(min(ax, bx, gx))), r = min(SN - 1, ceil(max(ax, bx, gx))), t = max(0, floor(min(ay, by, gy))), e = min(SN - 1, ceil(max(ay, by, gy))), k = 1 / ar, ua = (by - gy) * k, ub = (gx - bx) * k, va = (gy - ay) * k, vb = (ax - gx) * k; for (let y = t; y <= e; y++) for (let x = l; x <= r; x++) { const u = (x + 0.5 - gx) * ua + (y + 0.5 - gy) * ub, q = (x + 0.5 - gx) * va + (y + 0.5 - gy) * vb; if (u < 0 || q < 0 || u + q > 1) continue; const z = LZ[a] * u + LZ[c] * q + LZ[d] * (1 - u - q), o = y * SN + x; if (z > SM[o]) SM[o] = z; } } }
    SM.kx = kx; SM.ky = ky; SM.bias = 2.4 / min(kx, ky) + 0.004;
  }
  const lit = (x, y, z, nl, nx, ny, nz) => { if (!SM) return 1; const off = SM.bias * 1.5; x += nx * off; y += ny * off; z += nz * off; const a = (x * r0 + z * r2 - sx0) * SM.kx + 2, b = (x * ux + y * uy + z * uz - sy0) * SM.ky + 2, d = x * lx + y * ly + z * lz + SM.bias * (0.5 + 1.2 * (1 - nl)); let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const p = (a + i * 1.7 + j * 0.5) | 0, q = (b + j * 1.7 - i * 0.5) | 0; if (p < 0 || q < 0 || p >= SN || q >= SN || SM[q * SN + p] <= d) s++; } return s / 9; };
  // corners get darker: how much of the neighbourhood lies in front of a point
  let O = null, ow = 0; if (occlude) { const st = 3; ow = ceil(bw / st); const oh = ceil(bh / st), R = occlude; O = new Float32Array(ow * oh).fill(1); const tmp = new Float32Array(ow * oh), K = 14; for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) { const o = min(bh - 1, y * st) * bw + min(bw - 1, x * st), q = D[o]; if (!q) continue; const z = 1 / q, rad = min(130, (f * R) / z), j = ((x * 7 + y * 13) % 16) * 0.39; let c = 0; for (let i = 0; i < K; i++) { const a = i * 2.399 + j, k = rad * sqrt((i + 0.5) / K), xx = (x * st + Math.cos(a) * k) | 0, yy = (y * st + Math.sin(a) * k) | 0, x2 = (x * st - Math.cos(a) * k) | 0, y2 = (y * st - Math.sin(a) * k) | 0; if (xx < 0 || yy < 0 || xx >= bw || yy >= bh || x2 < 0 || y2 < 0 || x2 >= bw || y2 >= bh) continue; const d1 = D[yy * bw + xx], d2 = D[y2 * bw + x2]; if (!d1 || !d2) continue; const e = (d1 + d2) / 2 - q, dz = e * z * z; if (dz > 0.012 * z * 0.25) c += min(1, dz / (R * 0.22)) * max(0, 1 - dz / (R * 1.6)); } tmp[y * ow + x] = c / K; }
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) { let s = 0, n = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const a = x + i, b = y + j; if (a < 0 || b < 0 || a >= ow || b >= oh) continue; s += tmp[b * ow + a]; n++; } O[y * ow + x] = 1 - min(0.42, (s / n) * 1.05); } O.st = st; }

  const R = take('R', Uint8ClampedArray, np * 4); R.fill(0, 0, np * 4); const col = [0, 0, 0], [SR, SG, SB] = light.sun, K = light.sky, F = light.floor, fog = light.fog;
  const shade = (o, px, py, over) => {
    const t = T[o] * 3, a = tri[t], b = tri[t + 1], c = tri[t + 2], p = parts[own[t / 3]], M = p.mesh, v0 = base.get(p); let u = U[o], q = V[o], s = 1 - u - q; const z = D[o]; u = (u * Q[a]) / z; q = (q * Q[b]) / z; s = (s * Q[c]) / z;
    const A = a * 3, B = b * 3, E = c * 3; let nx = N[A] * u + N[B] * q + N[E] * s, ny = N[A + 1] * u + N[B + 1] * q + N[E + 1] * s, nz = N[A + 2] * u + N[B + 2] * q + N[E + 2] * s; const l = 1 / (sqrt(nx * nx + ny * ny + nz * nz) || 1); nx *= l; ny *= l; nz *= l;
    const gx = G[A] * u + G[B] * q + G[E] * s, gy = G[A + 1] * u + G[B + 1] * q + G[E + 1] * s, gz = G[A + 2] * u + G[B + 2] * q + G[E + 2] * s, ca = (a - v0) * 3, cb = (b - v0) * 3, cc = (c - v0) * 3, C = M.C; col[0] = C[ca] * u + C[cb] * q + C[cc] * s; col[1] = C[ca + 1] * u + C[cb + 1] * q + C[cc + 1] * s; col[2] = C[ca + 2] * u + C[cb + 2] * q + C[cc + 2] * s;
    if (M.tex) { const t = M.tex, P = M.P, ax = P[ca + t.axis] * u + P[cb + t.axis] * q + P[cc + t.axis] * s; if (abs(ax - t.plane) < t.eps) { const k = t.axis ? 0 : 2, a = min(t.w - 1.001, max(0, (P[ca + k] * u + P[cb + k] * q + P[cc + k] * s - t.u0) * t.ku - 0.5)), b = min(t.h - 1.001, max(0, (P[ca + 1] * u + P[cb + 1] * q + P[cc + 1] * s - t.v0) * t.kv - 0.5)), i = a | 0, j = b | 0, fa = a - i, fb = b - j, o0 = (j * t.w + i) * 3, o1 = o0 + t.w * 3, d = t.d; for (let e = 0; e < 3; e++) col[e] = (d[o0 + e] * (1 - fa) + d[o0 + 3 + e] * fa) * (1 - fb) + (d[o1 + e] * (1 - fa) + d[o1 + 3 + e] * fa) * fb; } }
    let ao = M.A[a - v0] * u + M.A[b - v0] * q + M.A[c - v0] * s; if (O) ao *= O[floor(py / O.st) * ow + floor(px / O.st)]; let wx = ex - gx, wy = ey - gy, wz = ez - gz; const wl = 1 / sqrt(wx * wx + wy * wy + wz * wz); wx *= wl; wy *= wl; wz *= wl; let nv = nx * wx + ny * wy + nz * wz; if (nv < 0) { if (M.two) { nx = -nx; ny = -ny; nz = -nz; } nv = -nv; }
    let gloss = M.gloss; if (M.mat) { const g = M.mat(gx, gy, gz, nx, ny, nz, col, 1 / wl); if (g !== undefined) gloss = g; }
    let r, g, bl; if (M.glow) { r = col[0] * M.glow; g = col[1] * M.glow; bl = col[2] * M.glow; } else {
      const nl = nx * lx + ny * ly + nz * lz, sh = nl > -0.2 ? lit(gx, gy, gz, max(0, nl), nx, ny, nz) : 0, soft = M.skin ? 0.3 : 0.12, wrap = max(0, (nl + soft) / (1 + soft)), d = wrap * (0.12 + 0.88 * sh), up = ny * 0.5 + 0.5, front = max(0, nz * 0.8 + nx * 0.35) * 0.2, red = M.skin ? max(0, 1 - abs(nl - 0.05) * 3.2) * 0.1 * sh : 0;
      const hx = lx + wx, hy = ly + wy, hz = lz + wz, hl = 1 / sqrt(hx * hx + hy * hy + hz * hz); let k = max(0, (nx * hx + ny * hy + nz * hz) * hl); const fr = (1 - nv) ** 3; k *= k; k *= k; k *= k; k *= k; if (gloss > 0.5) { k *= k; k *= 1.8; } k *= k * gloss * 0.75 * sh; const e = fr * (0.12 + gloss * 0.35) * ao * (0.4 + 0.6 * up);
      r = col[0] * (d * SR + (F[0] + (K[0] - F[0]) * up + front) * ao + red * 1.6) + k + e * 0.8; g = col[1] * (d * SG + (F[1] + (K[1] - F[1]) * up + front) * ao) + k + e * 0.88; bl = col[2] * (d * SB + (F[2] + (K[2] - F[2]) * up + front) * ao) + k + e; }
    if (fog && !M.nofog) { const e = 1 - Math.exp(-max(0, 1 / wl - (fog.from || 0)) * fog.k); r += (fog.c[0] - r) * e; g += (fog.c[1] - g) * e; bl += (fog.c[2] - bl) * e; }
    const w4 = o * 4; if (over) { const k = p.ghost.a + (1 - nv) ** 2 * p.ghost.rim, al = min(0.96, k), back = R[w4 + 3] / 255, i = 1 - al; R[w4] = (GAMMA[min(4096, (r * 1024) | 0)] * al + R[w4] * back * i) / (al + back * i); R[w4 + 1] = (GAMMA[min(4096, (g * 1024) | 0)] * al + R[w4 + 1] * back * i) / (al + back * i); R[w4 + 2] = (GAMMA[min(4096, (bl * 1024) | 0)] * al + R[w4 + 2] * back * i) / (al + back * i); R[w4 + 3] = 255 * (al + back * i); }
    else { R[w4] = GAMMA[max(0, min(4096, (r * 1024) | 0))]; R[w4 + 1] = GAMMA[max(0, min(4096, (g * 1024) | 0))]; R[w4 + 2] = GAMMA[max(0, min(4096, (bl * 1024) | 0))]; R[w4 + 3] = 255; }
  };
  // inside a surface one look per pixel is enough; edges get every fine pixel
  const once = !full && ss === 2, copy = (a, b) => { a *= 4; b *= 4; R[b] = R[a]; R[b + 1] = R[a + 1]; R[b + 2] = R[a + 2]; R[b + 3] = R[a + 3]; };
  const flat = (o) => { const a = T[o], b = T[o + 1], c = T[o + bw], d = T[o + bw + 1]; if (a < 0 || b < 0 || c < 0 || d < 0) return false; const p = own[a]; if (own[b] !== p || own[c] !== p || own[d] !== p) return false; const z = D[o] * 0.004; return abs(D[o + bw + 1] - D[o]) < z && abs(D[o + 1] - D[o + bw]) < z; };
  const all = (over) => { for (let y = 0; y < bh; y += 2) for (let x = 0; x < bw; x += 2) { const o = y * bw + x; if (flat(o)) { shade(o, x, y, over); copy(o, o + 1); copy(o, o + bw); copy(o, o + bw + 1); } else for (const [i, j] of FOUR) { const q = o + i + j * bw; if (T[q] >= 0) shade(q, x + i, y + j, over); } } };
  if (once) all(0); else for (let y = 0, o = 0; y < bh; y++) for (let x = 0; x < bw; x++, o++) if (T[o] >= 0) shade(o, x, y, 0); else if (sky) { sky((x + x0) / W0, (y + y0) / H0, col); R[o * 4] = col[0]; R[o * 4 + 1] = col[1]; R[o * 4 + 2] = col[2]; R[o * 4 + 3] = 255; }
  let depth = null; if (full) { const n = bw / ss, m = bh / ss; depth = new Float32Array(n * m); for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) depth[y * n + x] = D[y * ss * bw + x * ss]; }
  if (ghost.length) { D.fill(0, 0, np); T.fill(-1, 0, np); raster(ghost); if (once) all(1); else for (let y = 0, o = 0; y < bh; y++) for (let x = 0; x < bw; x++, o++) if (T[o] >= 0) shade(o, x, y, 1); }
  // average the fine pixels into clean edges
  const ow2 = bw / ss, oh2 = bh / ss, out = new Uint8ClampedArray(ow2 * oh2 * 4), n2 = ss * ss; for (let y = 0, o = 0; y < oh2; y++) for (let x = 0; x < ow2; x++, o += 4) { let r = 0, g = 0, b = 0, a = 0; for (let j = 0; j < ss; j++) { let q = ((y * ss + j) * bw + x * ss) * 4; for (let i = 0; i < ss; i++, q += 4) { const k = R[q + 3]; if (!k) continue; r += R[q] * k; g += R[q + 1] * k; b += R[q + 2] * k; a += k; } } if (a) { out[o] = r / a; out[o + 1] = g / a; out[o + 2] = b / a; out[o + 3] = a / n2; } }
  return { data: out, x: x0 / ss, y: y0 / ss, w: ow2, h: oh2, depth };
}
export function toCanvas(mk, pic) { const cv = mk(pic.w, pic.h), c = cv.getContext('2d'), id = c.createImageData(pic.w, pic.h); id.data.set(pic.data); c.putImageData(id, 0, 0); return cv; }

// ── small matrices (3×4, row by row) ─────────────────────────────────────────────────────────────────────────────────
export const I34 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
export const mul = (a, b) => { const o = new Array(12); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0); return o; };
export const move = (x, y, z) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
export const size = (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
export const rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]; };
export const ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]; };
export const rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]; };
export const chain = (...m) => m.reduce(mul);
