// The local library: what the user added, what is on disk now, and the snapshot the page shows.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { LibrarySnapshot, RawLyrics, Track } from '../../src/shared/types.ts';
import { fileSource, mimeOf, type Source } from '../shell/serve.ts';
import { group } from './group.ts';
import { findLyrics } from './lyrics.ts';
import { inside, match, trace, type Trace } from './moved.ts';
import { aiffSource, createAlac } from './playable.ts';
import { hash16, isAudio, type FileMeta } from './tags.ts';
import { rename, writeBeside } from '../store/files.ts';
import { runScan, skipped, type FolderArt, type ScanEvent, type ScanJob } from './scan.ts';

export type Failed = { type: 'failed'; job: number; message: string };
/** Runs one scan somewhere and reports back. The shell uses its own process, tests run it inline. */
export type Runner = (job: ScanJob, on: (e: ScanEvent | Failed) => void) => { stop(): void };
export const inlineRunner: Runner = (job, on) => { let off = false; runScan(job, (e) => { if (!off) on(e); }, () => off).catch((e: Error) => { if (!off) on({ type: 'failed', job: job.job, message: e.message }); }); return { stop() { off = true; } }; };

export interface Progress { scanning: boolean; progress?: { done: number; total: number } }
export interface LibraryOptions {
  dir: string; runner: Runner;
  /** `text` is a whole snapshot as JSON; without it only the scan moved on. */
  changed(p: Progress, text?: string): void;
  /** Makes a picture at most `side` px wide, 1200 when nothing is said; null when it cannot be decoded. */
  shrink?(data: Buffer, side?: number): Buffer | null;
  watch?: boolean; log?(message: string): void;
  /** The folders, kept with the person's own documents: everything else here can be read from the disk again. */
  roots?: string[]; keepRoots?(roots: string[]): void;
  /** Ids that hearts and playlists use, for choosing between two copies of a song. */
  used?(): Set<string>;
}
/**
 * `left` are songs that went away. When they turn up in another folder they are the same songs. `fresh` and `arrived`: see below,
 * for a scan that was cut short by quitting.
 */
interface Saved { version: 1; roots: string[]; files: FileMeta[]; art: Record<string, FolderArt>; left?: Trace[]; fresh?: string[]; arrived?: string[] }
/** A folder can be away for a while: a drive that is not plugged in. */
type Shelf = LibrarySnapshot & { missing?: string[] };

const LEFT = 20_000;
/** The sides of the small copies a page may ask for: a row of songs, a sleeve on the shelf (src/lib/thumb.ts). */
const SMALL = [96, 384];
const real = async (p: string) => fs.promises.realpath(p).catch(() => p);

export async function createLibrary(o: LibraryOptions) {
  const indexFile = path.join(o.dir, 'index.json'), artDir = path.join(o.dir, 'art'), alac = createAlac(path.join(o.dir, 'decoded'));
  let roots: string[] = [], art: Record<string, FolderArt> = {}, left: Trace[] = [], away: string[] = []; const files = new Map<string, FileMeta>(), ids = new Map<string, FileMeta>();
  const link = (f: FileMeta) => { ids.set(f.id, f); for (const i of f.also ?? []) if (!ids.has(i)) ids.set(i, f); }, unlink = (f: FileMeta) => { for (const i of [f.id, ...(f.also ?? [])]) if (ids.get(i) === f) ids.delete(i); };
  /** Whatever is in there has to be read again anyway when a piece of it is not what it should be. */
  const texts = (l: unknown) => Array.isArray(l) && l.every((x) => typeof x === 'string'), known = (l: unknown, ...keys: string[]) => Array.isArray(l) && l.every((x) => x && keys.every((k) => typeof x[k] === 'string'));
  const whole = (s: Saved) => texts(s.roots) && known(s.files, 'id', 'path', 'title') && s.files.every((f) => Array.isArray(f.artists)) && known(s.left ?? [], 'id') && texts(s.fresh ?? []) && texts(s.arrived ?? []);
  const load = async (file: string): Promise<Saved> => { const s = JSON.parse(await fs.promises.readFile(file, 'utf8')) as Saved; if (s?.version !== 1 || !whole(s)) throw new Error('unknown content'); return s; };
  const saved = await load(indexFile).catch(async (e: NodeJS.ErrnoException) => { const s = await load(`${indexFile}.bak`).catch(() => null); if (s || e.code !== 'ENOENT') o.log?.(`library index was unreadable (${e.message}), ${s ? 'the earlier copy is used' : 'the next scan builds it again'}`); return s; });
  /** Songs new since the last scan that came to its end, and the folders added since then. */
  const fresh = new Set(saved?.fresh), arrived = new Set(saved?.arrived);
  if (saved) { roots = saved.roots; art = saved.art ?? {}; left = saved.left ?? []; for (const f of saved.files) { files.set(f.path, f); link(f); } }
  if (o.roots) roots = [...o.roots]; else if (roots.length) o.keepRoots?.(roots);

  let state: Progress = { scanning: false }, text: string | undefined, job = 0, running: { stop(): void } | null = null, again = false, crashes = 0;
  let saveTimer: NodeJS.Timeout | undefined, showTimer: NodeJS.Timeout | undefined, saving = Promise.resolve(), cost = 0, closed = false;

  /** A song dropped on its own counts under the folder it lies in. */
  const folderOf = (r: string) => (isAudio(r) ? path.dirname(r) : r), folders = () => [...new Set(roots.map(folderOf))];
  function snapshot(): string {
    if (text === undefined) {
      const t = performance.now(), g = group([...files.values()], roots, (d) => art[d]?.hash);
      const s: Shelf = { folders: folders(), ...(away.length && { missing: [...new Set(away.map(folderOf))] }), ...g, ...state };
      text = JSON.stringify(s); cost = performance.now() - t;
    }
    return text;
  }
  function show(full: boolean): void {
    if (!full) { o.changed(state); return; }
    text = undefined;
    // While a scan runs the page gets a new shelf now and then, less often the larger it is.
    if (!state.scanning) { clearTimeout(showTimer); showTimer = undefined; o.changed(state, snapshot()); return; }
    showTimer ??= setTimeout(() => { showTimer = undefined; if (!closed) o.changed(state, snapshot()); }, Math.max(1500, cost * 20));
  }
  const body = () => JSON.stringify({ version: 1, roots, files: [...files.values()], art, ...(left.length && { left }), ...(fresh.size && { fresh: [...fresh] }), ...(arrived.size && { arrived: [...arrived] }) } satisfies Saved);
  async function write(text: string): Promise<void> {
    const tmp = `${indexFile}.tmp`; await fs.promises.mkdir(o.dir, { recursive: true });
    try {
      const h = await fs.promises.open(tmp, 'w'); try { await h.writeFile(text); await h.sync(); } finally { await h.close(); }
      await fs.promises.rename(indexFile, `${indexFile}.bak`).catch(() => { /* the first one */ }); await fs.promises.rename(tmp, indexFile);
    } catch (e) { await fs.promises.rm(tmp, { force: true }).catch(() => {}); throw e; }
  }
  const save = () => { clearTimeout(saveTimer); saveTimer = undefined; const text = body(); return (saving = saving.then(() => write(text)).catch((e: Error) => o.log?.(`library index: ${e.message}`))); };
  const saveSoon = () => { saveTimer ??= setTimeout(() => void save(), 4000); };

  function put(f: FileMeta): void {
    const old = files.get(f.path); if (old) { unlink(old); f.id = old.id; if (old.also) f.also = old.also; }
    if (ids.has(f.id)) f.id = hash16(`${f.id}:${f.path}`); // the id moved away with an older file
    files.set(f.path, f); link(f);
  }
  const drop = (f: FileMeta) => { files.delete(f.path); unlink(f); };
  /** The file takes over an old song's id. It still answers to its own, which may be in a playlist by now. */
  function take(f: FileMeta, t: Trace, keepOwn = false): void {
    const now = ids.get(t.id); if (now) return; unlink(f);
    const all = [f.id, ...(f.also ?? []), t.id, ...(t.also ?? [])], id = keepOwn ? f.id : t.id; f.id = id; f.also = [...new Set(all)].filter((i) => i !== id); link(f);
  }
  const leave = (l: Trace[]) => { left = [...l, ...left].filter((t) => !ids.has(t.id)).slice(0, LEFT); };
  function setRoots(next: string[]): void { roots = next; away = away.filter((r) => roots.includes(r)); o.keepRoots?.(roots); }

  function scan(): void {
    if (closed) return;
    if (running) { again = true; return; }
    if (!roots.length) { if (state.scanning) { state = { scanning: false }; show(true); } return; }
    const id = ++job, known: ScanJob['known'] = {}; let total = 0, dirty = false;
    for (const f of files.values()) known[f.path] = [f.mtime, f.size];
    state = { scanning: true, progress: { done: 0, total: 0 } }; text = undefined; show(false);
    const finish = () => { running = null; state = { scanning: false }; text = undefined; void save(); if (again) { again = false; scan(); if (dirty) show(true); } else show(true); };
    running = o.runner({ job: id, roots, artDir, known, art }, (e) => {
      if (e.job !== id || closed) return;
      if (e.type === 'found') { total = e.total; state = { scanning: true, progress: { done: 0, total } }; show(false); }
      else if (e.type === 'large') shrinkLater(e.hash);
      else if (e.type === 'files') {
        for (const f of e.files) { if (!files.has(f.path)) fresh.add(f.path); put(f); }
        state = { scanning: true, progress: { done: e.done, total } };
        if (e.files.length) { dirty = true; saveSoon(); show(true); }
        show(false);
      } else if (e.type === 'end') {
        crashes = 0; settle(new Set(e.present), e.missing);
        art = { ...Object.fromEntries(Object.entries(art).filter(([d]) => e.missing.some((m) => inside(m, d)))), ...e.art };
        finish(); watchAll();
      } else { o.log?.(`scan failed: ${e.message}`); if (++crashes < 3) { running = null; scan(); } else finish(); }
    });
  }

  /** After a scan: what is gone, what is only away, and which of the new files are old songs in another place. */
  function settle(here: Set<string>, missing: string[]): void {
    const lost = missing.filter((m) => roots.includes(m)), gone: FileMeta[] = [], out: FileMeta[] = [];
    for (const f of files.values()) if (!here.has(f.path)) { if (!missing.some((m) => inside(m, f.path))) gone.push(f); else if (lost.some((r) => inside(r, f.path))) out.push(f); }
    const old = new Map([...gone, ...out].map((f) => [trace(f, roots), f])), loose = new Set([...old].filter(([, f]) => !here.has(f.path) && gone.includes(f)).map(([t]) => t));
    for (const g of gone) drop(g);
    const found = match([...old.keys(), ...left], [...fresh].flatMap((p) => files.get(p) ?? []), roots, loose);
    for (const [t, f] of found) { const was = old.get(t); if (was && !loose.has(t)) drop(was); take(f, t); }
    leave([...loose].filter((t) => !found.has(t)));
    // Everything a missing folder held is in one that was just added: it was renamed or moved, so it is not waited for.
    const moved = lost.filter((r) => { const own = out.filter((f) => inside(r, f.path)); return own.length > 0 && own.every((f) => !files.has(f.path)) && [...found].some(([t, f]) => own.includes(old.get(t)!) && [...arrived].some((a) => inside(a, f.path))); });
    away = lost; if (moved.length) setRoots(roots.filter((r) => !moved.includes(r)));
    fresh.clear(); arrived.clear();
  }

  // Large covers are made smaller one at a time with pauses, so the window never waits for them.
  const large: string[] = []; let shrinking = false, copying: Promise<unknown> = Promise.resolve();
  function shrinkLater(hash: string): void { if (!large.includes(hash)) large.push(hash); if (!shrinking) { shrinking = true; void shrinkAll().finally(() => { shrinking = false; }); } }
  async function shrinkAll(): Promise<void> {
    for (let h = large.shift(); h && !closed; h = large.shift()) {
      const file = path.join(artDir, h), raw = `${file}.raw`;
      try {
        const small = o.shrink?.(await fs.promises.readFile(raw)) ?? null;
        if (small?.length) { await fs.promises.writeFile(`${file}.tmp`, small); await fs.promises.rename(`${file}.tmp`, file); await fs.promises.rm(raw, { force: true }); } else await fs.promises.rename(raw, file);
      } catch (e) { o.log?.(`cover ${h}: ${(e as Error).message}`); }
      await new Promise((r) => setTimeout(r, 60));
    }
  }

  // Watching: wait until the copying stops, but not forever.
  const watchers = new Map<string, fs.FSWatcher>(); let quiet: NodeJS.Timeout | undefined, since = 0, missing: NodeJS.Timeout | undefined;
  function touched(name: string | null): void {
    if (closed || (name && path.extname(name) && !isAudio(name) && !/\.(jpe?g|png|webp|lrc|ttml)$/i.test(name))) return;
    if (name && skipped(path.basename(name))) return;
    since ||= Date.now(); clearTimeout(quiet);
    quiet = setTimeout(() => { since = 0; scan(); }, Date.now() - since > 10_000 ? 0 : 1500);
  }
  function watchAll(): void {
    if (o.watch === false || closed) return;
    for (const [d, w] of watchers) if (!roots.includes(d)) { w.close(); watchers.delete(d); }
    let lost = false;
    for (const d of roots) {
      if (watchers.has(d) || isAudio(d)) continue;
      if (!fs.existsSync(d)) { lost = true; continue; }
      try { const w = fs.watch(d, { recursive: true }, (_e, name) => touched(name && String(name))); w.on('error', () => { w.close(); watchers.delete(d); }); watchers.set(d, w); } catch (e) { o.log?.(`watch: ${(e as Error).message}`); }
    }
    clearInterval(missing); missing = undefined;
    if (lost) { missing = setInterval(() => { if (roots.some((d) => !isAudio(d) && !watchers.has(d) && fs.existsSync(d))) scan(); }, 30_000); missing.unref(); } // a drive that comes back
  }

  /** The folders there will be with these added, or null when none of them can be used. `evenAway`: also what is not plugged in now. */
  async function joined(paths: string[], evenAway = false): Promise<string[] | null> {
    let next = roots, any = false;
    for (const given of paths) {
      if (!path.isAbsolute(given)) continue; // a backup from another system
      const p = await real(path.resolve(given)), s = await fs.promises.stat(p).catch(() => null);
      if (s ? !s.isDirectory() && !(s.isFile() && isAudio(p)) : !evenAway) continue;
      any = true; if (!next.some((r) => inside(r, p))) next = [...next.filter((r) => !inside(p, r)), p]; // already covered: look again
    }
    return any ? next : null;
  }
  function use(next: string[]): void { for (const r of next) if (!roots.includes(r)) arrived.add(r); setRoots(next); text = undefined; void save(); scan(); }
  async function add(paths: string[], evenAway = false): Promise<boolean> { const next = await joined(paths, evenAway); if (next) use(next); return !!next; }
  /** The songs in these files and folders. While a scan runs, a large folder is not waited for to its end: once no more of them come in a while, or after three seconds, those that are there will do. */
  async function songsIn(paths: string[]): Promise<string[]> {
    const at = await Promise.all(paths.map((p) => real(path.resolve(p)))), all = () => [...files.values()].filter((f) => at.some((p) => inside(p, f.path))).map((f) => `local:${f.id}`);
    let ids = all(); for (let i = 0, was = -1; state.scanning && i < 80 && (!ids.length || (ids.length !== was && i < 12)); i++) { was = ids.length; await new Promise((r) => setTimeout(r, 250)); ids = all(); } return ids;
  }
  function remove(dir: string): void {
    const before = roots; setRoots(roots.filter((r) => r !== dir && !(isAudio(r) && path.dirname(r) === dir)));
    if (running) { running.stop(); running = null; job++; }
    const gone = [...files.values()].filter((f) => !roots.some((r) => inside(r, f.path))).map((f) => trace(f, before));
    for (const f of [...files.values()]) if (!roots.some((r) => inside(r, f.path))) drop(f);
    // The same songs may be here a second time. The id that is in use stays the one that is shown.
    if (gone.length) { const used = o.used?.() ?? new Set<string>(); for (const [t, f] of match(gone, [...files.values()], roots)) take(f, t, used.has(f.id) && !used.has(t.id)); leave(gone); }
    art = Object.fromEntries(Object.entries(art).filter(([d]) => roots.some((r) => inside(r, d))));
    state = { scanning: false }; text = undefined; void save(); watchAll();
    if (again || roots.length) { again = false; scan(); } show(true);
  }

  return {
    snapshot, add, scan, joined, use, remove, songsIn,
    get folders() { return folders(); }, get roots() { return roots; },
    /** The folder is somewhere else now. Its songs wait in `left` until they are found there. */
    async move(from: string, to: string): Promise<boolean> { if (!(await fs.promises.stat(to).catch(() => null))?.isDirectory()) return false; remove(from); return add([to]); },
    file: (id: string): FileMeta | undefined => ids.get(id.replace(/^local:/, '')),
    mediaUrl(t: Pick<Track, 'id'>): string | null { const f = t.id.startsWith('local:') ? ids.get(t.id.slice(6)) : undefined; return f ? `cabin://media/${f.id}` : null; },
    async media(id: string): Promise<Source | null> {
      const f = ids.get(id); if (!f) return null;
      if (/\.aiff?$/i.test(f.path)) return aiffSource(f.path);
      return f.codec === 'alac' ? alac(f.path) : fileSource(f.path, mimeOf(f.path));
    },
    /** The picture itself, or a copy at most `side` px wide. A copy is made when it is first asked for and kept beside the picture. */
    async art(hash: string, side = 0): Promise<Buffer | null> {
      if (!/^[a-f0-9]{40}$/.test(hash)) return null; const file = path.join(artDir, hash), copy = `${file}-${side}`;
      const whole = () => fs.promises.readFile(file).catch(() => fs.promises.readFile(`${file}.raw`)).catch(() => null);
      if (!SMALL.includes(side) || !o.shrink) return whole();
      const kept = await fs.promises.readFile(copy).catch(() => null); if (kept) return kept;
      const data = await whole(); if (!data) return null;
      const turn = copying.then(() => new Promise((r) => setImmediate(r))).then(() => o.shrink!(data, side)); copying = turn.catch(() => null); // one at a time, so the window never waits long
      const small = await turn.catch(() => null), out = small?.length && small.length < data.length ? small : data;
      const tmp = `${copy}.${crypto.randomBytes(4).toString('hex')}.tmp`; void fs.promises.writeFile(tmp, out).then(() => fs.promises.rename(tmp, copy)).catch(() => {}); // a full disk only costs time
      return out;
    },
    /** Keeps a picture that came from elsewhere (records of version 3). */
    async keepArt(data: Buffer): Promise<string> { const hash = crypto.createHash('sha1').update(data).digest('hex'); await fs.promises.mkdir(artDir, { recursive: true }); await fs.promises.writeFile(path.join(artDir, hash), data); return hash; },
    async lyrics(id: string): Promise<RawLyrics | null> { const f = ids.get(id.replace(/^local:/, '')); return f ? findLyrics(f) : null; },
    /** For quitting, when nothing can be waited for: what the scan has found so far is kept. */
    closeSync(): void { const due = saveTimer !== undefined || running !== null; closed = true; running?.stop(); clearTimeout(saveTimer); saveTimer = undefined; if (due) try { writeBeside(`${indexFile}.last`, body()); rename(`${indexFile}.last`, indexFile); } catch (e) { o.log?.(`library index: ${(e as Error).message}`); } },
    async close(): Promise<void> { closed = true; running?.stop(); for (const w of watchers.values()) w.close(); watchers.clear(); clearInterval(missing); clearTimeout(quiet); clearTimeout(showTimer); if (saveTimer) await save(); await saving; },
  };
}
export type Library = Awaited<ReturnType<typeof createLibrary>>;
