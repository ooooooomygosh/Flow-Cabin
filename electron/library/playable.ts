// Local files as byte sources. Two formats the browser cannot read are turned into WAV on the way out.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { fileSource, fileStream, type Source } from '../shell/serve.ts';

/** AIFF is WAV with the bytes the other way round, so any range can be converted while it is read. */
export async function aiffSource(file: string): Promise<Source | null> {
  const h = await fs.promises.open(file, 'r').catch(() => null); if (!h) return null;
  try {
    const { size } = await h.stat(), read = async (at: number, n: number) => { const b = Buffer.alloc(n); const r = await h.read(b, 0, n, at); return b.subarray(0, r.bytesRead); };
    const top = await read(0, 12), kind = top.toString('latin1', 8, 12);
    if (top.toString('latin1', 0, 4) !== 'FORM' || !/^AIF[FC]$/.test(kind)) return null;
    let channels = 0, bits = 0, rate = 0, code = 'NONE', data = 0, length = 0;
    for (let at = 12; at + 8 <= size;) {
      const c = await read(at, 8); if (c.length < 8) break;
      const id = c.toString('latin1', 0, 4), len = c.readUInt32BE(4);
      if (id === 'COMM') { const b = await read(at + 8, Math.min(len, 22)); channels = b.readUInt16BE(0); bits = b.readUInt16BE(6); rate = extended(b.subarray(8, 18)); if (kind === 'AIFC' && b.length >= 22) code = b.toString('latin1', 18, 22); }
      if (id === 'SSND') { const b = await read(at + 8, 4), skip = b.readUInt32BE(0); data = at + 16 + skip; length = Math.min(len - 8 - skip, size - data); }
      at += 8 + len + (len & 1);
    }
    const float = /^fl32$/i.test(code), bytes = Math.ceil(bits / 8), frame = channels * bytes;
    if (!frame || !rate || !data || length <= 0 || !(float || ['NONE', 'twos', 'sowt', 'in24', 'in32'].includes(code))) return null;
    length -= length % frame;
    const head = Buffer.alloc(44); head.write('RIFF', 0); head.writeUInt32LE(36 + length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(float ? 3 : 1, 20); head.writeUInt16LE(channels, 22);
    head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * frame, 28); head.writeUInt16LE(frame, 32); head.writeUInt16LE(bytes * 8, 34); head.write('data', 36); head.writeUInt32LE(length, 40);
    const swap = code !== 'sowt' && bytes > 1;
    return { size: 44 + length, type: 'audio/wav', read: (start, end) => wav(file, head, data, bytes, swap, start, end) };
  } catch { return null; } finally { await h.close(); }
}
function wav(file: string, head: Buffer, data: number, bytes: number, swap: boolean, start: number, end: number): ReadableStream<Uint8Array> {
  const from = Math.max(0, start - 44), to = end - 44; // inside the samples
  const a = from - (from % bytes), z = to - (to % bytes) + bytes - 1; // whole samples around them
  let rest: Uint8Array = new Uint8Array(0);
  const body = to < 0 ? null : fileStream(file, data + a, data + z).getReader(); let led = start >= 44, at = a;
  return new ReadableStream<Uint8Array>({
    async pull(c) {
      if (!led) { led = true; c.enqueue(new Uint8Array(head.subarray(start, Math.min(44, end + 1)))); if (!body) c.close(); return; }
      for (;;) {
        const { done, value } = await body!.read(); if (done) { c.close(); return; }
        const all = new Uint8Array(rest.length + value.length); all.set(rest); all.set(value, rest.length);
        const whole = all.length - (all.length % bytes); rest = all.slice(whole); if (!whole) continue;
        const out = all.subarray(0, whole);
        if (swap) for (let i = 0; i < whole; i += bytes) for (let l = i, r = i + bytes - 1; l < r; l++, r--) { const t = out[l]; out[l] = out[r]; out[r] = t; }
        if (bytes === 1) for (let i = 0; i < whole; i++) out[i] ^= 0x80; // 8-bit samples are signed in one and not in the other
        const s = Math.max(0, from - at), e = Math.min(whole, to - at + 1); at += whole;
        c.enqueue(out.subarray(s, e)); return;
      }
    },
    cancel: () => body?.cancel(),
  }, { highWaterMark: 1 });
}
/** 80-bit float, the way AIFF writes its sample rate. */
const extended = (b: Buffer) => Math.round((b.readUInt32BE(2) + b.readUInt32BE(6) / 2 ** 32) * 2 ** (((b[0] & 0x7f) << 8 | b[1]) - 16383 - 31));

/** Apple Lossless has no decoder in the browser. macOS brings one; the result is kept for a while. */
export function createAlac(dir: string, run: typeof execFile = execFile) {
  const jobs = new Map<string, Promise<string | null>>();
  return async (file: string): Promise<Source | null> => {
    if (process.platform !== 'darwin') return null;
    const s = await fs.promises.stat(file).catch(() => null); if (!s) return null;
    const out = path.join(dir, `${crypto.createHash('sha1').update(`${file}\n${s.mtimeMs}\n${s.size}`).digest('hex')}.wav`);
    let job = jobs.get(out);
    if (!job) {
      job = (async () => {
        if (await fs.promises.access(out).then(() => true, () => false)) { const t = new Date(); await fs.promises.utimes(out, t, t).catch(() => {}); return out; }
        await fs.promises.mkdir(dir, { recursive: true });
        const old = await Promise.all((await fs.promises.readdir(dir)).map(async (n) => ({ n, t: (await fs.promises.stat(path.join(dir, n)).catch(() => null))?.mtimeMs ?? 0 })));
        for (const x of old.sort((a, b) => b.t - a.t).slice(5)) await fs.promises.rm(path.join(dir, x.n), { force: true });
        const tmp = `${out}.${process.pid}.tmp`;
        const ok = await new Promise<boolean>((r) => run('/usr/bin/afconvert', ['-f', 'WAVE', '-d', 'LEI24', file, tmp], { timeout: 60_000 }, (e) => r(!e)));
        if (!ok) { await fs.promises.rm(tmp, { force: true }); return null; }
        await fs.promises.rename(tmp, out); return out;
      })().finally(() => jobs.delete(out));
      jobs.set(out, job);
    }
    const wavFile = await job; return wavFile ? fileSource(wavFile, 'audio/wav') : null;
  };
}
