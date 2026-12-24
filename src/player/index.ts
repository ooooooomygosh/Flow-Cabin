// Public face of the player. Everything else in src/player is private to it.
import { createStore } from '../lib/store.ts';
import { emit } from '../lib/bus.ts';
import { persist, saved } from '../lib/persist.ts';
import { bridge } from '../bridge/index.ts';
import { ambience } from '../ambience/index.ts';
import { settings } from '../settings/index.tsx';
import type { Album, MusicErrorCode, Playable, Track } from '../shared/types.ts';
import { createClock } from './clock.ts';
import { createController, type RecordChange } from './controller.ts';
import { createEngine } from './engine.ts';
import { fromDoc, toDoc, type PlayerDoc } from './keep.ts';
import { connectSystem, watchOutputs } from './system.ts';
import { codeOf } from './words.ts';

export type Repeat = 'off' | 'all' | 'one';
export interface PlayerState {
  /** In playing order: shuffling rearranges it, turning shuffle off puts it back. */
  queue: Track[];
  /** Position in `queue`, -1 when nothing is on. */
  index: number;
  /** The album or playlist the queue came from, shown as 「来自…」. */
  from: { kind: 'album' | 'playlist' | 'tracks' | 'day'; id?: string; title: string } | null;
  playing: boolean;
  /** Waiting for data. */
  loading: boolean;
  /** Seconds. Updated about four times a second: use position() for anything that animates. */
  time: number;
  duration: number;
  buffered: number;
  volume: number;
  muted: boolean;
  repeat: Repeat;
  shuffle: boolean;
  /** Set when the current track cannot play. */
  error: { code: MusicErrorCode; message: string } | null;
  /** Epoch ms when the music fades out, or 'track' for the end of this track. */
  sleep: number | 'track' | null;
}
export interface Levels { rms: number; low: number; mid: number; high: number; /** 1 on a kick, decaying to 0. */ beat: number }

export const player = createStore<PlayerState>({ queue: [], index: -1, from: null, playing: false, loading: false, time: 0, duration: 0, buffered: 0, volume: .8, muted: false, repeat: 'all', shuffle: false, error: null, sleep: null });
export const current = (): Track | undefined => player.get().queue[player.get().index];
export const useCurrent = (): Track | undefined => player.use((s) => s.queue[s.index]);

/** Always asked anew: the shell remembers addresses itself and knows when an account changes. */
async function resolve(t: Track): Promise<Playable> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(Object.assign(new Error('timeout'), { code: navigator.onLine ? 'busy' : 'offline' })), 20_000); });
  try { return await Promise.race([bridge.music.resolve(t, settings.get().quality), late]); } finally { clearTimeout(timer); }
}
/** The shell puts the reason in a header, where an <audio> cannot read it. */
async function reason(url: string): Promise<MusicErrorCode | null> {
  if (!url.startsWith('cabin://stream/')) return null;
  try { const code = (await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(12_000) })).headers.get('X-Cabin-Error'); return code ? codeOf({ code }) : null; } catch { return navigator.onLine ? 'busy' : 'offline'; }
}

const scenes = new Set<(e: RecordChange) => Promise<void>>();
const clock = createClock(), engine = createEngine(clock);
const deck = createController(player, {
  engine, clock, resolve, reason, emit, prefs: () => settings.get(), online: () => navigator.onLine,
  async open(a: Album) { const { openAlbum } = await import('../library/index.tsx'); return ((await openAlbum(a.id)) ?? (await bridge.music.album(a.id))).tracks ?? []; }, // imported late: the library imports the player
  nothing: () => void import('../library/index.tsx').then((l) => { const a = l.atHand(); if (a) void playAlbum(a); }),
  ritual: (e) => (scenes.size && !document.hidden ? Promise.all([...scenes].map((f) => f(e))).then(() => {}) : null),
});

export function initPlayer(): void {
  const doc = fromDoc(saved<PlayerDoc>('player')); player.set(doc.state); deck.restore(doc.queue, doc.time);
  // The position changes four times a second and is written every quarter of a minute, on pause, and when the window goes away.
  const kept = createStore<{ doc: PlayerDoc }>({ doc: toDoc(player.get(), deck.queue()) }); let at = Date.now();
  const keep = () => { at = Date.now(); kept.set({ doc: toDoc(player.get(), deck.queue()) }); };
  persist(kept, 'player', (s) => s.doc, () => ({}));
  player.subscribe((s, p) => { if (s.queue !== p.queue || s.index !== p.index || s.playing !== p.playing || s.volume !== p.volume || s.muted !== p.muted || s.repeat !== p.repeat || s.shuffle !== p.shuffle || s.from !== p.from || (s.time !== p.time && (!s.playing || Date.now() - at > 15_000))) keep(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); });
  addEventListener('pagehide', () => { deck.leave(); keep(); });

  engine.vinyl(ambience.get().vinyl); ambience.subscribe((s, p) => { if (s.vinyl !== p.vinyl) engine.vinyl(s.vinyl); });
  settings.subscribe((s, p) => { if (s.level !== p.level) deck.regain(); });
  addEventListener('focus', deck.refresh);
  connectSystem(player, { play, pause, next, prev, seek, position }); watchOutputs(pause);
}
/** Put an album on. Opens it first when it came without its tracks. */
export async function playAlbum(album: Album, index = 0): Promise<void> { await deck.playAlbum(album, index); }
export async function playTracks(tracks: Track[], index = 0, from: PlayerState['from'] = null): Promise<void> { await deck.playTracks(tracks, index, from); }
/** Lay an album on the turntable without a sound, when nothing is there. */
export function lay(album: Album): void { if (player.get().queue.length || !album.tracks?.length) return; deck.enqueue(album.tracks, 'end'); player.set({ from: { kind: 'album', id: album.id, title: album.title } }); }
/** `next` keeps the given order right after the current track. With nothing on, the tracks become the queue and wait. */
export function enqueue(tracks: Track[], where: 'next' | 'end'): void { deck.enqueue(tracks, where); }
export function jump(index: number): void { deck.jump(index); }
export function removeAt(index: number): void { deck.removeAt(index); }
export function moveInQueue(from: number, to: number): void { deck.moveInQueue(from, to); }
/** Returns the way back. */
export function clearUpcoming(): () => void { return deck.clearUpcoming(); }
/** Put back sleeves the saved queue came without. */
export function dress(coverOf: (t: Track) => string | undefined): void { deck.dress(coverOf); }
export function toggle(): void { deck.toggle(); }
export function play(): void { deck.play(); }
/** The same, but the song comes up out of silence over so many seconds, counted from its first sound. */
export function playSoftly(seconds: number): void { deck.play(seconds); }
export function pause(): void { deck.pause(); }
export function next(): void { deck.next(); }
export function prev(): void { deck.prev(); }
export function seek(seconds: number): void { deck.seek(seconds); }
/** Exact position in seconds as heard, safe to call every frame. */
export function position(): number { return deck.position(); }
export function setVolume(v: number): void { deck.setVolume(v); }
export function toggleMute(): void { deck.toggleMute(); }
export function cycleRepeat(): void { deck.cycleRepeat(); }
export function toggleShuffle(): void { deck.setShuffle(!player.get().shuffle); }
/** Minutes from now, the end of this track, or never. */
export function setSleep(v: number | 'track' | null): void { deck.setSleep(v); }
/** Read the music's energy, 0…1 each. Always returns the same object: read it, do not keep it. */
export function levels(): Levels { return engine.levels(); }
/**
 * The scene registers itself here. When a different album is put on, the player calls it and starts the sound
 * once the returned promise resolves (the needle has touched). The player never waits longer than 4 s.
 * `signal` is aborted when the listener does something else first; the sound no longer waits then.
 */
export function onRecordChange(fn: (e: RecordChange) => Promise<void>): () => void { scenes.add(fn); return () => { scenes.delete(fn); }; }
