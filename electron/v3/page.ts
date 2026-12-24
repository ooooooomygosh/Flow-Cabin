// Hearts, sessions, the listening log, the song that was on and everything written in version 3 live in its page's localStorage. A copy of that storage is opened
// in a hidden, offline page under the old address; the original folder is only ever read.
import { BrowserWindow, session } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { V3Data } from './convert.ts';

const HOST = 'https://album-circle.vercel.app', PARTITION = 'cabin-v3-reader';
const KEYS = { likes: 'flow-cabin-liked-songs-v1', focus: 'flow-cabin-focus-sessions-v1', plays: 'flow-cabin-playback-sessions-v1', journal: 'flow-cabin-journal-v1', letters: 'flow-cabin-letters-v1', deck: 'flow-cabin-deck-resume-v1', queue: 'album-circle-player-queue-v1' };
/** One for every account that was signed in, usually just one. */
const DESK = 'album-circle-focus-v1:';

export async function readV3Page(userData: string, storage: string): Promise<Omit<V3Data, 'items'>> {
  const home = path.join(userData, 'Partitions', PARTITION), copy = path.join(home, 'Local Storage', 'leveldb');
  fs.rmSync(home, { recursive: true, force: true }); fs.mkdirSync(copy, { recursive: true });
  for (const name of fs.readdirSync(storage)) if (name !== 'LOCK') fs.copyFileSync(path.join(storage, name), path.join(copy, name));
  const ses = session.fromPartition(`persist:${PARTITION}`); let win: BrowserWindow | undefined, timer: NodeJS.Timeout | undefined;
  try {
    ses.protocol.handle('https', () => new Response('<!doctype html><title>.</title>', { headers: { 'Content-Type': 'text/html', 'Content-Security-Policy': "default-src 'none'" } }));
    win = new BrowserWindow({ show: false, width: 200, height: 200, skipTaskbar: true, webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false } });
    const w = win, read = (async () => { await w.loadURL(`${HOST}/`); return await w.webContents.executeJavaScript(`Object.fromEntries(Object.entries(localStorage).filter(([k]) => ${JSON.stringify(Object.values(KEYS))}.includes(k) || k.startsWith('${DESK}')))`) as Record<string, string>; })();
    const raw = await Promise.race([read, new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('reading the old page took too long')), 10_000); })]);
    const value = (key: string): unknown => { try { return JSON.parse(raw[key] ?? 'null') as unknown; } catch { return null; } }, log = value(KEYS.focus);
    return { ...Object.fromEntries(Object.entries(KEYS).map(([k, key]) => [k, value(key)])), focus: Array.isArray(log) ? log : (log as { sessions?: unknown } | null)?.sessions, desk: Object.keys(raw).filter((k) => k.startsWith(DESK)).map(value) };
  } finally {
    clearTimeout(timer); win?.destroy();
    try { ses.protocol.unhandle('https'); } catch { /* never registered */ }
    await ses.clearStorageData().catch(() => {});
  }
}
/** The folder can only go once Chromium has let go of it, which is at the next start. */
export function forgetReader(userData: string): void { try { fs.rmSync(path.join(userData, 'Partitions', PARTITION), { recursive: true, force: true }); } catch { /* next time */ } }
