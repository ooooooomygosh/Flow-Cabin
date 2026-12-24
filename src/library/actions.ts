// What a click or a menu entry does with albums and songs. Every list uses the same words for the same thing.
import { flushSync } from 'react-dom';
import { bridge } from '../bridge/index.ts';
import { toast } from '../lib/bus.ts';
import { go, nav, type LibraryTab } from '../app/nav.ts';
import { current, enqueue, playAlbum, player, playTracks, type PlayerState } from '../player/index.ts';
import { openMenu, type MenuItem } from '../ui/index.tsx';
import type { Album, OnlineSource, SourceId, Track } from '../shared/types.ts';
import { findLyrics } from '../lyrics/state.ts';
import { toFind } from '../rooms/shop/door.ts';
import { HEARTS, addToPlaylist, codeOf, heartAll, isHearted, isKept, library, loadAlbum, onOpenList, toggleHeart, toggleShelf } from './store.ts';

export const SOURCE: Record<SourceId, string> = { cabin: '小屋自带', local: '本地', qq: 'QQ 音乐', netease: '网易云音乐' };
export const isOnline = (s: SourceId): s is OnlineSource => s === 'qq' || s === 'netease';
const login = (s?: SourceId) => `登录${s === 'qq' ? ' QQ 音乐' : s === 'netease' ? '网易云音乐' : ''}后才能听`;
/** The shell writes its messages for the listener; anything else is explained here. */
export function explain(e: unknown, source?: SourceId): string {
  const m = (e as { message?: unknown } | null)?.message; if (typeof m === 'string' && /\p{Script=Han}/u.test(m) && m.length < 60) return m;
  return { login: login(source), vip: '这个账号的会员听不了', region: '所在的地区听不了', gone: source === 'local' ? '不在电脑上了，可能被移走或改名了' : '已经下架，或者找不到了', busy: '对方有点忙，过一会儿再试', offline: '连不上网络', unsupported: '这个格式放不了', unknown: '没能打开' }[codeOf(e)];
}
/** Why a song is dimmed. null when nothing is known against it. */
export function whyNot(t: Track): string | null {
  if (t.playable !== false) return null; const r = t.ref ?? {};
  for (const k of ['why', 'reason']) if (typeof r[k] === 'string' && /\p{Script=Han}/u.test(r[k])) return r[k];
  return { login: login(t.source), vip: '要会员才能听', region: '这个地区听不了', gone: '已下架' }[String(r.why ?? r.reason ?? r.code)] ?? '这首现在听不了';
}

// ---- playing -------------------------------------------------------------------------------------------------------
async function songs(a: Album): Promise<Album | null> {
  try { const full = await loadAlbum(a.id); if (full.tracks?.length) return full; toast(`《${a.title}》里没有能放的歌`); } catch (e) { toast(`《${a.title}》${explain(e, a.source)}`); } return null;
}
/** The songs of an album and the one to begin with, or a word about why there is none. */
async function ready(a: Album, i?: number): Promise<[Album, number] | null> {
  const full = a.tracks?.length ? a : await songs(a); if (!full) return null;
  const at = i ?? full.tracks!.findIndex((t) => t.playable !== false); if (at < 0) { toast(whyNot(full.tracks![0]) ?? '这张现在听不了'); return null; }
  return [full, at];
}
/** Start an album where it is, or from song `i`. */
export async function playRecord(a: Album, i?: number): Promise<void> { const r = await ready(a, i); if (r) void playAlbum(...r); }
/** Walk over to the deck and put it on there: the change of records is only shown to somebody who stands before it. */
export async function putOn(a: Album): Promise<void> {
  const here = nav.get(), r = await ready(a); if (!r) return;
  if (nav.get().view === here.view && nav.get().id === here.id) flushSync(() => go('listen')); // drawn at once, so that the room is awake when the player asks for the change
  void playAlbum(...r);
}
/** Where a whole list begins: at its first song that plays, or anywhere when it is shuffled. -1 when none does. */
export function opener(tracks: Track[]): number { const ok = [...tracks.keys()].filter((i) => tracks[i].playable !== false); return ok[player.get().shuffle ? Math.floor(Math.random() * ok.length) : 0] ?? -1; }
export function playList(tracks: Track[], i: number, from: PlayerState['from']): void { const t = tracks[i]; if (!t) return; const no = whyNot(t); if (no) { toast(`《${t.title}》${no}`); return; } void playTracks(tracks, i, from); }
export function queueUp(tracks: Track[], where: 'next' | 'end'): void {
  const ok = tracks.filter((t) => t.playable !== false); if (!ok.length) { toast(tracks[0] ? whyNot(tracks[0]) ?? '没有能放的歌' : '没有能放的歌'); return; }
  enqueue(ok, where); toast(where === 'next' ? (ok.length > 1 ? `接着放这 ${ok.length} 首` : `接着放《${ok[0].title}》`) : ok.length > 1 ? `${ok.length} 首排在最后` : `《${ok[0].title}》排在最后`);
}

// ---- going ---------------------------------------------------------------------------------------------------------
/** Changing a tab is not a step, following a link is: going back returns to where the link was. */
export function toTab(tab: LibraryTab | 'online', q: string): void {
  if (tab === 'online') { toFind(q, 'online'); return; } // what is not on the shelf is looked for in the shop
  const s = nav.get(); if (s.view === 'library' && (s.tab !== tab || s.q !== q)) nav.set({ past: [...s.past, { view: s.view, id: s.id, tab: s.tab, q: s.q }].slice(-30) });
  go('library', { tab, q });
}
export const toArtist = (name: string): void => toTab('artists', name);
export const toAlbum = (id: string): void => go('album', { id });
export const toPlaylist = (id: string): void => go('playlist', { id });
onOpenList(toPlaylist);
/** A browser keeps its own copies: there is no folder to show. */
const OWN_FILES = bridge.platform !== 'web';
const REVEAL = bridge.platform === 'win' ? '在资源管理器中显示' : bridge.platform === 'linux' ? '在文件夹中显示' : '在访达中显示';

// ---- menus ---------------------------------------------------------------------------------------------------------
type At = Parameters<typeof openMenu>[0];
/** Second page of a menu: which playlist. */
export function askPlaylist(e: At, tracks: Track[] | (() => Promise<Track[] | null>), except?: string): void {
  const at = { clientX: e.clientX, clientY: e.clientY, currentTarget: e.currentTarget, preventDefault() {}, stopPropagation() {} };
  const put = async (id: string | null) => { const t = typeof tracks === 'function' ? await tracks() : tracks; if (t?.length) addToPlaylist(id, t); };
  openMenu(at, [{ label: '新歌单', icon: 'plus', run: () => void put(null) }, { label: '', line: true }, ...(except === HEARTS ? [] : [{ label: '喜欢的歌', icon: 'heart' as const, run: () => void put(HEARTS) }]), ...library.get().playlists.filter((p) => p.id !== except).map((p): MenuItem => ({ label: p.title, icon: 'queue', run: () => void put(p.id) }))]);
}
const people = (names: string[]): MenuItem[] => names.slice(0, 3).map((n) => ({ label: `去看${/^[\w]/.test(n) ? ' ' : ''}${n}`, icon: 'person', run: () => toArtist(n) }));

export function albumMenu(e: At, a: Album, more: MenuItem[] = []): void {
  const at = { clientX: e.clientX, clientY: e.clientY, currentTarget: e.currentTarget, preventDefault() {}, stopPropagation() {} }, kept = isKept(a.id), tracks = async () => (await songs(a))?.tracks ?? null;
  openMenu(e, [
    { label: '放上唱机', icon: 'disc', run: () => void putOn(a) },
    { label: '接着放', icon: 'next', run: () => void tracks().then((t) => t && queueUp(t, 'next')) },
    { label: '放到最后', icon: 'queue', run: () => void tracks().then((t) => t && queueUp(t, 'end')) },
    { label: '加到歌单', icon: 'plus', run: () => askPlaylist(at, tracks) },
    { label: '', line: true },
    { label: kept ? '取消收藏' : '收藏', icon: kept ? 'heartFull' : 'heart', run: () => toggleShelf(a) },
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
    { label: '接着放', icon: 'next', run: () => queueUp(tracks, 'next') }, { label: '放到最后', icon: 'queue', run: () => queueUp(tracks, 'end') }, { label: '加到歌单', icon: 'plus', run: () => askPlaylist(at, tracks, o.list) },
    { label: '', line: true },
    { label: all ? '取消喜欢' : '喜欢', icon: all ? 'heartFull' : 'heart', run: () => (one ? toggleHeart(one) : heartAll(tracks)) },
    ...(one?.albumId && !o.hideAlbum ? [{ label: '去这张专辑', icon: 'disc' as const, run: () => toAlbum(one.albumId!) }] : []), ...(one ? people(one.artists) : []),
    ...(one && one.id === current()?.id ? [{ label: '找找歌词', icon: 'search' as const, run: () => { go('listen'); findLyrics(); } }] : []),
    ...(one?.source === 'local' && OWN_FILES ? [{ label: REVEAL, icon: 'folder' as const, run: () => bridge.library.reveal(one.id) }] : []), ...(o.more ?? []),
  ];
}
