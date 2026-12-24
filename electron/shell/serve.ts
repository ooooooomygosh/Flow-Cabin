// Turning files into responses: names, types, ranges. No Electron here, so it is tested directly.
import fs from 'node:fs';
import path from 'node:path';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
  '.hdr': 'application/octet-stream', '.exr': 'application/octet-stream', '.ktx2': 'image/ktx2', '.bin': 'application/octet-stream',
  '.mp3': 'audio/mpeg', '.flac': 'audio/flac', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav',
};
export const mimeOf = (file: string): string => MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream';

/** The file a URL path points at inside `root`, or null when it tries to leave it. */
export function safeJoin(root: string, urlPath: string): string | null {
  let p: string;
  try { p = decodeURIComponent(urlPath); } catch { return null; }
  if (/[\0\\]/.test(p) || /(^|\/)\.\.?(\/|$)/.test(p) || /^\/*[a-z]:/i.test(p)) return null;
  const base = path.resolve(root), file = path.resolve(base, `.${path.posix.normalize(`/${p}`)}`);
  return file === base || file.startsWith(base + path.sep) ? file : null;
}

/** null: send everything. 'bad': answer 416. Several ranges are answered with the whole file, which the standard allows. */
export function parseRange(header: string | null | undefined, size: number): { start: number; end: number } | 'bad' | null {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.replace(/\s+/g, ''));
  if (!m || (!m[1] && !m[2])) return null;
  let start: number, end: number;
  if (!m[1]) { const n = Number(m[2]); if (!n) return 'bad'; start = Math.max(0, size - n); end = size - 1; }
  else { start = Number(m[1]); end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1; if (m[2] && Number(m[2]) < start) return null; }
  return start >= size ? 'bad' : { start, end };
}

/** Something that can hand out bytes from any position. */
export interface Source { size: number; type: string; read(start: number, end: number): ReadableStream<Uint8Array> }

const CHUNK = 256 * 1024;
export function fileStream(file: string, start: number, end: number, map?: (chunk: Uint8Array, at: number) => Uint8Array): ReadableStream<Uint8Array> {
  let handle: fs.promises.FileHandle | undefined, pos = start, over = false;
  const shut = async () => { over = true; const h = handle; handle = undefined; await h?.close().catch(() => {}); };
  return new ReadableStream<Uint8Array>({
    async pull(c) {
      try {
        if (!handle) { const h = await fs.promises.open(file, 'r'); if (over) { await h.close(); return; } handle = h; }
        const want = Math.min(CHUNK, end - pos + 1);
        if (want > 0) {
          const buf = new Uint8Array(want), { bytesRead } = await handle.read(buf, 0, want, pos);
          if (over) return;
          if (!bytesRead) throw new Error('file ended early');
          const chunk = buf.subarray(0, bytesRead);
          c.enqueue(map ? map(chunk, pos) : chunk); pos += bytesRead;
        }
        if (pos > end) { await shut(); c.close(); }
      } catch (e) { if (!over) { await shut(); c.error(e); } }
    },
    cancel: shut,
  }, { highWaterMark: 1 });
}
export async function fileSource(file: string, type = mimeOf(file)): Promise<Source | null> {
  const s = await fs.promises.stat(file).catch(() => null);
  return s?.isFile() ? { size: s.size, type, read: (a, b) => fileStream(file, a, b) } : null;
}

export function sourceResponse(src: Source, req: { method: string; headers: Headers }, extra: Record<string, string> = {}): Response {
  const head = { 'Content-Type': src.type, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Content-Length, Content-Range', 'X-Content-Type-Options': 'nosniff', ...extra };
  const range = parseRange(req.headers.get('range'), src.size);
  if (range === 'bad') return new Response(null, { status: 416, headers: { ...head, 'Content-Range': `bytes */${src.size}` } });
  const start = range ? range.start : 0, end = range ? range.end : src.size - 1, length = end - start + 1;
  const headers: Record<string, string> = { ...head, 'Content-Length': String(length) };
  if (range) headers['Content-Range'] = `bytes ${start}-${end}/${src.size}`;
  return new Response(req.method === 'HEAD' || !length ? null : src.read(start, end), { status: range ? 206 : 200, headers });
}

export const plain = (status: number, text: string): Response => new Response(text, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*' } });
