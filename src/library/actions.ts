// What a click or a menu entry does with albums and songs. Every list uses the same words for the same thing.
import { bridge } from '../bridge/index.ts';
import { toast } from '../lib/bus.ts';
import { go, nav } from '../app/nav.ts';
import { current, enqueue, jump, play, playAlbum, player, playTracks, type PlayerState } from '../player/index.ts';
import { openMenu, type MenuItem } from '../ui/index.tsx';
import { recordId } from '../shared/loose.ts';
import type { Album, Track } from '../shared/types.ts';
import { findLyrics, lyrics } from '../lyrics/state.ts';
import { openFind } from '../find/open.ts';
import { fold } from './model.ts';
import { explain, failed, whyNot } from './words.ts';
import { HEARTS, addToPlaylist, heartAll, isHearted, isKept, library, loadAlbum, peekAlbum, toggleHeart, toggleShelf } from './store.ts';

export { SOURCE, explain, failed, isOnline, whyNot } from './words.ts';

// ---- playing -------------------------------------------------------------------------------------------------------
async function songs(a: Album): Promise<Album | null> {
  try { const full = await loadAlbum(a.id); if (full.tracks?.length) return full; toast(`《${a.title}》里没有能放的歌`); } catch (e) { toast(failed(`《${a.title}》没能打开`, explain(e, a.source))); } return null;
}
/** The songs of an album and the one to begin with, or a word about why there is none. */
async function ready(a: Album, i?: number): Promise<[Album, number] | null> {
  const full = a.tracks?.length ? a : await songs(a); if (!full) return null;
  const at = i ?? full.tracks!.findIndex((t) => t.playable !== false); if (at < 0) { toast(`《${full.title}》${whyNot(full.tracks![0])}`); return null; }
  return [full, at];
}
/** The word on the button of the record that is on and silent: it goes on, unless it has not begun yet. */
export const againSays = (s: Pick<PlayerState, 'time' | 'index'>): string => (s.time > 0 || s.index > 0 ? '继续放' : '放这张');
/** Start an album where it is, or from song `i`. */
export async function playRecord(a: Album, i?: number): Promise<void> { const r = await ready(a, i); if (r) void playAlbum(...r); }
/** Where a whole list begins: at its first song that plays, or anywhere when it is shuffled. -1 when none does. */
export function opener(tracks: Track[]): number { const ok = [...tracks.keys()].filter((i) => tracks[i].playable !== false); return ok[player.get().shuffle ? Math.floor(Math.random() * ok.length) : 0] ?? -1; }
export function playList(tracks: Track[], i: number, from: PlayerState['from']): void { const t = tracks[i]; if (!t) return; const no = whyNot(t); if (no) { toast(`《${t.title}》${no}`); return; } void playTracks(tracks, i, from); }
/**
 * One song that was looked for, at once. When something is on, it goes on after this song and nothing that was lined up is lost;
 * otherwise the rest of its record follows, so that the room does not fall silent after one song.
 */
export async function playSong(t: Track): Promise<void> {
  const no = whyNot(t); if (no) { toast(`《${t.title}》${no}`); return; }
  const s = player.get(), at = s.queue.findIndex((x) => x.id === t.id);
  if (s.queue.length && (s.playing || s.time > 0)) { if (at === s.index) { play(); return; } if (at < 0) enqueue([t], 'next'); jump(at < 0 ? s.index + 1 : at); return; }
  const near = t.albumId ? peekAlbum(t.albumId) : undefined, i = near?.tracks?.findIndex((x) => x.id === t.id) ?? -1; if (near && i >= 0) { await playAlbum(near, i); return; }
  void playTracks([t], 0, null); if (!t.albumId) return; // the song first, its record when it has arrived
  try { const all = (await loadAlbum(t.albumId)).tracks ?? [], n = all.findIndex((x) => x.id === t.id), now = player.get(); if (n >= 0 && now.queue.length === 1 && now.queue[0].id === t.id) enqueue(all.slice(n + 1).filter((x) => x.playable !== false), 'end'); } catch { /* then it is only the song */ }
}
export function queueUp(tracks: Track[], where: 'next' | 'end'): void {
  const ok = tracks.filter((t) => t.playable !== false); if (!ok.length) { toast(tracks[0] ? `${tracks[1] ? '这些歌' : `《${tracks[0].title}》`}${whyNot(tracks[0])}` : '没有能放的歌'); return; }
  if (!player.get().queue.length) { void playTracks(ok, 0, null); return; } // nothing to wait for
  enqueue(ok, where); toast(where === 'next' ? (ok.length > 1 ? `下面就放这 ${ok.length} 首` : `下一首放《${ok[0].title}》`) : ok.length > 1 ? `${ok.length} 首排在最后` : `《${ok[0].title}》排在最后`);
}

// ---- going ---------------------------------------------------------------------------------------------------------
/** Everything on the shelf by one person. Changing a tab is not a step, following a name is: going back returns to where the name was. Somebody who is not on the shelf is looked for. */
export function toArtist(name: string): void {
  const s = nav.get(), l = library.get(), k = fold(name), by = (x: { artists: string[] }) => x.artists.some((n) => fold(n) === k);
  if (![l.shelf, l.local.albums, l.cabin, l.local.tracks, l.hearts].some((list) => (list as { artists: string[] }[]).some(by))) { openFind(name); return; }
  if (s.view === 'library' && (s.tab !== 'artists' || s.q !== name)) nav.set({ past: [...s.past, { view: s.view, id: s.id, tab: s.tab, q: s.q }].slice(-30) });
  go('library', { tab: 'artists', q: name });
}
export const toAlbum = (id: string): void => go('album', { id });
export const toPlaylist = (id: string): void => go('playlist', { id });
/** A browser keeps its own copies: there is no folder to show. */
const OWN_FILES = bridge.platform !== 'web';
const REVEAL = bridge.platform === 'win' ? '在资源管理器中显示' : bridge.platform === 'linux' ? '在文件夹中显示' : '在访达中显示';

// ---- menus ---------------------------------------------------------------------------------------------------------
type At = Parameters<typeof openMenu>[0];
/** Second page of a menu: which playlist. */
export function askPlaylist(e: At, tracks: Track[] | (() => Promise<Track[] | null>), except?: string): void {
  const at = { clientX: e.clientX, clientY: e.clientY, currentTarget: e.currentTarget, preventDefault() {}, stopPropagation() {} };
  const put = async (id: string | null) => { const t = typeof tracks === 'function' ? await tracks() : tracks; if (t?.length) addToPlaylist(id, t); };
  openMenu(at, [{ label: '新建歌单', icon: 'plus', run: () => void put(null) }, { label: '', line: true }, ...(except === HEARTS ? [] : [{ label: '喜欢的歌', icon: 'heart' as const, run: () => void put(HEARTS) }]), ...library.get().playlists.filter((p) => p.id !== except).map((p): MenuItem => ({ label: p.title, icon: 'queue', run: () => void put(p.id) }))]);
}
const people = (names: string[]): MenuItem[] => names.slice(0, 3).map((n) => ({ label: `去看${/^[\w]/.test(n) ? ' ' : ''}${n}`, icon: 'person', run: () => toArtist(n) }));

export function albumMenu(e: At, a: Album, more: MenuItem[] = []): void {
  const at = { clientX: e.clientX, clientY: e.clientY, currentTarget: e.currentTarget, preventDefault() {}, stopPropagation() {} }, kept = isKept(a.id), tracks = async () => (await songs(a))?.tracks ?? null;
  openMenu(e, [
    { label: '放这张', icon: 'play', run: () => void playRecord(a) },
    { label: '下一首放', icon: 'next', run: () => void tracks().then((t) => t && queueUp(t, 'next')) },
    { label: '放到最后', icon: 'queue', run: () => void tracks().then((t) => t && queueUp(t, 'end')) },
    { label: '加到歌单', icon: 'plus', run: () => askPlaylist(at, tracks) },
    { label: '', line: true },
    { label: kept ? '取消喜欢' : '喜欢', icon: kept ? 'heartFull' : 'heart', run: () => toggleShelf(a) },
    ...people(a.artists),
    ...(a.source === 'local' && OWN_FILES ? [{ label: REVEAL, icon: 'folder' as const, run: () => void tracks().then((t) => t && bridge.library.reveal(t[0].id)) }] : []), ...more,
  ]);
}
/** Standard menu entries for one song or a selection, shared by every list. */
export function trackMenu(e: At, tracks: Track[], o: { play?: () => void; list?: string; more?: MenuItem[]; hideAlbum?: boolean } = {}): MenuItem[] {
  const one = tracks.length === 1 ? tracks[0] : null, all = tracks.every((t) => isHearted(t.id)), n = tracks.length;
  const at = { clientX: e.clientX, clientY: e.clientY, currentTarget: e.currentTarget, preventDefault() {}, stopPropagation() {} };
  return [
    ...(o.play ? [{ label: one ? '播放' : `放这 ${n} 首`, icon: 'play' as const, run: o.play }] : []),
    { label: '下一首放', icon: 'next', run: () => queueUp(tracks, 'next') }, { label: '放到最后', icon: 'queue', run: () => queueUp(tracks, 'end') }, { label: '加到歌单', icon: 'plus', run: () => askPlaylist(at, tracks, o.list) },
    { label: '', line: true },
    { label: all ? '取消喜欢' : '喜欢', icon: all ? 'heartFull' : 'heart', run: () => (one ? toggleHeart(one) : heartAll(tracks)) },
    ...(one && recordId(one) && !o.hideAlbum ? [{ label: '去这张专辑', icon: 'disc' as const, run: () => toAlbum(one.albumId!) }] : []), ...(one ? people(one.artists) : []),
    ...(one && one.id === current()?.id ? [{ label: lyrics.get().status === 'ok' ? '换一份歌词' : '找找歌词', icon: 'search' as const, run: () => { go('listen'); findLyrics(); } }] : []),
    ...(one?.source === 'local' && OWN_FILES ? [{ label: REVEAL, icon: 'folder' as const, run: () => bridge.library.reveal(one.id) }] : []), ...(o.more ?? []),
  ];
}
