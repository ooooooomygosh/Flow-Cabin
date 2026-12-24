// Records from version 3 that only had a name are found again by it, the first time they are needed.
import type { Album, OnlineSource, SearchKind, SearchPage, Track } from '../../src/shared/types.ts';
import type { V3Names } from './convert.ts';

/** A backup from before the names were kept with it (`v3-names`) still has the records themselves, and those say what they are called. */
export function namesOnShelf(library: unknown): Record<string, V3Names> {
  const shelf = (library as { shelf?: unknown } | null | undefined)?.shelf, out: Record<string, V3Names> = {};
  for (const a of Array.isArray(shelf) ? shelf as Partial<Album>[] : []) if (typeof a?.id === 'string' && a.id.startsWith('v3:') && typeof a.title === 'string') out[a.id] = { title: a.title, artist: Array.isArray(a.artists) ? a.artists.join(' ') : '', ...(a.year && { year: a.year }) };
  return out;
}

const fold = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[（(\[【].*?[)）\]】]/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
const sharesArtist = (a: string, b: string[]) => { const x = fold(a); return !x || b.some((n) => { const y = fold(n); return !!y && (x.includes(y) || y.includes(x)); }); };

export function createFinder(o: {
  names(): Record<string, V3Names>;
  search(source: OnlineSource, kind: SearchKind, query: string): Promise<SearchPage>;
  album(id: string): Promise<Album>;
  local(): { albums: Album[]; tracks: Track[] };
}) {
  const albums = new Map<string, string>(), songs = new Map<string, Track>();
  const fail = (last: unknown): never => { throw last instanceof Error ? last : Object.assign(new Error('没有找到这张专辑'), { code: 'gone' }); };
  async function online<T>(kind: SearchKind, query: string, pick: (p: SearchPage) => T | undefined): Promise<T | undefined> {
    let last: unknown;
    for (const source of ['qq', 'netease'] as const) try { const hit = pick(await o.search(source, kind, query)); if (hit) return hit; } catch (e) { last = e; }
    if (last) throw last; return undefined;
  }
  return {
    knows: (id: string): boolean => id in o.names() || id.startsWith('v3:'),
    async album(id: string): Promise<Album> {
      const want = o.names()[id]; if (!want) return fail(undefined);
      const same = (a: Album) => fold(a.title) === fold(want.title) && sharesArtist(want.artist, a.artists);
      const own = (a: Album): Album => ({ ...a, id, tracks: a.tracks?.map((t) => ({ ...t, albumId: id })) }); // it stays the record on the shelf
      const l = o.local(), here = l.albums.find(same); if (here) return own({ ...here, tracks: l.tracks.filter((t) => t.albumId === here.id) });
      let found = albums.get(id);
      if (!found) { found = (await online('album', `${want.title} ${want.artist}`.trim(), (p) => { const c = p.albums.filter(same); return c.find((a) => want.year && a.year === want.year) ?? c[0]; }))?.id; if (!found) return fail(undefined); albums.set(id, found); }
      return own(await o.album(found));
    },
    /** The playable twin of a song that only had a name. */
    async track(t: Track): Promise<Track> {
      if (!t.id.startsWith('v3:')) return t;
      const known = songs.get(t.id); if (known) return known;
      const want = t.artists[0] ?? '', same = (x: Track) => fold(x.title) === fold(t.title) && sharesArtist(want, x.artists) && (!t.duration || !x.duration || Math.abs(t.duration - x.duration) <= 8);
      const hit = o.local().tracks.find(same) ?? await online('track', `${t.title} ${want}`.trim(), (p) => p.tracks.find((x) => same(x) && x.playable !== false) ?? p.tracks.find(same));
      if (!hit) throw Object.assign(new Error('没有找到这首歌'), { code: 'gone' });
      songs.set(t.id, hit); return hit;
    },
  };
}
