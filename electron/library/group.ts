// Files → albums. Pure, so the rules can be tested without a disk.
import path from 'node:path';
import { LOOSE, faceOf, looseId, sleeved } from '../../src/shared/loose.ts';
import type { Album, Track } from '../../src/shared/types.ts';
import { discFolder, fromFolderName, splitArtists } from './names.ts';
import { hash16, type FileMeta } from './tags.ts';

export const VARIOUS = '群星';
const fold = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
const natural = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' }).compare;
/** Same formula as version 3. */
export const albumHash = (artist: string, title: string): string => hash16(`album:${artist.toLowerCase()}\u0001${title.toLowerCase()}`);
export const artUrl = (hash: string | undefined): string | undefined => (hash ? `cabin://art/${hash}` : undefined);

interface Item { f: FileMeta; root: string; disc: number }
interface Bucket { title: string; artist: string; items: Item[]; year?: number }

/** `roots` are the folders and single files the user added: untagged songs lying directly in one are no record, they share a sleeve with the name of the folder. */
export function group(files: FileMeta[], roots: string[] = [], folderCover: (dir: string) => string | undefined = () => undefined): { tracks: Track[]; albums: Album[] } {
  const top = new Set(roots), byDir = new Map<string, FileMeta[]>();
  for (const f of files) { const d = path.dirname(f.path); const l = byDir.get(d); if (l) l.push(f); else byDir.set(d, [f]); }
  const tagged = new Map<string, Bucket>(), sleeves = new Map<string, FileMeta[]>(), loose: Track[] = [];
  const put = (map: Map<string, Bucket>, key: string, b: Omit<Bucket, 'items'>, it: Item) => { const x = map.get(key); if (x) x.items.push(it); else map.set(key, { ...b, items: [it] }); };

  for (const [dir, list] of byDir) {
    const part = discFolder(path.basename(dir)), root = part && !top.has(dir) ? path.dirname(dir) : dir;
    const named = new Set(list.filter((f) => f.album).map((f) => fold(f.album!)));
    for (const f of list) {
      const item: Item = { f, root, disc: f.disc ?? part ?? 1 };
      if (f.album) {
        const artist = f.albumArtist ?? '';
        put(tagged, artist ? `a\u0001${fold(artist)}\u0001${fold(f.album)}` : `d\u0001${root}\u0001${fold(f.album)}`, { title: f.album, artist }, item);
      } else if (top.has(f.path) || top.has(root) || named.size > 1) { const at = top.has(f.path) ? '' : root, l = sleeves.get(at); if (l) l.push(f); else sleeves.set(at, [f]); } // singles, not a record
      else {
        const n = fromFolderName(path.basename(root)), only = [...named][0];
        put(tagged, `d\u0001${root}\u0001${only ?? `?${fold(n.title)}`}`, { title: only ? list.find((x) => x.album)!.album! : n.title, artist: '', year: n.year }, item);
      }
    }
  }

  // Without an album artist the tracks decide: one leading artist makes it theirs, several make it a compilation.
  const merged = new Map<string, Bucket[]>();
  for (const b of tagged.values()) {
    if (!b.artist) {
      const lead = new Map<string, { name: string; n: number }>();
      for (const { f } of b.items) { const a = f.artists[0]; if (a) { const k = fold(a), x = lead.get(k); if (x) x.n++; else lead.set(k, { name: a, n: 1 }); } }
      const best = [...lead.values()].sort((x, y) => y.n - x.n)[0];
      const fromFolder = fromFolderName(path.basename(b.items[0].root)).artist;
      b.artist = !best ? fromFolder ?? '' : lead.size === 1 || (best.n / b.items.length >= .75 && !b.items.some((i) => i.f.compilation)) ? best.name : VARIOUS;
    }
    const key = `${fold(b.artist)}\u0001${fold(b.title)}`, same = merged.get(key);
    if (!same) { merged.set(key, [b]); continue; }
    // The same record spread over folders is one album; a second copy (another edition or format) stays beside it.
    const home = same.find((o) => !clash(o, b));
    if (home) { home.items.push(...b.items); home.year ??= b.year; } else same.push(b);
  }

  const tracks: Track[] = [], albums: Album[] = [];
  for (const list of merged.values()) {
    const copies = list.flatMap(editions).sort((a, b) => b.items.length - a.items.length || natural(a.items[0].root, b.items[0].root)), full = new Set(copies[0].items.map(slot));
    for (const [i, b] of copies.entries()) {
      // A song or two copied out of a record that is here in full is not a second record.
      if (i && b.items.length * 2 <= copies[0].items.length && b.items.every((x) => full.has(slot(x)))) { loose.push(...b.items.map((x) => track(x.f))); continue; }
      b.items.sort((x, y) => x.disc - y.disc || (x.f.no ?? 999) - (y.f.no ?? 999) || natural(x.f.path, y.f.path));
      const base = albumHash(b.artist || '未知艺人', b.title), id = `local:${i ? hash16(`${base}\u0001${b.items[0].root}`) : base}`, discs = b.items.at(-1)!.disc;
      const cover = common(b.items.map((x) => x.f.cover)) ?? b.items.reduce<string | undefined>((c, x) => c ?? folderCover(path.dirname(x.f.path)) ?? folderCover(x.root), undefined);
      const year = common(b.items.map((x) => x.f.year)) ?? b.year, released = common(b.items.map((x) => x.f.released)), label = common(b.items.map((x) => x.f.label));
      const artists = /^(various artists?|va|群星|合辑)$/i.test(b.artist) ? [VARIOUS] : splitArtists([b.artist]);
      albums.push({ id, source: 'local', title: b.title, artists, ...(cover && { cover: artUrl(cover) }), ...(year && { year }), ...(released && { released }), ...(label && { label }), trackCount: b.items.length });
      for (const x of b.items) tracks.push(track(x.f, id, artUrl(x.f.cover ?? cover), b.title, discs > 1 ? x.disc : x.f.disc));
    }
  }
  for (const [dir, files] of sleeves) {
    const id = looseId(hash16(`loose:${dir}`)), list = files.map((f) => sleeved(track(f), id)).sort((a, b) => natural(a.title, b.title));
    albums.push({ id, source: 'local', title: dir ? path.basename(dir) || LOOSE : LOOSE, ...faceOf(list), trackCount: list.length }); for (const t of list) tracks.push(t); // one call does not take a hundred thousand of them
  }
  albums.sort((a, b) => natural(a.artists[0] ?? '\uffff', b.artists[0] ?? '\uffff') || (a.year ?? 9999) - (b.year ?? 9999) || natural(a.title, b.title));
  const order = new Map(albums.map((a, i) => [a.id, i]));
  // Tracks follow the albums; the sort is stable, so the order inside an album stays.
  tracks.sort((a, b) => order.get(a.albumId!)! - order.get(b.albumId!)!);
  loose.sort((a, b) => natural(a.artists[0] ?? '\uffff', b.artists[0] ?? '\uffff') || natural(a.title, b.title));
  return { tracks: [...tracks, ...loose], albums };
}

function track(f: FileMeta, albumId?: string, cover = artUrl(f.cover), album = f.album, disc = f.disc): Track {
  const t: Track = { id: `local:${f.id}`, source: 'local', title: f.title, artists: f.artists };
  if (album) t.album = album; if (albumId) t.albumId = albumId; if (cover) t.cover = cover; if (f.duration) t.duration = f.duration; if (f.no) t.no = f.no; if (disc) t.disc = disc;
  if (f.year) t.year = f.year; if (f.genre) t.genre = f.genre; if (f.gain !== undefined) t.gain = f.gain; if (f.albumGain !== undefined) t.albumGain = f.albumGain; if (f.peak !== undefined) t.peak = f.peak;
  return t;
}
function common<T>(values: (T | undefined)[]): T | undefined {
  const n = new Map<T, number>(); for (const v of values) if (v !== undefined) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
}
const slot = (i: Item) => (i.f.no ? `${i.disc}.${i.f.no}` : `n${fold(i.f.title)}`);
function clash(a: Bucket, b: Bucket): boolean { const s = new Set(a.items.map(slot)); return b.items.some((i) => s.has(slot(i))); }
/** An album artist can join two copies of one record. They are pulled apart by folder when their numbers collide. */
function editions(b: Bucket): Bucket[] {
  const dirs = new Map<string, Item[]>(); for (const i of b.items) { const l = dirs.get(i.root); if (l) l.push(i); else dirs.set(i.root, [i]); }
  if (dirs.size < 2) return [b];
  const out: Bucket[] = [];
  for (const [, items] of [...dirs].sort((x, y) => y[1].length - x[1].length || natural(x[0], y[0]))) { const part = { ...b, items }, home = out.find((o) => !clash(o, part)); if (home) home.items.push(...items); else out.push(part); }
  return out;
}
