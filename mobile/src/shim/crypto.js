// The two things the studio needs from node:crypto: SHA-1 of a text (names for cached work) and random bytes.
import { Buffer } from 'buffer';
const hex = (n) => (n >>> 0).toString(16).padStart(8, '0');
export function sha1(bytes) {
  const n = bytes.length, m = new Uint8Array(((n + 72) >> 6) << 6); m.set(bytes); m[n] = 0x80; const v = new DataView(m.buffer); v.setUint32(m.length - 8, Math.floor(n / 0x20000000)); v.setUint32(m.length - 4, n << 3);
  let a = 0x67452301, b = 0xefcdab89, c = 0x98badcfe, d = 0x10325476, e = 0xc3d2e1f0; const w = new Int32Array(80), rol = (x, s) => (x << s) | (x >>> (32 - s));
  for (let o = 0; o < m.length; o += 64) { for (let i = 0; i < 16; i++) w[i] = v.getInt32(o + i * 4); for (let i = 16; i < 80; i++) w[i] = rol(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1); let A = a, B = b, C = c, D = d, E = e; for (let i = 0; i < 80; i++) { const [f, k] = i < 20 ? [(B & C) | (~B & D), 0x5a827999] : i < 40 ? [B ^ C ^ D, 0x6ed9eba1] : i < 60 ? [(B & C) | (B & D) | (C & D), 0x8f1bbcdc] : [B ^ C ^ D, 0xca62c1d6]; const t = (rol(A, 5) + f + E + k + w[i]) | 0; E = D; D = C; C = rol(B, 30); B = A; A = t; } a = (a + A) | 0; b = (b + B) | 0; c = (c + C) | 0; d = (d + D) | 0; e = (e + E) | 0; }
  return [a, b, c, d, e].map(hex).join('');
}
export const createHash = () => { const p = []; return { update(x) { p.push(typeof x === 'string' ? new TextEncoder().encode(x) : x); return this; }, digest() { return sha1(Buffer.concat(p)); } }; };
export const randomBytes = (n) => Buffer.from(globalThis.crypto.getRandomValues(new Uint8Array(n)));
export default { createHash, randomBytes };
