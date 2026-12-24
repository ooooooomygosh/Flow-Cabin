// Whole copies of the saved documents: once a day, before an upgrade, before a restore. One gzipped file each.
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { BackupInfo } from '../../src/shared/types.ts';
import { goodKey, type Docs, type DocStore } from './docs.ts';
import { sweep, writeWhole } from './files.ts';

const NAME = /^(\d{13})-(daily|upgrade|before-restore|v3)\.json\.gz$/;
const KEEP: Record<BackupInfo['reason'], number> = { daily: 14, upgrade: 5, 'before-restore': 5, v3: 1 };
const MAX = 256 * 1024 * 1024;

/** `photos`: only in a file somebody asked for. The page packs them and puts them back (src/settings/photos.ts), the shell carries them. */
export interface Bundle { app: 'flow-cabin'; kind: 'backup'; format: 1; version: string; at: number; docs: Docs; photos?: unknown[] }
export const bundle = (docs: Docs, version: string, at = Date.now()): Bundle => ({ app: 'flow-cabin', kind: 'backup', format: 1, version, at, docs });

/** Reads a file somebody picked. Throws with a sentence for the user. */
export function readBundle(data: Buffer): Bundle {
  let v: unknown;
  try { const raw = data[0] === 0x1f && data[1] === 0x8b ? gunzipSync(data, { maxOutputLength: MAX }) : data; v = JSON.parse(raw.toString('utf8').replace(/^\ufeff/, '')); } catch { throw new Error('这个文件读不出来，可能没有下载完整。'); }
  const b = v as Partial<Bundle> | null;
  if (!b || b.app !== 'flow-cabin' || b.kind !== 'backup' || !b.docs || typeof b.docs !== 'object' || Array.isArray(b.docs)) throw new Error('这不是心流小屋的备份文件。');
  if (b.format !== 1) throw new Error('这份备份来自更新的版本，先更新小屋再导入。');
  const docs: Docs = {};
  for (const [k, x] of Object.entries(b.docs)) { if (!goodKey(k)) throw new Error('备份文件里有认不出的内容，没有导入。'); if (x && typeof x === 'object') docs[k] = x; }
  if (!Object.keys(docs).length) throw new Error('这份备份是空的。');
  const { photos, ...rest } = b as Bundle; return { ...rest, docs, ...(Array.isArray(photos) && { photos }) };
}

export function createBackups(o: { dir: string; docs: DocStore; version: string; now?: () => number }) {
  const now = o.now ?? Date.now, day = (t: number) => new Date(t).toDateString();
  sweep(o.dir);
  function list(): BackupInfo[] {
    let names: string[] = []; try { names = fs.readdirSync(o.dir); } catch { return []; }
    return names.flatMap((n) => { const m = NAME.exec(n); if (!m) return []; try { return [{ id: n, at: Number(m[1]), bytes: fs.statSync(path.join(o.dir, n)).size, reason: m[2] as BackupInfo['reason'] }]; } catch { return []; } }).sort((a, b) => b.at - a.at);
  }
  function make(reason: BackupInfo['reason'], docs: Docs = o.docs.all()): BackupInfo | null {
    if (!Object.keys(docs).length) return null;
    let at = now(); while (list().some((b) => b.at === at)) at++;
    const id = `${at}-${reason}.json.gz`, data = gzipSync(JSON.stringify(bundle(docs, o.version, at)));
    writeWhole(path.join(o.dir, id), data);
    for (const old of list().filter((b) => b.reason === reason).slice(KEEP[reason])) fs.rmSync(path.join(o.dir, old.id), { force: true });
    return { id, at, bytes: data.length, reason };
  }
  function read(id: string): Bundle { if (!NAME.test(id)) throw new Error('找不到这份备份。'); let data: Buffer; try { data = fs.readFileSync(path.join(o.dir, id)); } catch { throw new Error('找不到这份备份。'); } return readBundle(data); }
  return {
    list, make, read,
    /** The newest copy of a single document. */
    latest(key: string): unknown { for (const b of list()) try { const v = read(b.id).docs[key]; if (v !== undefined) return v; } catch { /* damaged as well */ } return undefined; },
    daily(): BackupInfo | null { const t = now(); return list().some((b) => b.reason === 'daily' && day(b.at) === day(t)) ? null : make('daily'); },
    async restore(b: Bundle): Promise<void> { make('before-restore'); await o.docs.replace(b.docs); },
  };
}
export type Backups = ReturnType<typeof createBackups>;
