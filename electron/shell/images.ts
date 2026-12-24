// Online covers: fetched once from a short list of hosts, kept on disk, dropped oldest first past the limit.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { renameSoon } from '../store/files.ts';

// QQ 音乐, avatars, 网易云, Apple, Cover Art Archive, Discogs.
const HOSTS = [
  /^y\.gtimg\.cn$/, /^y\.qq\.com$/, /^music-file\.y\.qq\.com$/, /^qpic\.y\.qq\.com$/, /^[a-z0-9]+\.qlogo\.cn$/, /^imgcache\.qq\.com$/, /^p\.qpic\.cn$/,
  /^[a-z0-9]+\.music\.126\.net$/, /^[a-z0-9.-]+\.mzstatic\.com$/, /^coverartarchive\.org$/, /^([a-z0-9-]+\.)*archive\.org$/, /^i\.discogs\.com$/,
];
const MAX_FILE = 12 * 1024 * 1024;

/** The https address to fetch, or null when the host is not one of ours. */
export function allowedImage(value: string | null): string | null {
  if (!value || value.length > 2000) return null;
  try {
    const u = new URL(value.startsWith('//') ? `https:${value}` : value);
    if (u.protocol === 'http:') u.protocol = 'https:';
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && HOSTS.some((h) => h.test(u.hostname.toLowerCase())) ? u.href : null;
  } catch { return null; }
}

/** Trust the bytes, not the header. */
export function imageType(b: Uint8Array): string | null {
  const s = (a: number, z: number) => String.fromCharCode(...b.subarray(a, z));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && s(1, 4) === 'PNG') return 'image/png';
  if (s(0, 4) === 'RIFF' && s(8, 12) === 'WEBP') return 'image/webp';
  if (s(0, 4) === 'GIF8') return 'image/gif';
  if (s(4, 8) === 'ftyp' && /^(avif|avis|mif1)$/.test(s(8, 12))) return 'image/avif';
  return null;
}

/** Pixel size read from the header alone, so large pictures can be found without decoding them. */
export function imageSize(b: Uint8Array): { width: number; height: number } | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), type = imageType(b);
  try {
    if (type === 'image/png') return { width: v.getUint32(16), height: v.getUint32(20) };
    if (type === 'image/gif') return { width: v.getUint16(6, true), height: v.getUint16(8, true) };
    if (type === 'image/webp') {
      const kind = String.fromCharCode(...b.subarray(12, 16));
      if (kind === 'VP8X') return { width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
      if (kind === 'VP8L') { const n = v.getUint32(21, true); return { width: 1 + (n & 0x3fff), height: 1 + ((n >> 14) & 0x3fff) }; }
      return { width: v.getUint16(26, true) & 0x3fff, height: v.getUint16(28, true) & 0x3fff };
    }
    if (type === 'image/jpeg') {
      for (let i = 2; i + 9 < b.length;) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m === 0xff) { i++; continue; }
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { width: v.getUint16(i + 7), height: v.getUint16(i + 5) };
        if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
        i += 2 + v.getUint16(i + 2);
      }
    }
  } catch { /* A cut-off header has no size. */ }
  return null;
}

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
export function createImageCache(o: { dir: string; fetch: Fetch; limit?: number; now?: () => number }) {
  const limit = o.limit ?? 300 * 1024 * 1024, now = o.now ?? Date.now;
  const inFlight = new Map<string, Promise<Buffer>>(), failed = new Map<string, number>();
  /** name → size and last use. Filled from the folder the first time it is needed. */
  let known: Map<string, { size: number; used: number }> | undefined, total = 0, loading: Promise<void> | undefined;
  const load = () => (loading ??= (async () => {
    const m = new Map<string, { size: number; used: number }>();
    await fs.promises.mkdir(o.dir, { recursive: true });
    for (const name of await fs.promises.readdir(o.dir)) {
      if (!/^[a-f0-9]{40}$/.test(name)) { if (name.endsWith('.tmp')) void fs.promises.rm(path.join(o.dir, name), { force: true }); continue; }
      const s = await fs.promises.stat(path.join(o.dir, name)).catch(() => null);
      if (s) { m.set(name, { size: s.size, used: s.mtimeMs }); total += s.size; }
    }
    known = m;
  })());
  async function trim(): Promise<void> {
    if (total <= limit) return;
    for (const [name, f] of [...known!].sort((a, b) => a[1].used - b[1].used)) {
      if (total <= limit * .9) break;
      known!.delete(name); total -= f.size;
      await fs.promises.rm(path.join(o.dir, name), { force: true }).catch(() => {});
    }
  }
  async function download(url: string, name: string): Promise<Buffer> {
    const res = await o.fetch(url, { credentials: 'omit', headers: { Accept: 'image/webp,image/*;q=0.8' }, signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (res.url && !allowedImage(res.url)) throw new Error('redirected elsewhere');
    if (Number(res.headers.get('content-length')) > MAX_FILE) throw new Error('too large');
    const data = Buffer.from(await res.arrayBuffer());
    if (data.length > MAX_FILE || !imageType(data)) throw new Error('not a picture');
    const file = path.join(o.dir, name), tmp = `${file}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    await fs.promises.writeFile(tmp, data).then(() => renameSoon(tmp, file)).then(() => {
      total += data.length - (known!.get(name)?.size ?? 0); known!.set(name, { size: data.length, used: now() });
      return trim();
    }).catch(() => { /* A full disk still shows the picture. */ });
    return data;
  }
  return {
    async get(value: string | null): Promise<{ data: Buffer; type: string }> {
      const url = allowedImage(value);
      if (!url) throw Object.assign(new Error('host not allowed'), { status: 403 });
      const name = crypto.createHash('sha1').update(url).digest('hex'), file = path.join(o.dir, name);
      await load();
      const hit = known!.get(name);
      if (hit) {
        const data = await fs.promises.readFile(file).catch(() => null), type = data && imageType(data);
        if (data && type) {
          const t = now();
          if (t - hit.used > 6 * 3600e3) void fs.promises.utimes(file, t / 1000, t / 1000).catch(() => {});
          hit.used = t; return { data, type };
        }
        known!.delete(name); total -= hit.size;
      }
      // A picture that just failed is not asked for again on every scroll.
      if ((failed.get(name) ?? 0) > now()) throw Object.assign(new Error('failed a moment ago'), { status: 502 });
      let job = inFlight.get(name);
      if (!job) { job = download(url, name).finally(() => inFlight.delete(name)); inFlight.set(name, job); }
      try { const data = await job; failed.delete(name); return { data, type: imageType(data)! }; }
      catch (e) { if (failed.size > 500) failed.clear(); failed.set(name, now() + 30_000); throw Object.assign(e as Error, { status: 502 }); }
    },
  };
}
export type ImageCache = ReturnType<typeof createImageCache>;
