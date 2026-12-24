// The saved form of the player: what was on, in which order, and the second it stopped at.
import type { Track } from '../shared/types.ts';
import type { PlayerState, Repeat } from './index.ts';
import { EMPTY, pack, unpack, type Queue } from './queue.ts';

export interface PlayerDoc { queue: Track[]; index: number; home: number[] | null; time: number; volume: number; muted: boolean; repeat: Repeat; shuffle: boolean; from: PlayerState['from'] }

/** Only what is needed to show and play the track again. Pictures that live in memory cannot be saved, and a refusal is not worth it: tomorrow the song may play. */
export function slim(t: Track): Track {
  const { id, source, title, artists, album, albumId, cover, duration, no, disc, year, gain, albumGain, peak, url } = t, { why: _, ...ref } = t.ref ?? {};
  const keep = (u: string | undefined) => (u && !u.startsWith('blob:') && u.length < 4000 ? u : undefined);
  const s: Track = { id, source, title, artists, album, albumId, cover: keep(cover), duration, no, disc, year, gain, albumGain, peak, url: keep(url), ref: t.ref && ref };
  for (const k of Object.keys(s) as (keyof Track)[]) if (s[k] === undefined) delete s[k];
  return s;
}
const cache = new WeakMap<Track, Track>();
const slimOnce = (t: Track) => { let s = cache.get(t); if (!s) cache.set(t, (s = slim(t))); return s; };

export function toDoc(s: PlayerState, q: Queue): PlayerDoc {
  const p = pack(q);
  return { queue: p.tracks.map(slimOnce), index: p.index, home: p.home ?? null, time: Math.round(s.time * 100) / 100, volume: s.volume, muted: s.muted, repeat: s.repeat, shuffle: s.shuffle, from: s.from };
}
const usable = (t: unknown): t is Track => { const x = t as Track | null; return !!x && typeof x === 'object' && typeof x.id === 'string' && typeof x.title === 'string' && Array.isArray(x.artists) && typeof x.source === 'string'; };
/** Reads any document without trusting it: a damaged one costs the queue, never the start of the app. */
export function fromDoc(doc: unknown): { queue: Queue; time: number; state: Partial<PlayerState> } {
  const d = (doc && typeof doc === 'object' ? doc : {}) as Partial<Record<keyof PlayerDoc, unknown>>, num = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or);
  const all = Array.isArray(d.queue) ? d.queue : [], tracks = all.filter(usable), whole = tracks.length === all.length, at = Math.trunc(num(d.index, 0, Math.max(0, all.length - 1), 0));
  const index = whole ? at : Math.max(0, tracks.indexOf(all[at] as Track));
  const queue = tracks.length ? unpack(tracks.map(slimOnce), index, whole && d.shuffle === true ? d.home : null) : EMPTY, f = d.from as PlayerState['from'] | undefined;
  return {
    queue, time: tracks.length ? num(d.time, 0, tracks[queue.index].duration ?? 1e6, 0) : 0,
    state: {
      volume: num(d.volume, 0, 1, 0.8), muted: d.muted === true, repeat: d.repeat === 'off' || d.repeat === 'one' ? d.repeat : 'all', shuffle: d.shuffle === true && (queue.home !== null || !tracks.length),
      from: tracks.length && f && typeof f === 'object' && typeof f.title === 'string' && ['album', 'playlist', 'tracks', 'day'].includes(f.kind) ? { kind: f.kind, title: f.title, ...(typeof f.id === 'string' ? { id: f.id } : {}) } : null,
    },
  };
}
