// A download that may take as long as it needs. It only gives up when nothing arrives, and goes on where it stopped.
import fs from 'node:fs';
import crypto from 'node:crypto';
import type { Fetch } from './release.ts';
import { httpError, wrong } from './release.ts';
import { renameSoon } from '../store/files.ts';

/** What has come so far is kept, and the next try goes on from there. */
const broken = (): Error => new Error('下载断了，再检查一次更新就能接着下');

export interface DownloadOptions {
  fetch: Fetch; url: string; file: string; sha512: string; size: number;
  onProgress?(received: number, total: number): void;
  /** Milliseconds without a single byte before the connection counts as dead. */
  stall?: number; tries?: number; pause?: (attempt: number) => Promise<void>; signal?: AbortSignal;
}
/** Throws unless the file is what was announced, byte for byte, and takes it away then. */
export async function checked(file: string, sha512: string): Promise<void> {
  const hash = crypto.createHash('sha512'); let same = false; try { for await (const c of fs.createReadStream(file)) hash.update(c as Buffer); same = hash.digest('base64') === sha512; } catch { /* cannot be read */ }
  if (!same) { fs.rmSync(file, { force: true }); throw new Error('更新包下坏了，已经删掉，再检查一次更新重新下'); }
}
/** Writes `<file>.part`, checks it, and only then gives it its name. */
export async function download(o: DownloadOptions): Promise<void> {
  const part = `${o.file}.part`, tries = o.tries ?? 6, pause = o.pause ?? ((n) => new Promise((r) => setTimeout(r, Math.min(30_000, 1000 * 2 ** n))));
  for (let failed = 0; ;) {
    const before = sizeOf(part);
    try { await stream(o, part); break; } catch (e) {
      if (o.signal?.aborted) throw e;
      // Any progress earns a fresh set of tries, so a slow, breaking line still gets there.
      failed = sizeOf(part) > before ? 1 : failed + 1;
      if (failed >= tries || (e as { fatal?: boolean }).fatal) throw e;
      await pause(failed);
    }
  }
  await checked(part, o.sha512);
  await renameSoon(part, o.file);
}
const sizeOf = (f: string) => { try { return fs.statSync(f).size; } catch { return 0; } };

async function stream(o: DownloadOptions, part: string): Promise<void> {
  let have = sizeOf(part); if (o.size && have === o.size) return; if (o.size && have > o.size) { fs.rmSync(part, { force: true }); have = 0; }
  const ctl = new AbortController(), stall = o.stall ?? 30_000; let timer: NodeJS.Timeout | undefined;
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(broken()), stall); };
  const stop = () => ctl.abort(o.signal?.reason); o.signal?.addEventListener('abort', stop, { once: true });
  const dead = new Promise<never>((_, no) => ctl.signal.addEventListener('abort', () => no(ctl.signal.reason as Error), { once: true })); dead.catch(() => {});
  let out: fs.promises.FileHandle | undefined, reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    alive();
    const res = await Promise.race([o.fetch(o.url, { headers: { 'User-Agent': 'FlowCabin-Updater', ...(have && { Range: `bytes=${have}-` }) }, signal: ctl.signal }), dead]);
    if (res.status === 416) { fs.rmSync(part, { force: true }); throw httpError(416); }
    if (!res.ok || !res.body) throw Object.assign(httpError(res.status), { fatal: res.status === 404 || res.status === 403 });
    const resumed = res.status === 206 && Number(/^bytes (\d+)-/.exec(res.headers.get('content-range') ?? '')?.[1]) === have;
    if (have && !resumed) { if (res.status === 206) throw httpError(206); have = 0; } // the server sent it all again
    out = await fs.promises.open(part, resumed ? 'a' : 'w'); reader = res.body.getReader(); const total = o.size || have + Number(res.headers.get('content-length') ?? 0);
    for (;;) {
      const { done, value } = await Promise.race([reader.read(), dead]); if (done) break;
      alive(); await out.writeFile(value); have += value.length; o.onProgress?.(have, total);
      if (o.size && have > o.size) throw Object.assign(wrong(), { fatal: true });
    }
    await out.sync(); if (o.size && have < o.size) throw broken();
  } finally { clearTimeout(timer); o.signal?.removeEventListener('abort', stop); reader?.cancel().catch(() => {}); await out?.close().catch(() => {}); }
}
