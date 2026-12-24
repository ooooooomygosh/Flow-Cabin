// What the person owns, and every change they can make to it.
import { bridge } from '../bridge/index.ts';
import { toast } from '../lib/bus.ts';
import { persist, saved } from '../lib/persist.ts';
import { createStore } from '../lib/store.ts';
import { peekTint, tintOf } from '../lib/tint.ts';
import { isLoose } from '../shared/loose.ts';
import type { Album, LibrarySnapshot, MusicErrorCode, Playlist, Track } from '../shared/types.ts';
import { append, asPlaylist, byPlace, mergeV3, move, nameFor, putBack, readLibrary, resolveCabin, shelfItems, slimAlbum, slimTrack, withTracks, type OwnPlaylist, type ShelfItem, type ShelfSort, type TrackSort } from './model.ts';

export type { OwnPlaylist } from './model.ts';
export interface LibraryState {
  /** Built-in albums from public/music/index.json. */
  cabin: Album[];
  local: LibrarySnapshot;
  /** Albums the user put on the shelf (any source), newest first. Cover and tint are kept so the shelf works offline. */
  shelf: (Album & { at: number; tint?: string })[];
  hearts: (Track & { at: number })[];
  playlists: OwnPlaylist[];
}
export const library = createStore<LibraryState>({ cabin: [], local: { folders: [], tracks: [], albums: [], scanning: false }, shelf: [], hearts: [], playlists: [] });
/** 喜欢的歌 is a playlist like any other, except that hearts fill it. */
export const HEARTS = 'hearts';

/** How the person likes to look at the shelf. */
export interface Look { sort: ShelfSort; view: 'covers' | 'spines'; by: TrackSort; desc: boolean; recent: string[]; v3?: boolean }
export const look = createStore<Look>({ sort: 'recent', view: 'covers', by: 'artist', desc: false, recent: [] });
/** When each local album was first seen, so new ones come first. */
const seen = createStore<{ at: Record<string, number> }>({ at: {} });

// ---- start ---------------------------------------------------------------------------------------------------------
export async function initLibrary(): Promise<void> {
  const owns = (s: LibraryState) => ({ shelf: s.shelf, hearts: s.hearts, playlists: s.playlists });
  persist(library, 'library', owns, readLibrary);
  persist(look, 'library-look', (s) => s, (d) => ({ ...(['recent', 'artist', 'year', 'colour'].includes(d.sort) && { sort: d.sort }), ...(['covers', 'spines'].includes(d.view) && { view: d.view }), ...(['title', 'artist', 'album', 'duration'].includes(d.by) && { by: d.by }), desc: d.desc === true, recent: Array.isArray(d.recent) ? d.recent.filter((x) => typeof x === 'string').slice(0, 12) : [], v3: d.v3 === true }));
  persist(seen, 'library-seen', (s) => s, (d) => ({ at: d.at && typeof d.at === 'object' ? d.at : {} }));
  let scan = 0;
  library.subscribe((s, p) => {
    if (s.local === p.local) return;
    if (s.local.scanning && !p.local.scanning) scan = Date.now(); // one scan is one arrival, however many snapshots it sends
    note(s.local.albums, scan || Date.now(), !s.local.scanning); if (!s.local.scanning) scan = 0;
    if (s.local.albums !== p.local.albums) for (const a of p.local.albums) opened.delete(a.id);
  });
  const v3 = saved('v3-import');
  if (v3 && !look.get().v3) {
    library.set((s) => mergeV3(s, v3));
    // The old library is cleared away only once the new one is on disk. Until then the next start merges again, which changes nothing.
    void bridge.store.save('library', owns(library.get())).then(() => { look.set({ v3: true }); return bridge.store.save('v3-import', null); }).catch(() => {});
  }
  const [cabin, local] = await Promise.all([builtIn(), bridge.library.get().catch(() => null)]);
  library.set({ cabin, ...(local && { local }) });
}
async function builtIn(): Promise<Album[]> {
  try { const r = await fetch('./music/index.json'); return r.ok ? resolveCabin(await r.json(), location.href) : []; } catch { return []; } // no music folder in this build
}
/** How many songs lay in each sleeve of loose ones when the shelf was last at rest. One that has got more is new again: what was just brought stands in front, not on a shelf from weeks ago. */
let lay = new Map<string, number>();
function note(albums: Album[], now: number, rests: boolean): void {
  const at = seen.get().at; let add: Record<string, number> | null = null;
  for (const a of albums) if (!(a.id in at) || (rests && (a.trackCount ?? 0) > (lay.get(a.id) ?? Infinity))) (add ??= {})[a.id] = now;
  if (rests) lay = new Map(albums.filter((a) => isLoose(a.id)).map((a) => [a.id, a.trackCount ?? 0]));
  if (add) seen.set({ at: { ...at, ...add } });
}

// ---- derived lists, rebuilt only when their parts change ----------------------------------------------------------
function memo<A extends unknown[], R>(f: (...a: A) => R): (...a: A) => R { let last: A | undefined, out: R; return (...a) => { if (!last || a.some((x, i) => x !== last![i])) { out = f(...a); last = a; } return out; }; }
const build = memo(shelfItems), heartIds = memo((h: Track[]) => new Set(h.map((t) => t.id))), shelfIds = memo((h: Album[]) => new Set(h.map((a) => a.id)));
export const owned = (s: LibraryState = library.get()): ShelfItem[] => build(s.shelf, s.local.albums, s.cabin, seen.get().at);
/** The record to reach for when nobody has chosen one: the newest arrival, or a house to come home to. */
export const atHand = (opened = false): Album | undefined => { const s = library.get(), own = owned().find((a) => a.source !== 'cabin' && (!opened || !!a.tracks?.length)); return own ?? s.cabin.find((a) => a.id === 'cabin:house-in-the-woods') ?? s.cabin[0]; };
export const useHearted = (id: string | undefined): boolean => library.use((s) => !!id && heartIds(s.hearts).has(id));
export const useKept = (id: string | undefined): boolean => library.use((s) => !!id && shelfIds(s.shelf).has(id));
export const isHearted = (id: string): boolean => heartIds(library.get().hearts).has(id);
export const isKept = (id: string): boolean => shelfIds(library.get().shelf).has(id);

// ---- hearts and the shelf ------------------------------------------------------------------------------------------
export function toggleHeart(t: Track): void { library.set((s) => ({ hearts: isHearted(t.id) ? s.hearts.filter((h) => h.id !== t.id) : [{ ...slimTrack(t), at: Date.now() }, ...s.hearts] })); }
/** Several at once: hearts them all, or takes all hearts back when every one already has one. */
export function heartAll(tracks: Track[]): void {
  const s = library.get(), have = heartIds(s.hearts), fresh = tracks.filter((t) => !have.has(t.id)), now = Date.now();
  if (fresh.length) library.set({ hearts: [...fresh.map((t, i) => ({ ...slimTrack(t), at: now - i })), ...s.hearts] });
  else { const ids = new Set(tracks.map((t) => t.id)), out = s.hearts.filter((h) => ids.has(h.id)); library.set({ hearts: s.hearts.filter((h) => !ids.has(h.id)) }); toast(`取消喜欢 ${tracks.length} 首`, { label: '撤销', run: () => library.set((n) => ({ hearts: [...n.hearts, ...out.filter((h) => !isHearted(h.id))].sort((x, y) => y.at - x.at) })) }); }
}
export function toggleShelf(a: Album): void {
  const s = library.get(), i = s.shelf.findIndex((x) => x.id === a.id);
  if (i >= 0) {
    const old = s.shelf[i]; library.set({ shelf: s.shelf.filter((x) => x.id !== a.id) });
    toast(`取消喜欢《${a.title}》`, { label: '撤销', run: () => { if (!isKept(old.id)) library.set((n) => ({ shelf: [...n.shelf, old].sort((x, y) => y.at - x.at) })); } }); return;
  }
  library.set({ shelf: [slimAlbum(a, Date.now(), peekTint(a.cover)?.paint), ...s.shelf] }); toast(a.source === 'qq' || a.source === 'netease' ? `喜欢《${a.title}》，放上唱片架了` : `喜欢《${a.title}》`);
  // The colour is needed for the spine even when the cover cannot be loaded later.
  if (a.cover && !peekTint(a.cover)) void tintOf(a.cover).then((t) => { if (peekTint(a.cover)) library.set((n) => ({ shelf: n.shelf.map((x) => (x.id === a.id ? { ...x, tint: t.paint } : x)) })); });
}
/** Put a signed-in account's collected albums on the shelf in one go. */
export function shelve(albums: Album[]): void {
  const fresh = albums.filter((a) => !isKept(a.id)), now = Date.now(); if (!fresh.length) { toast('这些专辑都在架上了'); return; }
  const ids = new Set(fresh.map((a) => a.id)); library.set((s) => ({ shelf: [...fresh.map((a, i) => slimAlbum(a, now - i)), ...s.shelf] }));
  toast(`放上了 ${fresh.length} 张专辑`, { label: '撤销', run: () => library.set((s) => ({ shelf: s.shelf.filter((a) => !ids.has(a.id)) })) });
}

// ---- playlists -----------------------------------------------------------------------------------------------------
const patch = (id: string, f: (p: OwnPlaylist) => OwnPlaylist) => library.set((s) => ({ playlists: s.playlists.map((p) => (p.id === id ? f(p) : p)) }));
export function createPlaylist(tracks: Track[] = [], title?: string): OwnPlaylist {
  const s = library.get(), p: OwnPlaylist = { id: `own:${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, title: title?.trim() || nameFor(tracks, s.playlists.map((x) => x.title)), at: Date.now(), tracks: append([], tracks).tracks };
  library.set({ playlists: [p, ...s.playlists] }); return p;
}
/** Without an id a new playlist is made for the songs. */
export function addToPlaylist(playlistId: string | null, tracks: Track[]): void {
  if (!tracks.length) return;
  if (playlistId === HEARTS) { const n = tracks.filter((t) => !isHearted(t.id)).length; if (n) heartAll(tracks); toast(n ? `喜欢了 ${n} 首` : '已经在喜欢的歌里了'); return; }
  if (playlistId == null) { const p = createPlaylist(tracks); toast(`放进了新歌单《${p.title}》`, { label: '起个名字', run: () => openList(p.id) }); return; }
  const p = library.get().playlists.find((x) => x.id === playlistId); if (!p) return;
  const r = append(p.tracks, tracks); if (!r.added) { toast(`《${p.title}》里已经有了`); return; }
  const came = new Set(r.tracks.slice(p.tracks.length).map((t) => t.id)); patch(p.id, (x) => ({ ...x, tracks: r.tracks })); toast(`${r.added > 1 ? `${r.added} 首` : ''}加进了《${p.title}》`, { label: '撤销', run: () => patch(p.id, (x) => ({ ...x, tracks: x.tracks.filter((t) => !came.has(t.id)) })) });
}
/** Picking for one list, row by row: in, or out again when all of them are in. It says nothing, for the row shows it. */
export function pickInto(id: string, tracks: Track[]): void {
  const ids = new Set(tracks.map((t) => t.id)); patch(id, (p) => { const r = append(p.tracks, tracks); return { ...p, tracks: r.added ? r.tracks : p.tracks.filter((t) => !ids.has(t.id)) }; });
}
let openList = (_id: string): void => {};
/** The pages tell the store how to show a new playlist, with the cursor in its name, so this file needs no navigation. */
export const onOpenList = (f: (id: string) => void): void => { openList = f; };
export function renamePlaylist(id: string, title: string): void { const t = title.trim().slice(0, 60); if (t) patch(id, (p) => ({ ...p, title: t })); }
export function deletePlaylist(id: string): void {
  const list = library.get().playlists, i = list.findIndex((p) => p.id === id); if (i < 0) return; const gone = list[i];
  library.set({ playlists: list.filter((p) => p.id !== id) });
  toast(`删掉了《${gone.title}》`, { label: '撤销', run: () => library.set((s) => { const l = [...s.playlists]; l.splice(Math.min(i, l.length), 0, gone); return { playlists: l }; }) });
}
export const movePlaylist = (from: number, to: number): void => library.set((s) => ({ playlists: move(s.playlists, from, to) }));
export const moveInPlaylist = (id: string, from: number, to: number): void => patch(id, (p) => ({ ...p, tracks: move(p.tracks, from, to) }));
export function removeFromPlaylist(id: string, trackIds: string[]): void {
  const gone = new Set(trackIds);
  if (id === HEARTS) { heartAll(library.get().hearts.filter((t) => gone.has(t.id))); return; }
  const p = library.get().playlists.find((x) => x.id === id); if (!p) return; const before = p.tracks;
  patch(id, (x) => ({ ...x, tracks: x.tracks.filter((t) => !gone.has(t.id)) })); toast(`拿出了 ${before.length - before.filter((t) => !gone.has(t.id)).length} 首`, { label: '撤销', run: () => patch(id, (x) => ({ ...x, tracks: putBack(x.tracks, before, gone) })) });
}

// ---- opening -------------------------------------------------------------------------------------------------------
const opened = new Map<string, Album | Playlist>(), opening = new Map<string, Promise<Album | Playlist>>(), faces = new Map<string, Album | Playlist>();
function remember<T>(map: Map<string, T>, id: string, v: T, max: number): T { map.delete(id); map.set(id, v); if (map.size > max) map.delete(map.keys().next().value!); return v; }
/** Search results and account lists leave the album's face here, so its page can draw the sleeve at once. */
export function know(list: (Album | Playlist)[]): void { for (const a of list) remember(faces, a.id, a, 800); }
export const codeOf = (e: unknown): MusicErrorCode => { const c = (e as { code?: unknown } | null)?.code; return typeof c === 'string' && ['login', 'vip', 'region', 'gone', 'busy', 'offline', 'unsupported'].includes(c) ? (c as MusicErrorCode) : navigator.onLine === false ? 'offline' : 'unknown'; };
const once = <T extends Album | Playlist>(id: string, f: () => Promise<T>): Promise<T> => { let p = opening.get(id) as Promise<T> | undefined; if (!p) { p = f().then((a) => remember(opened as Map<string, T>, id, a, 80)).finally(() => opening.delete(id)); opening.set(id, p); } return p; };

const gone = () => Object.assign(new Error('gone'), { code: 'gone' });
/** A song was refused when the service was last asked. After signing in or coming home it may not be, so such a list is asked for again when it is opened. */
const refused = (a: Album | Playlist) => (a.source === 'qq' || a.source === 'netease') && !!a.tracks?.some((t) => t.playable === false);
/** The album as far as it is known right now. `tracks` may still be missing. */
export function peekAlbum(id: string): Album | undefined {
  const hit = opened.get(id) as Album | undefined; if (hit) return hit; const s = library.get();
  const c = s.cabin.find((a) => a.id === id); if (c) return c;
  const l = s.local.albums.find((a) => a.id === id); if (l) return withTracks(l, s.local);
  return (faces.get(id) as Album | undefined) ?? s.shelf.find((a) => a.id === id);
}
/** Rejects with a coded error when the source cannot give it. */
export async function loadAlbum(id: string): Promise<Album> {
  const now = peekAlbum(id), known = now?.tracks?.length ? now : null;
  if (known && !refused(known)) return known.source === 'qq' || known.source === 'netease' ? known : remember(opened, id, known, 80) as Album;
  if (id.startsWith('local:')) throw gone(); // the scan is the only one who would know
  return once(id, async () => { try { const a = await bridge.music.album(id); return { ...a, cover: a.cover ?? now?.cover, tracks: [...(a.tracks ?? [])].sort(byPlace) }; } catch (e) { if (known) return known; throw e; } });
}
/** Find an album wherever it lives; opens it from its source when needed. */
export async function openAlbum(id: string): Promise<Album | null> { try { return await loadAlbum(id); } catch { return null; } }
export function peekPlaylist(id: string): Playlist | undefined {
  const s = library.get(); if (id === HEARTS) return { id, source: 'local', title: '喜欢的歌', trackCount: s.hearts.length, tracks: s.hearts };
  const own = s.playlists.find((p) => p.id === id); return own ? asPlaylist(own) : ((opened.get(id) ?? faces.get(id)) as Playlist | undefined);
}
export async function loadPlaylist(id: string, again = false): Promise<Playlist> {
  const now = peekPlaylist(id); if (now?.tracks && !again && !refused(now)) return now;
  if (id === HEARTS || id.startsWith('own:')) { if (now) return now; throw gone(); }
  return once(id, async () => { try { const p = await bridge.music.playlist(id); return { ...p, cover: p.cover ?? now?.cover, tracks: p.tracks ?? [] }; } catch (e) { if (now?.tracks && !again) return now; throw e; } });
}

// ---- folders -------------------------------------------------------------------------------------------------------
export async function rescan(): Promise<void> { try { library.set({ local: await bridge.library.rescan() }); } catch { toast('没能重新读一遍，过一会儿再试'); } }
