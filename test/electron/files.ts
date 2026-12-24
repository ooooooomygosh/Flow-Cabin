// Small audio files made in code: enough of FLAC, MP3 and AIFF for tags, pictures and lyrics.
import fs from 'node:fs';
import path from 'node:path';
import { deflateSync, crc32 } from 'node:zlib';

export function png(width = 1, height = width, shade = 0): Buffer {
  const chunk = (id: string, data: Buffer) => { const b = Buffer.concat([Buffer.alloc(4), Buffer.from(id), data, Buffer.alloc(4)]); b.writeUInt32BE(data.length, 0); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, 0, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: height }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(width, shade)]))))), chunk('IEND', Buffer.alloc(0))]);
}
export function flac(tags: Record<string, string | string[]>, o: { seconds?: number; picture?: Buffer } = {}): Buffer {
  const block = (type: number, data: Buffer, last = false) => Buffer.concat([Buffer.from([type | (last ? 0x80 : 0), data.length >> 16, data.length >> 8 & 255, data.length & 255]), data]);
  const rate = 44100, total = BigInt(Math.round((o.seconds ?? 200) * rate)), info = Buffer.alloc(34); info.writeUInt16BE(4096, 0); info.writeUInt16BE(4096, 2);
  info.writeBigUInt64BE((BigInt(rate) << 44n) | (1n << 41n) | (15n << 36n) | total, 10);
  const str = (s: string) => { const b = Buffer.from(s), n = Buffer.alloc(4); n.writeUInt32LE(b.length); return Buffer.concat([n, b]); };
  const list = Object.entries(tags).flatMap(([k, v]) => [v].flat().map((x) => `${k}=${x}`)), n = Buffer.alloc(4); n.writeUInt32LE(list.length);
  const be = (x: number) => { const b = Buffer.alloc(4); b.writeUInt32BE(x); return b; };
  const parts = [block(4, Buffer.concat([str('test'), n, ...list.map(str)]), !o.picture)];
  if (o.picture) parts.push(block(6, Buffer.concat([be(3), be(9), Buffer.from('image/png'), be(0), be(1), be(1), be(24), be(0), be(o.picture.length), o.picture]), true));
  return Buffer.concat([Buffer.from('fLaC'), block(0, info), ...parts, Buffer.from([0xff, 0xf8, 0xc9, 0x18, 0, 0]), Buffer.alloc(64)]);
}
/** ID3v2.3 frames before a second of silent MPEG frames. Text in Latin-1 bytes, as old programs wrote it. */
export function mp3(frames: [string, Buffer][]): Buffer {
  const body = Buffer.concat(frames.map(([id, data]) => { const h = Buffer.alloc(10); h.write(id, 0); h.writeUInt32BE(data.length, 4); return Buffer.concat([h, data]); }));
  const head = Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, body.length >> 21 & 127, body.length >> 14 & 127, body.length >> 7 & 127, body.length & 127]);
  const frame = Buffer.concat([Buffer.from([0xff, 0xfb, 0x90, 0x00]), Buffer.alloc(413)]); return Buffer.concat([head, body, ...Array.from({ length: 40 }, () => frame)]);
}
export const latin = (b: Buffer | string) => Buffer.concat([Buffer.from([0]), Buffer.from(b)]);
export const wide = (s: string) => Buffer.concat([Buffer.from([1, 0xff, 0xfe]), Buffer.from(s, 'utf16le')]);

export function aiff(samples: number[], o: { rate?: number; code?: 'sowt' } = {}): Buffer {
  const chunk = (id: string, d: Buffer) => { const h = Buffer.alloc(8); h.write(id); h.writeUInt32BE(d.length, 4); return Buffer.concat([h, d, Buffer.alloc(d.length & 1)]); };
  const comm = Buffer.alloc(18), rate = o.rate ?? 44100, e = Math.floor(Math.log2(rate)); comm.writeUInt16BE(1, 0); comm.writeUInt32BE(samples.length, 2); comm.writeUInt16BE(16, 6); comm.writeUInt16BE(16383 + e, 8); comm.writeUInt32BE(rate * 2 ** (31 - e), 10);
  const data = Buffer.alloc(8 + samples.length * 2); samples.forEach((s, i) => (o.code ? data.writeInt16LE(s, 8 + i * 2) : data.writeInt16BE(s, 8 + i * 2)));
  const body = Buffer.concat([Buffer.from(o.code ? 'AIFC' : 'AIFF'), chunk('COMM', o.code ? Buffer.concat([comm, Buffer.from('sowt\0\0')]) : comm), chunk('SSND', data)]), h = Buffer.alloc(8); h.write('FORM'); h.writeUInt32BE(body.length, 4); return Buffer.concat([h, body]);
}
export function write(dir: string, files: Record<string, Buffer | string>): void { for (const [name, data] of Object.entries(files)) { const f = path.join(dir, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); } }
