// Drawn actions are kept as a short AV1 film in the plain IVF wrapping and decoded frame by frame, so that every frame can be asked for by number.
import type { ClipArt } from './types.ts';

interface Chunk { key: boolean; data: Uint8Array }
export interface Film {
  readonly art: ClipArt;
  /** The frame for this number, or the nearest earlier one that is ready. Belongs to the film: do not close it. */
  at(n: number): VideoFrame | null;
  /** Start decoding from the front. */
  rewind(): void;
  ready(): Promise<void>;
  /** Give back the decoder and its frames. `rewind` starts it anew. */
  close(): void;
}
/** Splits an IVF file into its frames. */
export function unwrap(buf: ArrayBuffer): { codec: string; w: number; h: number; chunks: Uint8Array[] } {
  const v = new DataView(buf); if (buf.byteLength < 32 || v.getUint32(0) !== 0x444b4946) throw new Error('not an IVF file');
  const codec = String.fromCharCode(...new Uint8Array(buf, 8, 4)), w = v.getUint16(12, true), h = v.getUint16(14, true), chunks: Uint8Array[] = []; let p = v.getUint16(6, true);
  while (p + 12 <= buf.byteLength) { const n = v.getUint32(p, true); p += 12; if (p + n > buf.byteLength) break; chunks.push(new Uint8Array(buf, p, n)); p += n; }
  return { codec, w, h, chunks };
}
const AHEAD = 6;
export async function openFilm(url: string, art: ClipArt): Promise<Film> {
  const r = await fetch(url); if (!r.ok) throw new Error(`film ${r.status}`); const f = unwrap(await r.arrayBuffer());
  const chunks: Chunk[] = f.chunks.map((data, i) => ({ data, key: i === 0 })), config: VideoDecoderConfig = { codec: f.codec === 'AV01' ? 'av01.0.12M.08' : 'vp09.00.40.08', codedWidth: f.w, codedHeight: f.h, optimizeForLatency: true, colorSpace: { primaries: 'bt709', transfer: 'bt709', matrix: 'bt709', fullRange: false } };
  let dec: VideoDecoder | null = null, sent = 0, broken = false, last = false; const got = new Map<number, VideoFrame>(), waiting: (() => void)[] = [];
  const clear = () => { for (const x of got.values()) x.close(); got.clear(); };
  const feed = (upTo: number) => { if (!dec || dec.state !== 'configured') return; const to = Math.min(chunks.length, upTo); for (; sent < to; sent++) dec.decode(new EncodedVideoChunk({ type: chunks[sent].key ? 'key' : 'delta', timestamp: sent, data: chunks[sent].data })); if (sent === chunks.length && !last) { last = true; void dec.flush().catch(() => {}); } };
  const start = () => { if (dec && dec.state !== 'closed') dec.close(); clear(); sent = 0; broken = last = false; dec = new VideoDecoder({ output: (x) => { got.set(x.timestamp, x); for (const w of waiting.splice(0)) w(); }, error: () => { broken = true; for (const w of waiting.splice(0)) w(); } }); dec.configure(config); feed(AHEAD); };
  start();
  return {
    art,
    at(n) { n = Math.max(0, Math.min(chunks.length - 1, Math.floor(n))); feed(n + AHEAD); let best = -1; for (const k of got.keys()) if (k <= n && k > best) best = k; for (const [k, x] of got) if (k < best) { x.close(); got.delete(k); } return got.get(best) ?? null; },
    rewind: start,
    async ready() { const until = performance.now() + 2500; while (!got.has(0) && !broken && performance.now() < until) await new Promise<void>((ok) => { waiting.push(ok); setTimeout(ok, 200); }); },
    close() { if (dec && dec.state !== 'closed') dec.close(); clear(); },
  };
}
