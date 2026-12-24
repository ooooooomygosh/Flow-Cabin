// Puts loose songs into albums. Pure, so the odd cases can be tested.
import { LOOSE, faceOf, looseId, sleeved } from '../shared/loose.ts';
import type { Album, Track } from '../shared/types.ts';

export interface Loose { track: Track; /** Folder inside the dropped tree, '' for a single file. */ dir: string; albumArtist?: string }

/** Short stable id (64-bit FNV-1a). */
export function hash(s: string): string {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ (c + i), 0x01000193); }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
const fold = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
/** "专辑/CD 2" belongs with "专辑". */
const parent = (dir: string) => dir.replace(/\/?(?:cd|disc|disk|碟)\s*\d+$/i, '');
const discOf = (dir: string) => { const m = dir.match(/(?:^|\/)(?:cd|disc|disk|碟)\s*(\d+)$/i); return m ? +m[1] : undefined; };

export function shelve(songs: Loose[]): { tracks: Track[]; albums: Album[] } {
  const groups = new Map<string, { songs: Loose[]; title: string; loose?: boolean }>(), tracks: Track[] = [];
  // Without an album tag the folder is the album. The folder the user picked is usually just where music lives,
  // unless everything untagged in it is numbered: then it is one record. What is left stands together in one sleeve with the name of that folder.
  const mixed = new Set(songs.filter((s) => !s.track.album && s.track.no == null).map((s) => parent(s.dir)));
  for (const s of songs) {
    const dir = parent(s.dir), title = s.track.album ?? (dir ? dir.split('/').at(-1)! : LOOSE), loose = !s.track.album && (!dir || (!dir.includes('/') && mixed.has(dir)));
    const key = loose ? `\u0001${dir}` : fold(title) + '|' + (s.albumArtist ? fold(s.albumArtist) : dir);
    const g = groups.get(key); if (g) g.songs.push(s); else groups.set(key, { songs: [s], title, loose });
  }
  const albums: Album[] = [];
  for (const [key, g] of groups) {
    if (g.loose) {
      const id = looseId(hash(key)), list = g.songs.map((s) => sleeved(s.track, id)).sort((a, b) => a.title.localeCompare(b.title, 'zh-CN', { numeric: true }));
      for (const t of list) tracks.push(t); albums.push({ id, source: 'local', title: g.title, ...faceOf(list), trackCount: list.length, tracks: list }); continue;
    }
    const id = `local:album-${hash(key)}`, count = new Map<string, number>();
    for (const s of g.songs) { const a = s.track.artists[0]; if (a) count.set(a, (count.get(a) ?? 0) + 1); }
    const top = [...count].sort((a, b) => b[1] - a[1])[0], tagged = g.songs.find((s) => s.albumArtist)?.albumArtist;
    const artists = tagged ? [tagged] : top ? (count.size === 1 || top[1] * 2 > g.songs.length ? [top[0]] : ['群星']) : [];
    const cover = g.songs.find((s) => s.track.cover)?.track.cover, year = g.songs.find((s) => s.track.year)?.track.year;
    const list = g.songs.map((s) => ({ ...s.track, album: g.title, albumId: id, cover: s.track.cover ?? cover, disc: s.track.disc ?? discOf(s.dir) }))
      .sort((a, b) => (a.disc ?? 1) - (b.disc ?? 1) || (a.no ?? 999) - (b.no ?? 999) || a.title.localeCompare(b.title, 'zh-CN', { numeric: true }));
    for (const t of list) tracks.push(t); albums.push({ id, source: 'local', title: g.title, artists, cover, year, trackCount: list.length, tracks: list });
  }
  albums.sort((a, b) => (a.artists[0] ?? '').localeCompare(b.artists[0] ?? '', 'zh-CN') || (a.year ?? 0) - (b.year ?? 0) || a.title.localeCompare(b.title, 'zh-CN'));
  return { tracks, albums };
}
