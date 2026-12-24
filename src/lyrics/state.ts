// Which lyrics belong to the song that is on, and how the reader likes them.
import { createStore } from '../lib/store.ts';
import { persist } from '../lib/persist.ts';
import { bridge } from '../bridge/index.ts';
import { library } from '../library/store.ts';
import { current, player } from '../player/index.ts';
import type { RawLyrics, Track } from '../shared/types.ts';
import { parseLyrics, type Parsed } from './parse.ts';
import type { Lyrics } from './types.ts';

export interface LyricsState {
  trackId: string | null;
  status: 'idle' | 'loading' | 'ok' | 'none' | 'instrumental';
  data: Lyrics | null;
  /** Seconds added to the song position before looking up a line. Saved per track. */
  offset: number;
  /** Reader preferences, saved. */
  size: number; font: 'serif' | 'sans'; translation: boolean; roman: boolean;
  /** With status 'none': the search itself failed, so trying again may help. */
  failed?: boolean;
}
export const lyrics = createStore<LyricsState>({ trackId: null, status: 'idle', data: null, offset: 0, size: 1, font: 'serif', translation: true, roman: false });

/** The slip on which another version is looked for. It lies on the wall of the listening room. */
export const picking = createStore<{ open: boolean }>({ open: false });
export const findLyrics = (): void => picking.set({ open: true });

type Stamped<T> = T & { at: number };
/** The saved document `lyrics`. */
interface Book { size: number; font: LyricsState['font']; translation: boolean; roman: boolean; offsets: Record<string, Stamped<{ s: number }>>; chosen: Record<string, Stamped<RawLyrics>> }
const book = createStore<Book>({ size: 1, font: 'serif', translation: true, roman: false, offsets: {}, chosen: {} });
const KEEP_OFFSETS = 1000, KEEP_CHOSEN = 200, KEEP_CHARS = 1_500_000;
export const OFFSET_MAX = 10;

/** Saved entries that can still be read, each looked at on its own. */
function sound<T>(d: unknown, ok: (v: T) => boolean): Record<string, Stamped<T>> { return d && typeof d === 'object' ? Object.fromEntries(Object.entries(d as Record<string, Stamped<T>>).filter(([, v]) => v && ok(v))) : {}; }
/** Newest entries first until the count or the size runs out. */
function trim<T extends { at: number }>(all: Record<string, T>, count: number, chars = Infinity): Record<string, T> {
  const e = Object.entries(all); let room = chars;
  if (e.length <= count && chars === Infinity) return all;
  return Object.fromEntries(e.sort((a, b) => b[1].at - a[1].at).slice(0, count).filter(([, v]) => (room -= JSON.stringify(v).length) > 0));
}

/** Answers already fetched in this session, so going back a song is instant. */
const fetched = new Map<string, RawLyrics | null>();
let turn = 0;
const hints = (t: Track | undefined) => ({ duration: t?.duration, title: t?.title, artists: t?.artists });

function show(id: string, parsed: Parsed, extra: Partial<LyricsState> = {}): void {
  lyrics.set({ trackId: id, status: parsed === 'instrumental' ? 'instrumental' : parsed ? 'ok' : 'none', data: parsed && parsed !== 'instrumental' ? parsed : null, failed: false, ...extra });
}

/** No words in a built-in record of which its index says that nobody sings there means there are none, not that they are missing. */
const wordless = (t: Track): boolean => t.source === 'cabin' && !!library.get().cabin.find((a) => a.id === t.albumId)?.instrumental;
async function load(t: Track | undefined): Promise<void> {
  const mine = ++turn;
  if (!t) { lyrics.set({ trackId: null, status: 'idle', data: null, offset: 0, failed: false }); return; }
  const offset = book.get().offsets[t.id]?.s ?? 0, own = book.get().chosen[t.id];
  if (own) { show(t.id, parseLyrics(own, hints(t)), { offset }); return; }
  const settle = (raw: RawLyrics | null) => {
    const p = raw && parseLyrics(raw, hints(t));
    show(t.id, p ?? (wordless(t) ? 'instrumental' : null), { offset });
  };
  if (wordless(t)) { settle(null); return; }
  if (fetched.has(t.id)) { settle(fetched.get(t.id)!); return; }
  lyrics.set({ trackId: t.id, status: 'loading', data: null, offset, failed: false });
  await new Promise((r) => setTimeout(r, 120)); // skipping through a record should not start a search per song
  if (mine !== turn) return;
  try {
    const raw = await bridge.music.lyrics(t);
    fetched.delete(t.id); fetched.set(t.id, raw); if (fetched.size > 40) fetched.delete(fetched.keys().next().value!);
    if (mine === turn) settle(raw);
  } catch { if (mine === turn) lyrics.set({ status: wordless(t) ? 'instrumental' : 'none', data: null, failed: !wordless(t) }); }
}
/** The files have changed: words that were laid beside the song that is on are read at once. */
async function relook(): Promise<void> {
  const t = current(), had = t && fetched.get(t.id); for (const id of [...fetched.keys()]) if (id.startsWith('local:')) fetched.delete(id);
  if (t?.source !== 'local' || book.get().chosen[t.id] || lyrics.get().status === 'loading') return; const mine = turn, raw = await bridge.music.lyrics(t).catch(() => null);
  if (mine !== turn || !raw) return; fetched.set(t.id, raw); const p = raw.text !== had?.text && parseLyrics(raw, hints(t)); if (p) show(t.id, p);
}
/** Look again, after a failure or when a chosen version is dropped. */
export function reloadLyrics(): void { const t = current(); if (t) { fetched.delete(t.id); void load(t); } }

export function initLyrics(): void {
  persist(book, 'lyrics', (s) => s, (d): Partial<Book> => ({ ...d, size: Math.max(.6, Math.min(2, Number(d.size) || 1)), font: d.font === 'sans' ? 'sans' : 'serif', offsets: sound<{ s: number }>(d.offsets, (o) => Number.isFinite(o.s)), chosen: sound<RawLyrics>(d.chosen, (c) => typeof c.text === 'string') }));
  const { size, font, translation, roman } = book.get(); lyrics.set({ size, font, translation, roman });
  lyrics.subscribe((s, p) => { if (s.size !== p.size || s.font !== p.font || s.translation !== p.translation || s.roman !== p.roman) book.set({ size: s.size, font: s.font, translation: s.translation, roman: s.roman }); });
  let id: string | undefined;
  const follow = () => { const t = current(); if (t?.id === id) return; id = t?.id; void load(t); };
  player.subscribe(follow); follow(); bridge.library.onChange((s) => { if (!s.scanning) void relook(); });
  addEventListener('online', () => { const s = lyrics.get(); if (s.status === 'none' && s.failed) reloadLyrics(); });
}

export class LyricsError extends Error {}
/** Use this text for the track from now on. Rejects when there is nothing readable in it. */
export async function chooseLyrics(trackId: string, raw: RawLyrics): Promise<void> {
  const queue = player.get().queue, t = queue.find((x) => x.id === trackId), parsed = parseLyrics(raw, hints(t));
  if (!parsed) throw new LyricsError('没有读到歌词');
  const { format, text, translation, roman, from } = raw;
  book.set((b) => ({ chosen: trim({ ...b.chosen, [trackId]: { format, text, translation, roman, from, at: Date.now() } }, KEEP_CHOSEN, KEEP_CHARS) }));
  if (lyrics.get().trackId === trackId) { turn++; show(trackId, parsed); }
}
export const chosenLyrics = (trackId: string | null): RawLyrics | undefined => (trackId ? book.get().chosen[trackId] : undefined);
export const useChosen = (trackId: string | null): boolean => book.use((b) => !!trackId && !!b.chosen[trackId]);
/** Forget the chosen version and go back to what is found by itself. */
export function resetLyrics(trackId: string): void {
  if (!book.get().chosen[trackId]) return;
  book.set((b) => { const chosen = { ...b.chosen }; delete chosen[trackId]; return { chosen }; });
  const t = current(); if (t?.id === trackId) void load(t);
}

/** Positive: words come sooner. */
export function nudgeLyrics(seconds: number): void { setOffset(lyrics.get().offset + seconds); }
export function setOffset(seconds: number): void {
  const s = Math.max(-OFFSET_MAX, Math.min(OFFSET_MAX, Math.round(seconds * 10) / 10)) || 0, id = lyrics.get().trackId;
  lyrics.set({ offset: s }); if (!id) return;
  book.set((b) => { const offsets = { ...b.offsets }; if (s) offsets[id] = { s, at: Date.now() }; else delete offsets[id]; return { offsets: trim(offsets, KEEP_OFFSETS) }; });
}
