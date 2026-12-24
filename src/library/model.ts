// The arithmetic of the shelf: what is on it, in which order, and what a search leaves. No React, no bridge.
import type { Album, LibrarySnapshot, Playlist, Track } from '../shared/types.ts';
import { isLoose } from '../shared/loose.ts';
import { simplified, sounds, soundsOf, spells, type Sounds } from './han.ts';

export type ShelfSort = 'recent' | 'artist' | 'year' | 'colour';
export type TrackSort = 'title' | 'artist' | 'album' | 'duration';
export interface OwnPlaylist { id: string; title: string; tracks: Track[]; at: number }
/** An album standing on the shelf. `kept` marks the ones the person hearted. */
export interface ShelfItem extends Album { at?: number; tint?: string; kept?: boolean }
export interface Artist { name: string; albums: ShelfItem[]; tracks: Track[] }

// ---- text ----------------------------------------------------------------------------------------------------------
const collator = new Intl.Collator('zh-Hans-CN', { numeric: true, sensitivity: 'base' });
export const byText = (a: string, b: string): number => collator.compare(a, b);
const folded = new Map<string, string>();
/** Same text, whatever the case, width, accents, apostrophes or script: 周杰倫 is 周杰伦, Don’t is dont. */
export function fold(s: string): string {
  let f = folded.get(s); if (f != null) return f;
  f = simplified(s.normalize('NFKD').replace(/[\u0300-\u036f'‘’`]/g, '').toLowerCase()); if (folded.size > 60000) folded.clear(); folded.set(s, f); return f;
}
/** 晚风 → wf: the letter a name stands under. */
export function initials(s: string): string { let out = ''; for (const c of s) out += soundsOf(c)[0]?.[0] ?? ''; return out; }
const hay = new WeakMap<object, { text: string; said?: Sounds[]; fields: string[] }>();
/** Builds a test for one query. Every word has to appear somewhere in the fields, as written or as typed without switching the input method. */
export function matcher(query: string): (o: object, fields: () => (string | undefined)[]) => boolean {
  const words = fold(query).split(/\s+/).filter(Boolean); if (!words.length) return () => true;
  const typed = words.map((w) => /^(?=.*[a-z])[a-z0-9]+$/.test(w));
  return (o, fields) => {
    let h = hay.get(o); if (!h) { const f = fields().filter((x): x is string => !!x); hay.set(o, (h = { text: fold(f.join('\n')), fields: f })); } const { text } = h, said = () => (h.said ??= h.fields.map(sounds));
    return words.every((w, i) => text.includes(w) || (typed[i] && said().some((s) => spells(s, w))));
  };
}
export const albumFields = (a: Album) => () => [a.title, ...a.artists, a.year ? String(a.year) : undefined];
export const trackFields = (t: Track) => () => [t.title, ...t.artists, t.album];

// ---- the shelf -----------------------------------------------------------------------------------------------------
/** Everything the person owns, once each: hearted albums first, then local ones, then the built-in ones. */
export function shelfItems(shelf: (Album & { at: number; tint?: string })[], local: Album[], cabin: Album[], seen: Record<string, number> = {}): ShelfItem[] {
  const live = new Map<string, Album>(); for (const a of cabin) live.set(a.id, a); for (const a of local) live.set(a.id, a);
  const used = new Set<string>(), out: ShelfItem[] = [];
  for (const a of [...shelf].sort((x, y) => y.at - x.at)) { if (used.has(a.id)) continue; used.add(a.id); const now = live.get(a.id); out.push({ ...a, ...(now ? { ...now, cover: now.cover ?? a.cover } : null), at: a.at, tint: a.tint, kept: true }); }
  const rest = local.filter((a) => !used.has(a.id)).map((a): ShelfItem => ({ ...a, at: seen[a.id] })).sort((x, y) => (y.at ?? 0) - (x.at ?? 0) || byArtist(x, y));
  for (const a of rest) { used.add(a.id); out.push(a); }
  for (const a of cabin) if (!used.has(a.id)) { used.add(a.id); out.push(a); }
  return out;
}
const byArtist = (a: Album, b: Album) => Number(!a.artists[0]) - Number(!b.artists[0]) || byText(a.artists[0] ?? '', b.artists[0] ?? '') || (a.year ?? 9999) - (b.year ?? 9999) || byText(a.title, b.title);
/** Where a colour stands in the rainbow: from red through gold and blue to pink, greys last. */
export const rainbow = (hue: number | null | undefined): number => (hue == null ? 1000 : (hue - 8 + 360) % 360);
export function sortShelf(items: ShelfItem[], sort: ShelfSort, tone: (a: ShelfItem) => { hue: number | null; light: number } | undefined = () => undefined): ShelfItem[] {
  if (sort === 'recent') return items;
  if (sort === 'artist') return [...items].sort(byArtist);
  if (sort === 'year') return [...items].sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || (b.released ?? '').localeCompare(a.released ?? '') || byArtist(a, b));
  return items.map((a, i) => { const t = tone(a); return { a, i, h: t ? rainbow(t.hue) : 2000, l: t?.light ?? 0 }; }).sort((x, y) => x.h - y.h || y.l - x.l || x.i - y.i).map((x) => x.a);
}

// ---- songs and people ----------------------------------------------------------------------------------------------
export const byPlace = (a: Track, b: Track): number => (a.disc ?? 1) - (b.disc ?? 1) || (a.no ?? 9999) - (b.no ?? 9999);
/** Every song the person owns, once each, in album order. */
export function ownTracks(local: Track[], cabin: Album[], hearts: Track[]): Track[] {
  const out: Track[] = [], used = new Set<string>(), add = (t: Track) => { if (!used.has(t.id)) { used.add(t.id); out.push(t); } };
  local.forEach(add); for (const a of cabin) a.tracks?.forEach(add); hearts.forEach(add); return out;
}
/** Comparing Chinese is slow, comparing numbers is not: every different text gets its place once. Texts that sort alike share one. */
function places(texts: string[]): Map<string, number> { const m = new Map<string, number>(); let n = 0, last: string | null = null; for (const t of [...new Set(texts)].sort(byText)) { if (last != null && byText(last, t)) n++; m.set(t, n); last = t; } return m; }
const sorted = new WeakMap<Track[], Partial<Record<TrackSort, Track[]>>>();
export function sortTracks(tracks: Track[], key: TrackSort, desc: boolean): Track[] {
  let kept = sorted.get(tracks); if (!kept) sorted.set(tracks, (kept = {}));
  const out = kept[key] ??= (() => {
    const by = (pick: (t: Track) => string) => { const m = places(tracks.map(pick)); return (a: Track, b: Track) => m.get(pick(a))! - m.get(pick(b))!; }, title = () => by((t) => t.title), artist = () => by((t) => t.artists[0] ?? '\uffff'), album = () => by((t) => t.album ?? '\uffff');
    if (key === 'title') { const x = title(), y = artist(); return [...tracks].sort((a, b) => x(a, b) || y(a, b)); }
    if (key === 'artist') { const x = artist(), y = album(); return [...tracks].sort((a, b) => x(a, b) || y(a, b) || byPlace(a, b)); }
    if (key === 'album') { const x = album(); return [...tracks].sort((a, b) => x(a, b) || byPlace(a, b)); }
    const x = title(); return [...tracks].sort((a, b) => (a.duration ?? 0) - (b.duration ?? 0) || x(a, b));
  })();
  return desc ? [...out].reverse() : out;
}
/** One row per person. An album or song by two people belongs to both. */
export function artistsOf(albums: ShelfItem[], tracks: Track[]): Artist[] {
  const map = new Map<string, Artist>(), at = (name: string) => { const k = fold(name); let a = map.get(k); if (!a) map.set(k, (a = { name, albums: [], tracks: [] })); return a; };
  for (const a of albums) for (const n of new Set(a.artists)) at(n).albums.push(a);
  for (const t of tracks) for (const n of new Set(t.artists)) at(n).tracks.push(t);
  const out = [...map.values()]; for (const a of out) a.albums.sort((x, y) => (y.year ?? 0) - (x.year ?? 0) || byText(x.title, y.title));
  return out.sort((a, b) => byText(a.name, b.name));
}
export const sameArtist = (a: Album, b: Album): boolean => a.artists.some((n) => b.artists.some((m) => fold(n) === fold(m)));
export const total = (tracks: Track[]): number => tracks.reduce((s, t) => s + (t.duration ?? 0), 0);

/** Up to four different sleeves for a playlist cover. */
export function mosaic(tracks: Track[]): string[] { const out: string[] = []; for (const t of tracks) { if (t.cover && !out.includes(t.cover)) out.push(t.cover); if (out.length === 4) break; } return out; }

// ---- lists the person owns -----------------------------------------------------------------------------------------
export function move<T>(list: T[], from: number, to: number): T[] { if (from === to || !(from in list)) return list; const out = [...list], [x] = out.splice(from, 1); out.splice(Math.max(0, Math.min(out.length, to)), 0, x); return out; }
/** What was taken out stands behind the one it stood behind again, and whatever has been done since stays. */
export function putBack<T extends { id: string }>(now: T[], before: T[], out: ReadonlySet<string>): T[] {
  const list = [...now], at = (id: string) => list.findIndex((x) => x.id === id); before.forEach((x, i) => { if (!out.has(x.id) || at(x.id) >= 0) return; let k = i; while (--k >= 0 && at(before[k].id) < 0); list.splice(k < 0 ? 0 : at(before[k].id) + 1, 0, x); }); return list;
}
/** Adds the songs that are not there yet. */
export function append(list: Track[], add: Track[]): { tracks: Track[]; added: number } { const have = new Set(list.map((t) => t.id)), fresh: Track[] = []; for (const t of add) if (!have.has(t.id)) { have.add(t.id); fresh.push(slimTrack(t)); } return { tracks: [...list, ...fresh], added: fresh.length }; }
/** A name for a playlist made from a handful of songs. */
export function nameFor(tracks: Track[], taken: string[]): string {
  const album = tracks.length > 1 && tracks[0].album && tracks.every((t) => t.album === tracks[0].album) ? tracks[0].album : undefined, base = album ?? '新歌单';
  if (!taken.includes(base)) return base; for (let i = 2; ; i++) if (!taken.includes(`${base} ${i}`)) return `${base} ${i}`;
}
const cut = (s: unknown, n: number): string | undefined => (typeof s === 'string' && s ? (s.length > n ? s.slice(0, n - 1) + '…' : s) : undefined);
/** What is worth writing to disk for a song: enough to draw it and to play it again. That the service refused it that day is not: rights and memberships change, so it is always tried. */
export function slimTrack(t: Track): Track {
  const out: Track = { id: t.id, source: t.source, title: t.title, artists: t.artists.slice(0, 8) };
  for (const k of ['album', 'albumId', 'cover', 'duration', 'no', 'disc', 'year', 'genre', 'gain', 'albumGain', 'peak', 'url'] as const) if (t[k] !== undefined) (out as unknown as Record<string, unknown>)[k] = t[k];
  const { why: _w, reason: _r, ...ref } = t.ref ?? {}; if (Object.keys(ref).length) out.ref = ref;
  return out;
}
/** An album on the shelf keeps its face, not its songs: those are read again from the source. */
export function slimAlbum(a: Album, at: number, tint?: string): Album & { at: number; tint?: string } {
  return { id: a.id, source: a.source, title: a.title, artists: a.artists.slice(0, 8), cover: a.cover, year: a.year, released: a.released, label: cut(a.label, 80), about: cut(a.about, 400), trackCount: a.trackCount ?? a.tracks?.length, credit: a.credit, at, tint };
}

// ---- reading documents ---------------------------------------------------------------------------------------------
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
const SOURCES = ['cabin', 'local', 'qq', 'netease'];
function readTrack(v: unknown): Track | null { if (!isObj(v) || typeof v.id !== 'string' || typeof v.title !== 'string' || !SOURCES.includes(v.source as string)) return null; return slimTrack({ ...(v as unknown as Track), artists: list(v.artists).filter((x): x is string => typeof x === 'string') }); }
function readAlbum(v: unknown): Album | null { if (!isObj(v) || typeof v.id !== 'string' || typeof v.title !== 'string' || !SOURCES.includes(v.source as string)) return null; return { ...(v as unknown as Album), artists: list(v.artists).filter((x): x is string => typeof x === 'string') }; }
const when = (v: unknown, or: number) => (isObj(v) && typeof v.at === 'number' && Number.isFinite(v.at) ? v.at : or);
export interface SavedLibrary { shelf: (Album & { at: number; tint?: string })[]; hearts: (Track & { at: number })[]; playlists: OwnPlaylist[] }
/** Accepts a saved library as it is, dropping only entries that make no sense. */
export function readLibrary(doc: unknown, now = Date.now()): SavedLibrary {
  const d = isObj(doc) ? doc : {}, once = <T extends { id: string }>(a: T[]) => { const ids = new Set<string>(); return a.filter((x) => !ids.has(x.id) && ids.add(x.id)); };
  return {
    shelf: once(list(d.shelf).flatMap((v, i) => { const a = readAlbum(v); return a ? [slimAlbum(a, when(v, now - i), isObj(v) && typeof v.tint === 'string' ? v.tint : undefined)] : []; })),
    hearts: once(list(d.hearts).flatMap((v, i) => { const t = readTrack(v); return t ? [{ ...t, at: when(v, now - i) }] : []; })),
    playlists: once(list(d.playlists).flatMap((v, i) => (isObj(v) && typeof v.title === 'string' ? [{ id: typeof v.id === 'string' && v.id.startsWith('own:') ? v.id : `own:${typeof v.id === 'string' ? v.id : now + i}`, title: v.title, at: when(v, now - i), tracks: list(v.tracks).flatMap((t) => readTrack(t) ?? []) }] : []))),
  };
}
/** Adds what version 3 left behind to what is already here. Existing entries win. */
export function mergeV3(have: SavedLibrary, doc: unknown, now = Date.now()): SavedLibrary {
  const d = isObj(doc) ? doc : {}, old = readLibrary({ shelf: d.albums, hearts: d.tracks, playlists: d.playlists }, now);
  const join = <T extends { id: string }>(a: T[], b: T[]) => { const ids = new Set(a.map((x) => x.id)); return [...a, ...b.filter((x) => !ids.has(x.id))]; };
  return { shelf: join(have.shelf, old.shelf), hearts: join(have.hearts, old.hearts), playlists: join(have.playlists, old.playlists) };
}
/** Covers and files in the built-in index are written relative to the index or to the page. */
export function resolveCabin(doc: unknown, page: string): Album[] {
  const at = (p: unknown): string | undefined => { if (typeof p !== 'string' || !p) return undefined; try { const rel = p.replace(/^\.?\//, ''); return new URL(/^[a-z]+:/i.test(p) ? p : rel.startsWith('music/') ? rel : `music/${rel}`, page).href; } catch { return undefined; } };
  const all = Array.isArray(doc) ? doc : isObj(doc) ? list(doc.albums) : [];
  return all.flatMap((v) => {
    const raw = isObj(v) ? { ...v, source: 'cabin' } : v, a = readAlbum(raw); if (!a) return [];
    const cover = at(a.cover), tracks = list(a.tracks).flatMap((x) => { const t = readTrack(isObj(x) ? { ...x, source: 'cabin' } : x); return t ? [{ ...t, artists: t.artists.length ? t.artists : a.artists, album: t.album ?? a.title, albumId: a.id, cover: at(t.cover) ?? cover, year: t.year ?? a.year, url: at(t.url) }] : []; }).sort(byPlace);
    return [{ ...a, cover, tracks, trackCount: tracks.length }];
  });
}

export const asPlaylist = (p: OwnPlaylist): Playlist => ({ id: p.id, source: 'local', title: p.title, trackCount: p.tracks.length, tracks: p.tracks });
/** A snapshot album with its songs, whether or not the scan put them inside. */
export function withTracks(a: Album, local: LibrarySnapshot): Album { const tracks = a.tracks?.length ? a.tracks : local.tracks.filter((t) => t.albumId === a.id); return { ...a, tracks: [...tracks].sort(byPlace) }; }
/** What has just come to the shelf: how to say it, the songs in the order of the shelf, and the record if it was one. null when nothing is new. */
export function whatCame(had: ReadonlySet<string>, local: Pick<LibrarySnapshot, 'albums' | 'tracks'>): { text: string; songs: Track[]; record?: Album } | null {
  const songs = local.tracks.filter((t) => !had.has(t.id)), of = new Map<string, number>(); if (!songs.length) return null; for (const t of songs) if (t.albumId) of.set(t.albumId, (of.get(t.albumId) ?? 0) + 1);
  if (songs.length === 1) return { text: `《${songs[0].title}》放上唱片架了`, songs };
  // A record counts as one when all of it came now. The rest are songs: those without a record, and those that joined one.
  const records = local.albums.filter((a) => !isLoose(a.id) && of.has(a.id) && of.get(a.id)! >= (a.trackCount ?? a.tracks?.length ?? 0)), rest = songs.length - records.reduce((n, a) => n + of.get(a.id)!, 0);
  if (records.length === 1 && !rest) return { text: `《${records[0].title}》放上唱片架了`, songs, record: records[0] };
  return { text: `${[records.length && `${records.length} 张唱片`, rest && `${rest} 首歌`].filter(Boolean).join('和 ')}放上唱片架了`, songs };
}
/** 「1:02:45」 is for songs; an album is 「47 分钟」. */
export function spell(sec: number): string { const m = Math.max(1, Math.round(sec / 60)); if (m < 60) return `${m} 分钟`; const h = Math.floor(m / 60), r = m % 60; return r ? `${h} 小时 ${r} 分` : `${h} 小时`; }

// ---- geometry ------------------------------------------------------------------------------------------------------
/** How many squares of about `want` pixels fit, and how large they get. */
export function fit(width: number, want: number, gap: number, min = 2): { cols: number; size: number } { const cols = Math.max(min, Math.round((width + gap) / (want + gap))); return { cols, size: Math.max(40, Math.floor((width - gap * (cols - 1)) / cols)) }; }
/** First and last (exclusive) row that touch the view, given equal rows. */
export function range(top: number, height: number, row: number, count: number, extra: number): [number, number] { if (!count) return [0, 0]; const a = Math.max(0, Math.floor(top / row) - extra), b = Math.min(count, Math.ceil((top + height) / row) + extra); return a < b ? [a, b] : a >= count ? [Math.max(0, count - 1), count] : [0, Math.min(count, 1)]; }
/** The same for rows of different heights. `edge[i]` is the top of row i, `edge[count]` the end. */
export function rangeOf(edge: number[], top: number, height: number, extra: number): [number, number] {
  const n = edge.length - 1; if (n < 1) return [0, 0]; let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (edge[m] <= top) lo = m; else hi = m - 1; }
  let b = lo; while (b < n && edge[b] < top + height) b++; return [Math.max(0, lo - extra), Math.min(n, b + extra)];
}
/** Spine rows: pack widths into shelves of the given length. Returns the first index of each shelf plus the end. */
export function pack(widths: number[], length: number): number[] { const at = [0]; let x = 0; for (let i = 0; i < widths.length; i++) { if (x + widths[i] > length && i > at[at.length - 1]) { at.push(i); x = 0; } x += widths[i]; } if (widths.length) at.push(widths.length); return at; }
/** Where the arrow keys lead in a grid. null when the key does nothing here. */
export function step(key: string, i: number, count: number, cols: number): number | null {
  if (!count) return null; const last = count - 1;
  switch (key) {
    case 'ArrowRight': return cols > 1 ? Math.min(last, i + 1) : null; case 'ArrowLeft': return cols > 1 ? Math.max(0, i - 1) : null;
    case 'ArrowDown': return i + cols <= last ? i + cols : Math.floor(i / cols) < Math.floor(last / cols) ? last : i; case 'ArrowUp': return i - cols >= 0 ? i - cols : i;
    case 'Home': return 0; case 'End': return last; case 'PageDown': return Math.min(last, i + cols * (cols > 1 ? 3 : 12)); case 'PageUp': return Math.max(0, i - cols * (cols > 1 ? 3 : 12)); default: return null;
  }
}
/** Which rows a click selects. */
export function pickRows(sel: ReadonlySet<number>, anchor: number, i: number, how: { shift: boolean; cmd: boolean }): { sel: Set<number>; anchor: number } {
  if (how.shift && anchor >= 0) { const s = new Set(how.cmd ? sel : []); for (let k = Math.min(anchor, i); k <= Math.max(anchor, i); k++) s.add(k); return { sel: s, anchor }; }
  if (how.cmd) { const s = new Set(sel); if (!s.delete(i)) s.add(i); return { sel: s, anchor: i }; }
  return { sel: new Set([i]), anchor: i };
}
/** Short stable key for a long address. */
export function hash(s: string): string { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return ((a ^ (a >>> 16)) >>> 0).toString(36) + ((b ^ (b >>> 16)) >>> 0).toString(36); }
/** Artists stand on the shelf like the dividers in a record shop: small groups share a line, a large one starts its own. */
export interface Group { i: number; col: number; span: number; lines: number }
export function flow(counts: number[], cols: number): Group[][] {
  const rows: Group[][] = []; let room = 0;
  counts.forEach((c, i) => {
    const n = Math.max(1, c); if (n > cols) { rows.push([{ i, col: 0, span: cols, lines: Math.ceil(n / cols) }]); room = 0; return; }
    if (n > room) { rows.push([]); room = cols; } rows[rows.length - 1].push({ i, col: cols - room, span: n, lines: 1 }); room -= n;
  });
  return rows;
}
