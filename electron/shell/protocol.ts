// cabin://… : the page itself, local songs, covers and online streams. The only addresses the page can reach on this machine.
import fs from 'node:fs';
import path from 'node:path';
import type { Library } from '../library/index.ts';
import { fileSource, mimeOf, plain, safeJoin, sourceResponse } from './serve.ts';
import { imageType, type ImageCache } from './images.ts';

export const SCHEME = 'cabin';
export const ORIGIN = `${SCHEME}://app`;
/** The page never talks to the internet itself: songs, words and covers all come through the main process. */
export const CSP = [
  `default-src 'self'`, `script-src 'self' 'wasm-unsafe-eval'`, `worker-src 'self' blob:`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' ${SCHEME}: data: blob:`, `media-src 'self' ${SCHEME}: blob:`,
  `font-src 'self'`, `connect-src 'self' ${SCHEME}: data: blob:`, `object-src 'none'`, `frame-src 'none'`, `frame-ancestors 'none'`, `base-uri 'none'`, `form-action 'none'`,
].join('; ');
/** Kept outside the archive so that long files can be read from any position. */
const LOOSE = /^\/(music|sounds)\//;
const YEAR = 'public, max-age=31536000, immutable';

export function createHandler(o: { dist: string; library(): Library; images: ImageCache; stream(req: Request): Promise<Response>; log(m: string): void }) {
  const loose = o.dist.replace(/app\.asar(?=[\\/]|$)/, 'app.asar.unpacked');
  async function app(url: URL, req: Request): Promise<Response> {
    const name = url.pathname === '/' ? '/index.html' : url.pathname, file = safeJoin(LOOSE.test(name) ? loose : o.dist, name); if (!file) return plain(404, 'not found');
    if (LOOSE.test(name)) { const src = await fileSource(file); return src ? sourceResponse(src, req) : plain(404, 'not found'); }
    const data = await fs.promises.readFile(file).catch(() => null); if (!data) return plain(404, 'not found');
    const html = name.endsWith('.html');
    return sourceResponse({ size: data.length, type: mimeOf(file), read: (a, b) => new Response(new Uint8Array(data.buffer, data.byteOffset + a, b - a + 1) as Uint8Array<ArrayBuffer>).body! }, req, {
      'Cache-Control': name.startsWith('/assets/') ? YEAR : 'no-cache', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', ...(html && { 'Content-Security-Policy': CSP, 'Cross-Origin-Opener-Policy': 'same-origin' }),
    });
  }
  const picture = (data: Buffer, type: string) => new Response(new Uint8Array(data), { headers: { 'Content-Type': type, 'Content-Length': String(data.length), 'Cache-Control': YEAR, 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' } });

  return async (req: Request): Promise<Response> => {
    try {
      const url = new URL(req.url); if (req.method !== 'GET' && req.method !== 'HEAD') return plain(405, 'read only');
      switch (url.hostname) {
        case 'app': return await app(url, req);
        case 'media': { const src = await o.library().media(url.pathname.slice(1)); return src ? sourceResponse(src, req, { 'Cache-Control': 'no-store' }) : plain(404, 'gone'); }
        case 'art': { const data = await o.library().art(url.pathname.slice(1), Number(url.searchParams.get('w'))), type = data && imageType(data); return data && type ? picture(data, type) : plain(404, 'gone'); }
        case 'img': { const { data, type } = await o.images.get(url.searchParams.get('u')); return picture(data, type); }
        case 'stream': { const res = await o.stream(req); if (res.headers.has('access-control-allow-origin')) return res; const headers = new Headers(res.headers); headers.set('Access-Control-Allow-Origin', '*'); return new Response(res.body, { status: res.status, headers }); }
        default: return plain(404, 'not found');
      }
    } catch (e) {
      const status = (e as { status?: number }).status; if (!status) o.log(`${req.url.slice(0, 200)}: ${(e as Error).message}`);
      return plain(status ?? 500, 'failed');
    }
  };
}
export const distDir = (appPath: string): string => path.join(appPath, 'dist');
