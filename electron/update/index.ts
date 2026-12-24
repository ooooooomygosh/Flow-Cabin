// Updates come from GitHub Releases. The cabin looks by itself, but downloads and installs only when asked.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type { UpdateState } from '../../src/shared/types.ts';
import { compareVersions, latestRelease, macZip, RELEASES, winSetup, type Fetch, type Release } from './release.ts';
import { checked, download } from './download.ts';
import { createMac } from './mac.ts';

export interface UpdaterOptions {
  version: string; dir: string; fetch: Fetch; packaged: boolean; platform?: NodeJS.Platform; arch?: string; bundle?: string; portable?: boolean;
  changed(s: UpdateState): void; openExternal(url: string): void; quit(): void; log?(m: string): void;
  mac?: ReturnType<typeof createMac>; launch?(file: string, args: string[]): void;
}
export function createUpdater(o: UpdaterOptions) {
  const platform = o.platform ?? process.platform, arch = o.arch ?? process.arch;
  const mac = platform === 'darwin' && o.packaged ? o.mac ?? createMac({ bundle: o.bundle ?? '', dir: o.dir, version: o.version }) : null;
  let state: UpdateState = { status: 'idle' }, release: Release | null = null, ready: string | null = null, checking: Promise<UpdateState> | null = null, working = false, timers: NodeJS.Timeout[] = [];
  const set = (s: UpdateState) => { state = s; o.changed(s); return s; };
  /** Why this copy cannot replace itself. Then the button opens the release page instead. */
  const manual = (): string => (platform === 'win32' ? (o.portable ? '便携版要自己下载新版替换' : '') : mac ? mac.blocked() : '这个系统上要自己下载新版');

  function plain(e: unknown): string {
    const text = String((e as Error)?.message ?? e), status = (e as { status?: number })?.status;
    if (status === 404) return '这个版本的文件还没传完，过一会儿再看';
    if (status === 403 || status === 429) return 'GitHub 暂时不让再问了，过一会儿再看';
    if (status || /ERR_|ENOTFOUND|ECONN|ETIMEDOUT|timeout|aborted|network|fetch failed/i.test(text)) return '连不上 GitHub，看看网络';
    if (/ENOSPC/.test(text)) return '磁盘满了，更新包放不下，腾出一点空间再试';
    return /[\u4e00-\u9fff]/.test(text) ? text : '更新出了问题，可以去项目主页自己下载';
  }
  const offer = (r: Release): UpdateState => { const why = manual(); return { status: 'available', version: r.version, ...(r.notes && { notes: r.notes }), ...(why && { message: why }) }; };

  function check(): Promise<UpdateState> {
    if (!o.packaged) return Promise.resolve(set({ status: 'idle', message: '开发版不检查更新' }));
    if (working || state.status === 'ready') return Promise.resolve(state);
    return (checking ??= (async () => {
      set({ status: 'checking' });
      try {
        const r = await latestRelease(o.fetch, platform === 'darwin' ? 'latest-mac.yml' : 'latest.yml', (v) => (platform === 'darwin' ? macZip(v, arch) : winSetup(v)));
        if (compareVersions(r.version, o.version) <= 0) return set({ status: 'current', version: o.version });
        release = r; return set(offer(r));
      } catch (e) { o.log?.(`update check: ${(e as Error).message}`); return set({ status: 'error', message: plain(e) }); }
    })().finally(() => { checking = null; }));
  }

  const show = (r: Release) => o.openExternal(`${RELEASES}/tag/${encodeURIComponent(r.tag)}`);
  /** An earlier update still holds on to the only good copy. Restarting has not helped, so the person gets the file by hand. */
  const stuck = (r: Release) => { set({ ...offer(r), message: '上次更新没有收尾，这次要自己下载' }); show(r); };

  /** The first click downloads, the second one restarts into the new version. */
  async function install(): Promise<void> {
    if (working || !release) { if (!release) await check(); return; }
    const r = release;
    if (manual()) { show(r); return; }
    working = true;
    try {
      if (state.status !== 'ready' || !ready) {
        if (mac?.waiting()) { await mac.confirm(); if (mac.waiting()) { stuck(r); return; } }
        fs.mkdirSync(o.dir, { recursive: true }); const file = path.join(o.dir, r.file.url);
        for (const n of fs.readdirSync(o.dir)) if (/\.(zip|exe)(\.part)?$|^staged-/.test(n) && !n.startsWith(r.file.url)) fs.rmSync(path.join(o.dir, n), { recursive: true, force: true });
        const base = { version: r.version, ...(r.notes && { notes: r.notes }) }; let shown = -1;
        set({ status: 'downloading', ...base, progress: 0 });
        await download({ fetch: o.fetch, url: r.url, file, sha512: r.file.sha512, size: r.file.size, onProgress: (n, all) => { const p = all ? Math.min(.99, Math.floor(n / all * 100) / 100) : 0; if (p !== shown) { shown = p; set({ status: 'downloading', ...base, progress: p }); } } });
        if (mac) { ready = await mac.stage(file, r.version); fs.rmSync(file, { force: true }); } else ready = file;
        set({ status: 'ready', ...base, progress: 1 }); return;
      }
      if (mac) { if (await mac.swap(ready, r.version)) o.quit(); else if (mac.waiting()) { ready = null; stuck(r); } else { ready = null; set({ status: 'current', version: o.version, message: '已经装着更新的版本，重新打开小屋就是' }); } return; }
      await checked(ready, r.file.sha512); // it may have lain there for days
      // The installer finds the old folder itself, replaces it without questions and opens the cabin again.
      (o.launch ?? ((f, a) => { spawn(f, a, { detached: true, stdio: 'ignore' }).unref(); }))(ready, ['--updated', '/S', '--force-run']); o.quit();
    } catch (e) { o.log?.(`update: ${(e as Error).stack ?? e}`); ready = null; set({ status: 'error', version: r.version, message: plain(e) }); }
    finally { working = false; }
  }

  return {
    state: () => state, check, install,
    /** Once the page has drawn its first frame. */
    async ready(): Promise<void> {
      if (mac) { const r = await mac.confirm().catch((e: Error) => { o.log?.(`update confirm: ${e.message}`); return { done: false, warning: undefined }; }); if (r.warning) { o.log?.(r.warning); if (state.status === 'idle') set({ status: 'idle', message: r.warning }); } }
      else if (platform === 'win32') try { for (const n of fs.readdirSync(o.dir)) if (n === winSetup(o.version)) fs.rmSync(path.join(o.dir, n), { force: true }); } catch { /* Nothing was downloaded. */ }
      if (o.packaged && !timers.length) timers = [setTimeout(() => void check(), 20_000), setInterval(() => void check(), 6 * 3600e3)];
    },
    stop() { for (const t of timers) clearTimeout(t); timers = []; },
  };
}
export type Updater = ReturnType<typeof createUpdater>;
