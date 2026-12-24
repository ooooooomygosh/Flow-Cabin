// Walks folders and reads what changed. Runs in its own process (worker.ts), or inline in tests.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { imageSize, imageType } from '../shell/images.ts';
import { renameSoon } from '../store/files.ts';
import { isAudio, readTags, type FileMeta } from './tags.ts';

export interface FolderArt { hash: string; src: string; mtime: number; size: number }
export interface ScanJob {
  job: number; roots: string[]; artDir: string;
  /** path → [mtime, size] of everything the index already knows. */
  known: Record<string, [number, number]>;
  /** Folder pictures already stored, by folder. */
  art: Record<string, FolderArt>;
}
export type ScanEvent =
  | { type: 'found'; job: number; total: number }
  | { type: 'files'; job: number; files: FileMeta[]; done: number }
  | { type: 'large'; job: number; hash: string }
  | { type: 'end'; job: number; present: string[]; art: Record<string, FolderArt>; /** Folders that could not be opened: a drive that is not plugged in keeps its records. */ missing: string[] };

/** Only exact names. Many records look hidden: 「.38 Special」, 「...And Justice for All」, 「$uicideboy$」. */
const SKIP = new Set(['.git', '.svn', '.hg', '.ds_store', '.trash', '.trashes', '.spotlight-v100', '.fseventsd', '.documentrevisions-v100', '.temporaryitems', '.appledouble', '.cache', '.dropbox.cache', '.stversions', '$recycle.bin', 'system volume information', '@eadir', '#recycle', '#snapshot', 'node_modules']);
/** `._x` holds what a Mac wanted to remember about x on a disk of another kind. */
export const skipped = (name: string): boolean => name.startsWith('._') || SKIP.has(name.toLowerCase()) || /^\.trash-\d+$|\.(photos|music|tv)library$/i.test(name);
/** An app is a folder as well, and full of its own sounds. A record may be called 「My First.app」. */
const isApp = async (dir: string): Promise<boolean> => /\.(app|bundle|framework|plugin)$/i.test(dir) && fs.promises.access(path.join(dir, 'Contents', 'Info.plist')).then(() => true, () => false);
const FOLDER_ART = /^(cover|folder|front|album|封面)([ ._-]?(art|front|large|big))?\.(jpe?g|png|webp)$/i;
const RANK = ['cover', '封面', 'folder', 'front', 'album'];
/** Pictures wider than this are made smaller, once, by the main process. */
export const ART_SIZE = 1200;

export interface Walked { files: string[]; art: Map<string, string>; missing: string[] }
export async function walk(roots: string[], stopped: () => boolean = () => false): Promise<Walked> {
  const files: string[] = [], art = new Map<string, string>(), missing: string[] = [], seen = new Set<string>();
  const visit = async (dir: string, depth: number): Promise<boolean> => {
    if (stopped() || depth > 24 || seen.has(dir)) return true;
    seen.add(dir);
    let list: fs.Dirent[]; try { list = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return false; }
    const below: string[] = []; let picture: string | undefined, rank = 99, any = false;
    for (const e of list) {
      const name = e.name.normalize('NFC'); if (skipped(name)) continue;
      if (e.isDirectory()) { const d = path.join(dir, e.name); if (!await isApp(d)) below.push(d); continue; }
      if (isAudio(name)) { if (e.isFile() || (e.isSymbolicLink() && (await fs.promises.stat(path.join(dir, e.name)).catch(() => null))?.isFile())) { files.push(path.join(dir, e.name)); any = true; } }
      else if (FOLDER_ART.test(name)) { const r = RANK.findIndex((x) => name.toLowerCase().startsWith(x)); if (r < rank) { rank = r; picture = path.join(dir, e.name); } }
    }
    if (picture && (any || below.length)) art.set(dir, picture);
    for (const d of below) if (!await visit(d, depth + 1)) missing.push(d);
    return true;
  };
  for (const r of roots) {
    if (isAudio(r)) { // a song dropped on the window
      if ((await fs.promises.stat(r).catch(() => null))?.isFile()) { files.push(r); continue; }
      // Its folder is still there, so the song itself was deleted. Otherwise the drive is away and the record stays.
      if (await fs.promises.access(path.dirname(r)).then(() => true, () => false)) continue;
    }
    if (!await visit(r, 0)) missing.push(r);
  }
  return { files: [...new Set(files)], art, missing };
}

export async function runScan(job: ScanJob, emit: (e: ScanEvent) => void, stopped: () => boolean = () => false): Promise<void> {
  const { files, art, missing } = await walk(job.roots, stopped); if (stopped()) return;
  emit({ type: 'found', job: job.job, total: files.length });
  await fs.promises.mkdir(job.artDir, { recursive: true }).catch(() => {}); // on a full disk the songs still come, their covers later
  const stored = new Map<string, Promise<boolean>>();
  const keep = (hash: string, data: Uint8Array): Promise<boolean> => {
    let p = stored.get(hash);
    if (!p) { p = storeArt(job.artDir, hash, data).then((large) => { if (large) emit({ type: 'large', job: job.job, hash }); return true; }, () => false); stored.set(hash, p); }
    return p;
  };

  const folders: Record<string, FolderArt> = {};
  for (const [dir, src] of art) {
    if (stopped()) return;
    const s = await fs.promises.stat(src).catch(() => null), old = job.art[dir];
    if (!s || !s.size || s.size > 40 * 1024 * 1024) continue;
    if (old && old.src === src && old.mtime === Math.round(s.mtimeMs) && old.size === s.size) { folders[dir] = old; continue; }
    const data = await fs.promises.readFile(src).catch(() => null); if (!data || !imageType(data)) continue;
    const hash = crypto.createHash('sha1').update(data).digest('hex');
    if (await keep(hash, data)) folders[dir] = { hash, src, mtime: Math.round(s.mtimeMs), size: s.size };
  }

  const present: string[] = []; let next = 0, done = 0, batch: FileMeta[] = [], sent = Date.now();
  const flush = (force = false) => { if ((force || batch.length >= 200 || Date.now() - sent > 400) && (batch.length || force)) { emit({ type: 'files', job: job.job, files: batch, done }); batch = []; sent = Date.now(); } };
  const lane = async () => {
    while (next < files.length && !stopped()) {
      const file = files[next++], s = await fs.promises.stat(file).catch(() => null);
      if (s?.isFile() && s.size) {
        present.push(file); const k = job.known[file];
        if (!k || k[0] !== Math.round(s.mtimeMs) || k[1] !== s.size) {
          const { meta, picture } = await readTags(file, s);
          // A picture that could not be stored is no fault of the song: without its time the file is read again by the next scan.
          if (picture && !imageType(picture.data)) delete meta.cover; else if (picture && !await keep(picture.hash, picture.data)) { delete meta.cover; meta.mtime = 0; }
          batch.push(meta);
        }
      }
      done++; flush();
    }
  };
  await Promise.all(Array.from({ length: 4 }, lane)); if (stopped()) return;
  flush(true);
  emit({ type: 'end', job: job.job, present, art: folders, missing });
}

/**
 * Writes a picture under its content hash and says whether it still has to be made smaller.
 * Large ones wait as `<hash>.raw`, so an interrupted run picks them up again.
 */
async function storeArt(dir: string, hash: string, data: Uint8Array): Promise<boolean> {
  const file = path.join(dir, hash), there = (f: string) => fs.promises.access(f).then(() => true, () => false);
  if (await there(file)) return false;
  const s = imageSize(data), large = (s !== null && Math.max(s.width, s.height) > ART_SIZE) || data.length > 1.5e6;
  if (large && await there(`${file}.raw`)) return true;
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.promises.writeFile(tmp, data); await renameSoon(tmp, large ? `${file}.raw` : file);
  return large;
}
