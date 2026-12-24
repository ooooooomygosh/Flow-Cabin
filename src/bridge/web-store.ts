// Saved documents in the browser: localStorage for speed, IndexedDB for whatever does not fit.
import type { BackupInfo } from '../shared/types.ts';
import { dayKey } from '../lib/format.ts';
import { idb } from './idb.ts';
import { pick } from './web-library.ts';

const PRE = 'cabin:', BIG = 400_000;
interface Backup extends BackupInfo { docs: Record<string, unknown> }
/** After a restore the page still holds the old documents: nothing may be written until it has reloaded. */
let frozen = false;

const local = { keys: () => { try { return Object.keys(localStorage).filter((k) => k.startsWith(PRE)); } catch { return []; } }, drop: (k: string) => { try { localStorage.removeItem(PRE + k); } catch { /* blocked */ } } };
async function read(): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const k of await idb.keys('docs').catch(() => [])) out[k] = await idb.get('docs', k).catch(() => undefined);
  for (const k of local.keys()) try { out[k.slice(PRE.length)] = JSON.parse(localStorage.getItem(k)!); } catch { /* damaged: keep the other copy */ }
  return out;
}
async function write(key: string, value: unknown): Promise<void> {
  const text = JSON.stringify(value); if (text === undefined) return;
  if (text.length < BIG) try { localStorage.setItem(PRE + key, text); await idb.del('docs', key).catch(() => {}); return; } catch { /* full or blocked */ }
  await idb.put('docs', key, JSON.parse(text)); local.drop(key);
}
async function backup(reason: BackupInfo['reason'], docs: Record<string, unknown>): Promise<void> {
  if (!Object.keys(docs).length) return;
  const at = Date.now(), id = `${reason}-${at}`; await idb.put('backups', id, { id, at, bytes: JSON.stringify(docs).length, reason, docs } satisfies Backup);
  const old = (await idb.all<Backup>('backups')).filter((b) => b.reason === reason).sort((a, b) => b.at - a.at).slice(reason === 'daily' ? 7 : 3); for (const b of old) await idb.del('backups', b.id);
}
async function replaceAll(docs: Record<string, unknown>): Promise<void> {
  const old = await read(); await backup('before-restore', old); frozen = true;
  const put = async (all: Record<string, unknown>) => { for (const k of local.keys()) localStorage.removeItem(k); for (const k of await idb.keys('docs')) await idb.del('docs', k); for (const [k, v] of Object.entries(all)) await write(k, v); };
  try { await put(docs); } catch (e) { await put(old).catch(() => {}); frozen = false; throw e; } // no room: everything stays as it was
}
/** The same file the desktop writes (electron/store/backups.ts), gzipped or not, so a cabin can move between the two. */
async function unpack(f: Blob): Promise<{ docs: Record<string, unknown>; photos?: unknown[] }> {
  let v: { app?: string; kind?: string; format?: number; docs?: unknown; photos?: unknown } | null = null;
  try { const h = new Uint8Array(await f.slice(0, 2).arrayBuffer()), zip = h[0] === 0x1f && h[1] === 0x8b; v = JSON.parse(await (zip ? new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).text() : f.text())); } catch { throw new Error('这个文件读不出来，可能不完整，换一份试试'); }
  if (v?.app !== 'flow-cabin' || v.kind !== 'backup' || !v.docs || typeof v.docs !== 'object' || Array.isArray(v.docs)) throw new Error('这不是心流小屋的备份文件，换一份试试');
  if (v.format !== 1) throw new Error('这份备份来自更新的版本，刷新页面再试');
  const docs = Object.fromEntries(Object.entries(v.docs).filter(([, x]) => x && typeof x === 'object')); if (!Object.keys(docs).length) throw new Error('这份备份是空的，换一份试试'); return { docs, ...(Array.isArray(v.photos) && { photos: v.photos }) };
}
export const webStore = {
  async load() {
    const docs = await read();
    void idb.all<Backup>('backups').then((all) => { if (!all.some((b) => b.reason === 'daily' && dayKey(b.at) === dayKey())) return backup('daily', docs); }).catch(() => {});
    return docs;
  },
  async save(key: string, value: unknown) { if (!frozen) await write(key, value); },
  async backups(): Promise<BackupInfo[]> { return (await idb.all<Backup>('backups').catch(() => [])).map(({ id, at, bytes, reason }) => ({ id, at, bytes, reason })).sort((a, b) => b.at - a.at); },
  async restore(id: string) { const b = await idb.get<Backup>('backups', id); if (!b) throw new Error('这份备份已经不在了，换一份试试'); await replaceAll(b.docs); },
  async exportAll(photos: unknown[] = []) {
    const text = JSON.stringify({ app: 'flow-cabin', kind: 'backup', format: 1, version: '4.0.0', at: Date.now(), docs: await read(), ...(photos.length && { photos }) }), a = document.createElement('a'), u = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.href = u; a.download = `心流小屋 ${dayKey()}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30_000); return true;
  },
  async importAll() {
    const f = (await pick({ accept: '.json,application/json' }))?.[0]; if (!f) return false;
    const { docs, photos } = await unpack(f); await replaceAll(docs); return { photos };
  },
};
