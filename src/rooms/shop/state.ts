// What is going on at the shelf: which crate stands open, which page hangs on the wall, what she holds.
import { createStore } from '../../lib/store.ts';
import { toast } from '../../lib/bus.ts';
import { go } from '../../app/nav.ts';
import { current, play as resume, player } from '../../player/index.ts';
import { againSays, playRecord, playList } from '../../library/actions.ts';
import { playPlaylist } from '../../library/lists.ts';
import { library, owned, peekAlbum, peekPlaylist } from '../../library/store.ts';
import { sources } from '../../library/remote.ts';
import { addMonths, dayOf, monthOf } from '../../days/model.ts';
import { monthDoc } from '../../days/state.ts';
import { effect } from '../../ambience/index.ts';
import { recordId } from '../../shared/loose.ts';
import type { Track } from '../../shared/types.ts';
import { hold } from './hands.ts';
import { asNow, lastHeard, lucky, type Item } from './stock.ts';

export type Crate = 'mine' | 'lists' | 'online';
export interface Counter {
  crate: Crate;
  /** A place in the list whose page is on the wall. */ first: number;
  /** Which way the pages turn. */ dir: -1 | 0 | 1;
  /** Clicked: she keeps it, whatever the pointer does, until another one is clicked or she is told to put it back. */ kept: Item | null;
  /** Pointed at while nothing is kept. */ over: Item | null;
  /** The songs are open on the slip. */ songs: boolean;
}
export const counter = createStore<Counter>({ crate: 'mine', first: 0, dir: 0, kept: null, over: null, songs: false });
export const inHand = (s: Counter = counter.get()): Item | null => s.kept ?? s.over;

/** Nothing chosen yet: she looks at the sleeve of the record that is on. */
const made = new Map<string, Item>();
function onDeck(): Item | null {
  const t = current(); if (!t) return null; const key = recordId(t) ?? `song ${t.id}`; let i = made.get(key);
  if (!i || i.cover !== t.cover) { made.clear(); made.set(key, (i = { key, kind: 'album', title: t.album ?? t.title, by: t.artists.join(' / '), cover: t.cover })); } return i;
}
export const refresh = (): void => void hold(inHand() ?? onDeck());
counter.subscribe((s, p) => { if (inHand(s) !== inHand(p)) refresh(); });
library.subscribe((s, p) => {
  if (s.local.scanning || (s.playlists === p.playlists && s.hearts === p.hearts && s.local === p.local)) return; const now = (i: Item | null) => i && asNow(i, peekPlaylist, (id) => owned(s).find((a) => a.id === id));
  counter.set((c) => { const kept = now(c.kept), over = now(c.over); return { kept, over, songs: c.songs && !!(kept ?? over) }; });
});

/** Is this what the turntable plays from? */
export const isOn = (i: Item, s = player.get()): boolean => (i.kind === 'list' ? s.from?.kind === 'playlist' && s.from.id === i.list!.id : !!s.queue[s.index] && s.queue[s.index].albumId === i.key);

// ---- hands ---------------------------------------------------------------------------------------------------------
export const point = (i: Item | null): void => counter.set((s) => (s.kept ? {} : { over: i, songs: s.songs && i?.key === s.over?.key }));
export const keep = (i: Item, first?: number): void => counter.set((s) => ({ kept: i, over: null, songs: s.songs && inHand(s)?.key === i.key, ...(first != null && { first }) }));
/** Back to the wall with it. */
export const release = (): void => counter.set({ kept: null, over: null, songs: false });
/** Coming in anew she still has it, but lightly: the next one pointed at takes its place. */
export const loosen = (): void => counter.set((s) => (s.kept ? { kept: null, over: s.kept } : {}));
export const openSongs = (on: boolean): void => counter.set((s) => ({ songs: on, kept: inHand(s), over: null })); // reading the songs of a record means holding it
/** The third crate is there only where one can sign in to a service. */
export const crates = (): Crate[] => (sources().length ? ['mine', 'lists', 'online'] : ['mine', 'lists']);
export function openCrate(crate: Crate): void { const all = crates(); if (counter.get().crate !== crate) counter.set((s) => ({ crate, first: 0, dir: all.indexOf(crate) > all.indexOf(s.crate) ? 1 : -1, songs: false })); }

// ---- playing -------------------------------------------------------------------------------------------------------
/** Put it on, and stay here: it sounds at once. What sounds already is gone to, what was paused goes on. */
export function play(i: Item): void {
  if (isOn(i)) { if (player.get().playing) go('listen'); else resume(); return; }
  if (i.album) void playRecord(peekAlbum(i.key) ?? i.album); else if (i.list) void playPlaylist(i.list);
}
/** What that button or that second click will do. */
export const saysOf = (i: Item, s = player.get()): string => (!isOn(i, s) ? '放这张' : s.playing ? '去唱机' : againSays(s));
/** From this song on. */
export function playFrom(i: Item, tracks: Track[], n: number): void { if (i.album) void playRecord({ ...(peekAlbum(i.key) ?? i.album), tracks }, n); else if (i.list) playList(tracks, n, { kind: 'playlist', id: i.list.id, title: i.title }); }

// ---- any one -------------------------------------------------------------------------------------------------------
/** What the wall shows, all pages of it. The wall writes it here. */
let all: Item[] = []; export const onWall = (list: Item[]): void => { all = list; };
let heard: { day: string; map: Map<string, number> } | null = null;
/** Reads a year of days once a day. */
function heardBefore(day: string): Map<string, number> {
  if (heard?.day === day) return heard.map; const list: (string | undefined)[][] = [];
  for (let n = 0, m = monthOf(day); n < 13; n++, m = addMonths(m, -1)) { const doc = monthDoc(m), [y, mm] = m.split('-').map(Number); for (let d = new Date(y, mm, 0).getDate(); d > 0; d--) { const k = `${m}-${String(d).padStart(2, '0')}`; if (k < day) list.push((doc.days[k]?.p ?? []).map(([, , id]) => doc.tracks[id]?.albumId)); } }
  heard = { day, map: lastHeard(list) }; return heard.map;
}
/** 随便放一张: one out of the open crate, rather one that has not been heard for long. She takes it down and it sounds. */
export function anyOne(): void {
  const s = player.get(), i = lucky(all.filter((x) => (x.album ?? x.list)?.trackCount !== 0 && !isOn(x, s)), heardBefore(dayOf(Date.now())), Math.random()); if (!i) { toast(all.length ? '架上只有这一张' : '架上还没有唱片'); return; }
  effect('page'); const n = all.indexOf(i), f = counter.get().first; counter.set({ dir: n > f ? 1 : -1 }); keep(i, n); play(i);
}
