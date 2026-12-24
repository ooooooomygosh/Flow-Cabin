// Songs that turn up somewhere else: a renamed folder, another drive letter, a copy on a new disk. Pure.
// They keep their id, so hearts, playlists and days still find them.
import path from 'node:path';
import type { FileMeta } from './tags.ts';

export const inside = (dir: string, file: string): boolean => file === dir || file.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
/** Its place inside the folder that was added, which stays the same when that folder goes somewhere else. */
export function placeIn(roots: string[], file: string): string {
  let root = ''; for (const r of roots) if (r.length > root.length && r !== file && inside(r, file)) root = r;
  return (root ? path.relative(root, file) : path.basename(file)).replaceAll('\\', '/').normalize('NFC');
}

/** What is needed to know a song again. */
export interface Trace extends Pick<FileMeta, 'id' | 'also' | 'size' | 'mtime' | 'title' | 'album'> { place: string }
export const trace = (f: FileMeta, roots: string[]): Trace => ({ id: f.id, ...(f.also && { also: f.also }), size: f.size, mtime: f.mtime, title: f.title, ...(f.album && { album: f.album }), place: placeIn(roots, f.path) });

/**
 * Finds the file that is the same song for each of the old ones: the same place and size, or the same size, time and tags.
 * No file is given away twice, and none when two would fit. `loose` songs vanished a moment ago, for them tags are not
 * compared: a song without any is called after its file.
 */
export function match(old: Trace[], files: FileMeta[], roots: string[], loose: Set<Trace> = new Set()): Map<Trace, FileMeta> {
  const places = new Map<string, FileMeta[]>(), bodies = new Map<string, FileMeta[]>(), out = new Map<Trace, FileMeta>(), taken = new Set<FileMeta>();
  const put = (m: Map<string, FileMeta[]>, k: string, f: FileMeta) => { const l = m.get(k); if (l) l.push(f); else m.set(k, [f]); };
  if (old.length) for (const f of files) { put(places, `${f.size} ${placeIn(roots, f.path)}`, f); put(bodies, `${f.size} ${f.mtime}`, f); }
  const pick = (t: Trace, l: FileMeta[] = []) => { const free = l.filter((f) => !taken.has(f)); if (free.length === 1) { taken.add(free[0]); out.set(t, free[0]); } };
  for (const t of old) pick(t, places.get(`${t.size} ${t.place}`));
  for (const t of old) if (!out.has(t)) pick(t, bodies.get(`${t.size} ${t.mtime}`)?.filter((f) => loose.has(t) || (f.title === t.title && f.album === t.album)));
  return out;
}
