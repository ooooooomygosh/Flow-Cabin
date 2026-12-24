// What is going on in the shop: which crate stands open, which page hangs on the wall, what she holds.
import { flushSync } from 'react-dom';
import { createStore } from '../../lib/store.ts';
import { toast } from '../../lib/bus.ts';
import { go, nav } from '../../app/nav.ts';
import { current, player } from '../../player/index.ts';
import { explain, isOnline, opener, playList, playRecord, putOn } from '../../library/actions.ts';
import { loadAlbum, loadPlaylist, owned, peekAlbum } from '../../library/store.ts';
import { remember } from '../../library/remote.ts';
import { addMonths, dayOf, monthOf } from '../../days/model.ts';
import { monthDoc } from '../../days/state.ts';
import { effect } from '../../ambience/index.ts';
import type { Track } from '../../shared/types.ts';
import { hold } from './hands.ts';
import { draw, lastHeard, named, ofAlbum, songAt, tonight, type Item } from './stock.ts';
import { door, type Crate } from './door.ts';
export type { Crate } from './door.ts';

export interface Counter {
  crate: Crate; q: string;
  /** A place in the list whose page is on the wall. */ first: number;
  /** Which way the pages turn. */ dir: -1 | 0 | 1;
  /** Clicked: she keeps it, whatever the pointer does, until another one is clicked or she is told to put it back. */ kept: Item | null;
  /** Pointed at while nothing is kept. */ over: Item | null;
  /** The songs are open on the slip. */ songs: boolean;
  /** The words the first record was already handed over for. */ asked: string;
}
export const counter = createStore<Counter>({ crate: 'mine', q: '', first: 0, dir: 0, kept: null, over: null, songs: false, asked: '' });
export const inHand = (s: Counter = counter.get()): Item | null => s.kept ?? s.over;

/** Nothing chosen yet: she looks at the sleeve of the record that is on. */
const made = new Map<string, Item>();
function onDeck(): Item | null {
  const t = current(); if (!t) return null; const key = t.albumId ?? `song ${t.id}`; let i = made.get(key);
  if (!i || i.cover !== t.cover) { made.clear(); made.set(key, (i = { key, kind: 'album', title: t.album ?? t.title, by: t.artists.join(' / '), cover: t.cover })); } return i;
}
export const refresh = (): void => void hold(inHand() ?? onDeck());
counter.subscribe((s, p) => { if (inHand(s) !== inHand(p)) refresh(); });

/** Is this what the turntable plays from? */
export const isOn = (i: Item, s = player.get()): boolean => (i.kind === 'list' ? s.from?.kind === 'playlist' && s.from.id === i.list!.id : !!s.queue[s.index] && s.queue[s.index].albumId === i.key);

// ---- hands ---------------------------------------------------------------------------------------------------------
export const point = (i: Item | null): void => counter.set((s) => (s.kept ? {} : { over: i, songs: s.songs && i?.key === s.over?.key }));
export function keep(i: Item, first?: number): void { const s = counter.get(); if (i.album && isOnline(i.album.source) && s.q) remember(s.q); counter.set({ kept: i, over: null, songs: s.songs && inHand(s)?.key === i.key, ...(first != null && { first }) }); }
/** Back to the wall with it. */
export const release = (): void => counter.set({ kept: null, over: null, songs: false });
/** Coming in anew she still has it, but lightly: the next one pointed at takes its place. */
export const loosen = (): void => counter.set((s) => (s.kept ? { kept: null, over: s.kept } : {}));
export const openSongs = (on: boolean): void => counter.set((s) => ({ songs: on, kept: inHand(s), over: null })); // reading the songs of a record means holding it
/** The first record that was found, with its songs open when it was one of them that answered. Once for the same words. */
export const offer = (i: Item, words: string, song: boolean): void => { if (counter.get().asked !== words) counter.set({ kept: i, over: null, songs: song, asked: words }); };
export function openCrate(crate: Crate): void { if (counter.get().crate !== crate) counter.set((s) => ({ crate, first: 0, dir: ORDER.indexOf(crate) > ORDER.indexOf(s.crate) ? 1 : -1, songs: false })); }
export const ORDER: Crate[] = ['mine', 'lists', 'online'];
export const find = (q: string): void => counter.set((s) => ({ q, first: 0, dir: 0, ...(!q.trim() && { asked: '', songs: s.q ? false : s.songs }) }));
/** Everything by one person: on the shelf, or online when that crate is open. */
export const findArtist = (name: string): void => counter.set((s) => ({ q: name, asked: name, first: 0, dir: 0, crate: s.crate === 'online' ? 'online' : 'mine' }));

/** Somebody came in with a word to look for. */
export function enter(): boolean { const d = door.get().ask; if (!d) return false; door.set({ ask: null }); counter.set((s) => ({ crate: d.crate, ...(d.q != null && { q: d.q, asked: '' }), first: 0, dir: 0, songs: d.q != null ? false : s.songs })); return d.write; }

/** What the wall shows, all pages of it. The wall writes it here for the crates and the keys. */
let all: Item[] = []; export const onWall = (list: Item[]): void => { all = list; };
export function rummage(): void { const i = draw(all, inHand(), Math.random()); if (!i) return; effect('page'); const n = all.indexOf(i), f = counter.get().first; counter.set({ dir: n > f ? 1 : -1 }); keep(i, n); }

// ---- playing -------------------------------------------------------------------------------------------------------
let last = '';
/** What was put on from here since the start. */
export const lastPut = (): string => last;
const said = (e: unknown, i: Item) => toast(`《${i.title}》${explain(e, (i.album ?? i.list)?.source)}`);
/** Over to the turntable with it. */
export async function play(i: Item): Promise<void> {
  if (isOn(i)) { go('listen'); return; }
  if (i.album) { await putOn(i.album); if (nav.get().view === 'listen') last = i.title; return; }
  if (!i.list) return; const here = nav.get().view;
  try { const t = (await loadPlaylist(i.list.id)).tracks ?? [], n = opener(t); if (!t.length || n < 0) { toast(t.length ? `《${i.title}》里的歌现在听不了` : `《${i.title}》还是空的`); return; } if (nav.get().view === here) flushSync(() => go('listen')); last = i.title; playList(t, n, { kind: 'playlist', id: i.list.id, title: i.title }); }
  catch (e) { said(e, i); }
}
/** Enter: the song that was looked for if it was a song, otherwise the record. */
export async function start(i: Item): Promise<void> {
  const q = counter.get().q.trim(); if (!q || named(i, q)) return play(i);
  try { const t = (i.album ? await loadAlbum(i.key) : await loadPlaylist(i.list!.id)).tracks ?? [], n = songAt(t, q); if (n < 0) return play(i); if (i.album && isOnline(i.album.source)) remember(q); playFrom(i, t, n); } catch (e) { said(e, i); }
}
/** From this song on, without leaving the shop. */
export function playFrom(i: Item, tracks: Track[], n: number): void { last = i.title; if (i.album) void playRecord({ ...(peekAlbum(i.key) ?? i.album), tracks }, n); else if (i.list) playList(tracks, n, { kind: 'playlist', id: i.list.id, title: i.title }); }

// ---- the record of the evening -------------------------------------------------------------------------------------
let heard: { day: string; map: Map<string, number> } | null = null;
/** Reads a year of days once a day. */
function heardBefore(day: string): Map<string, number> {
  if (heard?.day === day) return heard.map; const list: (string | undefined)[][] = [];
  for (let n = 0, m = monthOf(day); n < 13; n++, m = addMonths(m, -1)) { const doc = monthDoc(m), [y, mm] = m.split('-').map(Number); for (let d = new Date(y, mm, 0).getDate(); d > 0; d--) { const k = `${m}-${String(d).padStart(2, '0')}`; if (k < day) list.push((doc.days[k]?.p ?? []).map(([, , id]) => doc.tracks[id]?.albumId)); } }
  heard = { day, map: lastHeard(list) }; return heard.map;
}
export function tonightItem(): Item | null { const day = dayOf(Date.now()), a = tonight(owned().filter((x) => x.trackCount !== 0), heardBefore(day), day); return a ? ofAlbum(a) : null; }
