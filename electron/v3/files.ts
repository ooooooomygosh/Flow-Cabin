// Reads the files version 3 left in the data folder. Never writes there.
import fs from 'node:fs';
import path from 'node:path';
import type { Rect } from '../shell/bounds.ts';
import type { V3Data } from './convert.ts';

const json = (file: string): unknown => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
const field = (v: unknown, k: string): unknown => (v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined);

export interface V3Files { items: unknown[]; folders: string[]; cover(id: string): Buffer | null; /** Where the old page kept its own storage. */ storage: string | null }
/** The shelf from before version 3, which nobody has opened since: rooms of an imitated online database, the person's own first. */
function older(file: string): unknown[] | undefined {
  const rooms = Object.entries(field(json(file), 'collections') ?? {}).filter(([k, l]) => /^albumCircleRooms\/[^/]+\/items$/.test(k) && Array.isArray(l)).sort(([a], [b]) => Number(b.includes('/local-room/')) - Number(a.includes('/local-room/'))), out = new Map<string, unknown>();
  for (const [, l] of rooms) for (const e of l as unknown[]) { const [id, d] = Array.isArray(e) ? e as [unknown, Record<string, unknown> | null] : []; if (typeof id !== 'string' || !d || typeof d !== 'object' || out.has(id)) continue; const at = Number(d.createdAt); out.set(id, { ...d, id, addedAt: d.addedAt ?? (at > 0 && at < 8e15 ? new Date(at).toISOString() : undefined) }); }
  return out.size ? [...out.values()] : undefined;
}
/** null when version 3 was never here. */
export function readV3Files(userData: string): V3Files | null {
  const own = json(path.join(userData, 'collection.json')), first = own ? undefined : older(path.join(userData, 'local', 'collection.json')), shelf = own ?? (first && { items: first }), music = json(path.join(userData, 'local-music.json'));
  const storage = path.join(userData, 'Partitions', 'album-circle-v1', 'Local Storage', 'leveldb'), has = fs.existsSync(storage);
  if (!shelf && !music && !has) return null;
  const items = field(shelf, 'items'), folders = field(music, 'folders');
  return {
    items: Array.isArray(items) ? items : [],
    folders: Array.isArray(folders) ? folders.filter((f): f is string => typeof f === 'string' && path.isAbsolute(f)) : [],
    cover(id) { if (!/^[a-f\d]{16}$/.test(id)) return null; try { return fs.readFileSync(path.join(userData, 'local-music', 'covers', `${id}.jpg`)); } catch { return null; } },
    storage: has ? storage : null,
  };
}

/** Where the window of version 3 stood when it was closed. */
export function readV3Window(userData: string): { main?: Rect; maximized?: boolean } {
  const v = json(path.join(userData, 'window.json')) as (Rect & { maximized?: unknown }) | null; if (!v || typeof v !== 'object') return {};
  const { x, y, width, height } = v; return { main: { x, y, width, height }, maximized: v.maximized === true };
}

/** A backup exported by version 3 (or 2, under its older name). null when the file is something else. */
export function readV3Backup(data: Buffer): V3Data | null {
  if (data[0] === 0x1f) return null;
  let v: unknown; try { v = JSON.parse(data.toString('utf8').replace(/^\ufeff/, '')); } catch { return null; }
  if (!['FlowCabinBackup', 'AlbumCircleCollection'].includes(String(field(v, 'kind')))) return null;
  const memory = field(v, 'memory'), log = field(memory, 'focusSessions');
  return { items: field(v, 'items'), plays: field(memory, 'playbackSessions'), focus: Array.isArray(log) ? log : field(log, 'sessions'), journal: field(memory, 'journalEntries'), letters: field(memory, 'letters'), desk: [field(v, 'focus')] };
}
