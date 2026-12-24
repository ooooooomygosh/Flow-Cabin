// QQ Music's word-timed lyrics (QRC) arrive as hex: a DES variant applied three times over a zlib stream.
// Rewritten for this app after LDDC (GPL-3.0, chenmozhijin) and QQMusicDecoder (GPL-3.0, WXRIW); see NOTICE.txt.
import { constants, inflateSync } from 'node:zlib';
import { unescapeHtml } from './json.ts';

const KEY = Buffer.from('!@#)(*$%123ZXC!@!@#)(NHL', 'latin1');

// The eight substitution boxes, one hex digit per entry. Several differ from standard DES on purpose.
const S = [
  'e4d12fb83a6c59070f74e2d1a6cb953841e8d62bfc973a50fc8249175b3ea06d',
  'f18e6b34972dc05a3d47f28fc01a69b50e7ba4d158c6932fd8a13f42b67c05e9',
  'a09e63f51dc7b428d709346a285ecbf1d6498f30b12c5ae71ad069874fe3b52c',
  '7de3069a1285bc4fd8b56f03472c1ae9a690cb7df13e52843f06aad8945bc72e',
  '2c417ab6853fd0e9eb2c47d150fa3986421bad78f9c5630eb8c71e2d6f09a453',
  'c1af92680d34e75baf427c9561de0b389ef528c3704a1db6432c95fabe17608d',
  '4b2ef08d3c975a61d0b7491ae35c2f8614bdc37eaf6805926bd814a7950fe23c',
  'd2846fb1a93e50c71fd8a374c56b0e927b419ce206adf35821e74a8dfc90356b',
].map((s) => [...s].map((c) => parseInt(c, 16)));

const P = [16, 7, 20, 21, 29, 12, 28, 17, 1, 15, 23, 26, 5, 18, 31, 10, 2, 8, 24, 14, 32, 27, 3, 9, 19, 13, 30, 6, 22, 11, 4, 25];
const PC1_C = [56, 48, 40, 32, 24, 16, 8, 0, 57, 49, 41, 33, 25, 17, 9, 1, 58, 50, 42, 34, 26, 18, 10, 2, 59, 51, 43, 35];
const PC1_D = [62, 54, 46, 38, 30, 22, 14, 6, 61, 53, 45, 37, 29, 21, 13, 5, 60, 52, 44, 36, 28, 20, 12, 4, 27, 19, 11, 3];
const PC2 = [13, 16, 10, 23, 0, 4, 2, 27, 14, 5, 20, 9, 22, 18, 11, 3, 25, 7, 15, 6, 26, 19, 12, 1, 40, 51, 30, 36, 46, 54, 29, 39, 50, 44, 32, 47, 43, 48, 38, 55, 33, 52, 45, 41, 49, 35, 28, 31];
const SHIFT = [1, 1, 2, 2, 2, 2, 2, 2, 1, 2, 2, 2, 2, 2, 2, 1];
const LEFT = [57, 49, 41, 33, 25, 17, 9, 1, 59, 51, 43, 35, 27, 19, 11, 3, 61, 53, 45, 37, 29, 21, 13, 5, 63, 55, 47, 39, 31, 23, 15, 7];

/** Bit n of a block, counted from the top of little-endian 32-bit words. */
const place = (n: number) => ({ byte: (n >> 5) * 4 + 3 - ((n & 31) >> 3), shift: 7 - (n & 7) });
const LEFT_AT = LEFT.map(place), RIGHT_AT = LEFT.map((n) => place(n - 1));
const bit = (a: Uint8Array, n: number) => { const p = place(n); return (a[p.byte] >> p.shift) & 1; };

/** Substitution and permutation in one lookup: box, then the six input bits. */
const SP = S.map((box, b) => Uint32Array.from({ length: 64 }, (_, v) => {
  const s = box[(v & 32) | ((v & 31) >> 1) | ((v & 1) << 4)];
  let out = 0;
  for (let i = 0; i < 32; i++) { const from = P[i] - 1 - b * 4; if (from >= 0 && from < 4 && (s >> (3 - from)) & 1) out |= 1 << (31 - i); }
  return out >>> 0;
}));

/** Sixteen round keys, each as eight groups of six bits. */
function schedule(key: Uint8Array): Uint8Array[] {
  let c = PC1_C.map((n) => bit(key, n)), d = PC1_D.map((n) => bit(key, n));
  return SHIFT.map((n) => {
    c = [...c.slice(n), ...c.slice(0, n)];
    d = [...d.slice(n), ...d.slice(0, n)];
    const out = new Uint8Array(8);
    // The original reads the second half one place off (27, not 28). Its data only decodes with the same slip.
    PC2.forEach((from, j) => { out[(j / 6) | 0] |= ((j < 24 ? c[from] : d[from - 27]) ?? 0) << (5 - (j % 6)); });
    return out;
  });
}

/** One DES pass over one block, in place. Reversed keys undo it. */
function crypt(a: Uint8Array, at: number, keys: Uint8Array[]): void {
  let l = 0, r = 0;
  for (let i = 0; i < 32; i++) {
    const x = LEFT_AT[i], y = RIGHT_AT[i];
    l = (l << 1) | ((a[at + x.byte] >> x.shift) & 1);
    r = (r << 1) | ((a[at + y.byte] >> y.shift) & 1);
  }
  for (const k of keys) {
    let f = 0;
    for (let b = 0; b < 8; b++) { const n = (b * 4 + 5) & 31; f ^= SP[b][(((r << n) | (r >>> (32 - n))) & 63) ^ k[b]]; }
    [l, r] = [r, l ^ f];
  }
  a.fill(0, at, at + 8);
  for (let i = 0; i < 32; i++) {
    const x = LEFT_AT[i], y = RIGHT_AT[i];
    a[at + x.byte] |= ((r >>> (31 - i)) & 1) << x.shift;
    a[at + y.byte] |= ((l >>> (31 - i)) & 1) << y.shift;
  }
}

const [K1, K2, K3] = [0, 8, 16].map((i) => schedule(KEY.subarray(i, i + 8)));
const PASSES = [[...K3].reverse(), K2, [...K1].reverse()];

/** Hex from the service → readable text (XML for QRC, LRC for translations). Throws on damaged input. */
export function decryptQrc(hex: string): string {
  const data = Buffer.from(hex, 'hex');
  for (let at = 0; at + 8 <= data.length; at += 8) for (const keys of PASSES) crypt(data, at, keys);
  return inflateSync(data, { finishFlush: constants.Z_SYNC_FLUSH }).toString('utf8');
}

/** The lyric body inside the QrcInfos XML; other text passes through. */
export function qrcBody(text: string): string {
  const body = /LyricContent="([\s\S]*?)"\s*\/>/.exec(text)?.[1];
  return (body === undefined ? text : unescapeHtml(body)).replace(/\r\n?/g, '\n').trim();
}
