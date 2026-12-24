// What a day is and how it is kept. No page, no canvas, no clock of its own: tested in node.
import { recordId } from '../shared/loose.ts';
import type { Track } from '../shared/types.ts';

export interface Play { at: number; sec: number; track: Track; tint: string }
export interface FocusSpan {
  at: number; sec: number; note: string; planned: number | null; finished: boolean;
  /** Stretches between pauses as [epoch ms, seconds]. Missing when there was no pause. */
  parts?: [number, number][];
}
export interface Day { key: string; plays: Play[]; focus: FocusSpan[]; note?: string }

/** A day begins at four in the morning, so a late night belongs to the evening before. */
export const DAY_START = 4;
/** Shorter plays and sessions are not kept. Seconds. */
export const PLAY_FROM = 20, FOCUS_FROM = 60;
export const PLAIN = '#8a7a5f';

const two = (n: number) => String(n).padStart(2, '0');
export const keyOf = (y: number, m: number, d: number) => { const t = new Date(y, m, d, 12); return `${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())}`; };
/** The day a moment belongs to. */
export function dayOf(t: number): string { const d = new Date(t); return keyOf(d.getFullYear(), d.getMonth(), d.getDate() - (d.getHours() < DAY_START ? 1 : 0)); }
const split = (key: string) => key.split('-').map(Number) as [number, number, number];
/** First and last moment of a day. 23 or 25 hours apart when the clocks change. */
export function bounds(key: string): [number, number] { const [y, m, d] = split(key); return [new Date(y, m - 1, d, DAY_START).getTime(), new Date(y, m - 1, d + 1, DAY_START).getTime()]; }
export function addDays(key: string, n: number): string { const [y, m, d] = split(key); return keyOf(y, m - 1, d + n); }
export const monthOf = (key: string) => key.slice(0, 7);
export function addMonths(month: string, n: number): string { const [y, m] = split(month); const t = new Date(y, m - 1 + n, 1, 12); return `${t.getFullYear()}-${two(t.getMonth() + 1)}`; }
export function daysIn(month: string): string[] { const [y, m] = split(month); return Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => `${month}-${two(i + 1)}`); }
/** Empty places before the first of the month in a week that begins on Monday. */
export function leading(month: string): number { const [y, m] = split(month); return (new Date(y, m - 1, 1).getDay() + 6) % 7; }
/** 0…1 around the record. */
export function place(key: string, t: number): number { const [a, b] = bounds(key); return (t - a) / (b - a); }

// ---- the saved document --------------------------------------------------------------------------------------------
/** One month. Each track is written once however often it was played. */
export interface MonthDoc { v: 1; tracks: Record<string, Track & { tint?: string }>; days: Record<string, DayDoc> }
export interface DayDoc { p: [at: number, sec: number, id: string][]; f: FocusSpan[] }
export const emptyMonth = (): MonthDoc => ({ v: 1, tracks: {}, days: {} });

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** Reads whatever was saved and keeps every part that makes sense, so one bad entry never costs a month. */
export function readMonth(doc: unknown): MonthDoc {
  const o = obj(doc), out = emptyMonth();
  for (const [id, t] of Object.entries(obj(o.tracks))) { const x = obj(t); if (typeof x.title === 'string') out.tracks[id] = { ...(x as unknown as Track), id, artists: Array.isArray(x.artists) ? x.artists.filter((a): a is string => typeof a === 'string') : [] }; }
  for (const [key, d] of Object.entries(obj(o.days))) {
    if (!/^\d{4}-\d\d-\d\d$/.test(key)) continue;
    const x = obj(d), p = (Array.isArray(x.p) ? x.p : []).filter((e): e is DayDoc['p'][number] => Array.isArray(e) && num(e[0]) && num(e[1]) && e[1] > 0 && typeof e[2] === 'string' && e[2] in out.tracks);
    const f = (Array.isArray(x.f) ? x.f : []).filter((e): e is FocusSpan => num(obj(e).at) && num(obj(e).sec) && obj(e).sec as number > 0).map((e): FocusSpan => ({ at: e.at, sec: e.sec, note: typeof e.note === 'string' ? e.note : '', planned: num(e.planned) ? e.planned : null, finished: Boolean(e.finished), ...(Array.isArray(e.parts) && e.parts.length > 1 ? { parts: e.parts.filter((q) => Array.isArray(q) && num(q[0]) && num(q[1])) } : {}) }));
    if (p.length || f.length) out.days[key] = { p, f };
  }
  return out;
}

/** Only what is needed to show the song and to play it again. */
export function slim(t: Track): Track {
  const o: Track = { id: t.id, source: t.source, title: t.title, artists: t.artists };
  for (const k of ['album', 'albumId', 'cover', 'duration', 'gain', 'albumGain', 'peak', 'url', 'ref'] as const) if (t[k] != null) (o as unknown as Record<string, unknown>)[k] = t[k];
  return o;
}
const withDay = (doc: MonthDoc, key: string, fn: (d: DayDoc) => DayDoc): MonthDoc => {
  const d = fn(doc.days[key] ?? { p: [], f: [] }), days = { ...doc.days };
  if (d.p.length || d.f.length) days[key] = d; else delete days[key];
  return { ...doc, days };
};
/** Writes a play, or replaces the one that began at the same moment (a song still sounding is written more than once). */
export function putPlay(doc: MonthDoc, at: number, sec: number, track: Track, tint?: string): MonthDoc {
  const had = doc.tracks[track.id], kept = tint ?? had?.tint, rest = (d: DayDoc) => d.p.filter((e) => e[0] !== at || e[2] !== track.id);
  if (sec < PLAY_FROM) return withDay(doc, dayOf(at), (d) => ({ ...d, p: rest(d) }));
  const next = { ...doc, tracks: { ...doc.tracks, [track.id]: { ...slim(track), ...(kept ? { tint: kept } : {}) } } };
  return withDay(next, dayOf(at), (d) => ({ ...d, p: [...rest(d), [at, Math.round(sec), track.id] as DayDoc['p'][number]].sort((a, b) => a[0] - b[0]) }));
}
export function putFocus(doc: MonthDoc, s: FocusSpan): MonthDoc {
  if (s.sec < FOCUS_FROM) return doc;
  const { parts, ...rest } = s, span: FocusSpan = parts && parts.length > 1 ? { ...rest, parts } : rest;
  return withDay(doc, dayOf(s.at), (d) => ({ ...d, f: [...d.f.filter((e) => e.at !== s.at), span].sort((a, b) => a.at - b.at) }));
}
/** Days that play this song are renewed too, since they are painted from its colour. */
export function setTint(doc: MonthDoc, id: string, tint: string): MonthDoc {
  const t = doc.tracks[id]; if (!t || t.tint === tint) return doc;
  return { ...doc, tracks: { ...doc.tracks, [id]: { ...t, tint } }, days: Object.fromEntries(Object.entries(doc.days).map(([k, d]) => [k, d.p.some((e) => e[2] === id) ? { ...d } : d])) };
}
/** Drops tracks no day mentions any more. */
export function tidy(doc: MonthDoc): MonthDoc {
  const used = new Set(Object.values(doc.days).flatMap((d) => d.p.map((e) => e[2]))), ids = Object.keys(doc.tracks);
  return ids.every((i) => used.has(i)) ? doc : { ...doc, tracks: Object.fromEntries(ids.filter((i) => used.has(i)).map((i) => [i, doc.tracks[i]])) };
}
export function dayFrom(doc: MonthDoc | undefined, key: string): Day {
  const d = doc?.days[key]; if (!doc || !d) return { key, plays: [], focus: [] };
  return { key, plays: d.p.map(([at, sec, id]) => { const { tint, ...track } = doc.tracks[id]; return { at, sec, track, tint: tint ?? PLAIN }; }), focus: d.f };
}

// ---- reading a day -------------------------------------------------------------------------------------------------
export interface Heard { key: string; id?: string; title: string; artists: string[]; cover?: string; tint: string; sec: number; plays: Play[] }
/** Songs gathered under their album, the longest heard first. Songs without an album stand alone. */
export function byAlbum(plays: Play[]): Heard[] {
  const m = new Map<string, Heard>();
  for (const p of plays) {
    const t = p.track, key = recordId(t) ?? (t.album ? `${t.album}\n${t.artists[0] ?? ''}` : t.id); let h = m.get(key);
    if (!h) m.set(key, (h = { key, id: t.albumId, title: t.album ?? t.title, artists: t.artists, cover: t.cover, tint: p.tint, sec: 0, plays: [] }));
    h.sec += p.sec; h.plays.push(p); h.cover ??= t.cover;
  }
  return [...m.values()].sort((a, b) => b.sec - a.sec);
}
const total = (a: { sec: number }[]) => a.reduce((s, x) => s + x.sec, 0);
/** Seconds of music and of focus. */
export const sums = (d: Day) => ({ heard: total(d.plays), focus: total(d.focus) });
export const isBlank = (d: Day) => !d.plays.length && !d.focus.length;

/** How many rows of sleeves lie with the list of what was done: all of them if both fit into `room`, otherwise two, or one in a low window. `row` is the height of a row. */
export function sleeveRows(sleeves: number, cols: number, row: number, sessions: number, room: number): number {
  const all = Math.ceil(sleeves / cols), rest = 106 + sessions * 40; // two headings and a line for every session
  if (!sessions || rest + all * row <= room) return all;
  return Math.min(all, Math.max(room < 474 ? 1 : 2, Math.floor((room - rest - 40) / row)));
}

/** Several plays of one song in a row become one; everything else is played again in the order of the day. */
export function replay(plays: Play[], from = 0): { tracks: Track[]; index: number } {
  const tracks: Track[] = []; let index = 0;
  plays.forEach((p, i) => { if (tracks.at(-1)?.id !== p.track.id) tracks.push(p.track); if (i === from) index = tracks.length - 1; });
  return { tracks, index };
}

/** One or two sentences about a month or a year, only from what is there. Empty when nothing is. */
export interface Summary { top?: Heard; albums: Heard[]; heard: number; focus: number; sessions: number }
export function summary(days: Day[]): Summary { const plays = days.flatMap((d) => d.plays), focus = days.flatMap((d) => d.focus), albums = byAlbum(plays); return { top: albums[0], albums, heard: total(plays), focus: total(focus), sessions: focus.length }; }

// ---- where things lie on the record --------------------------------------------------------------------------------
export interface Arc { kind: 'play' | 'focus'; /** Index into day.plays or day.focus. */ i: number; a: number; b: number }
/** Every song and every focus stretch as part of the ring, 0…1 from the top. What runs past four is cut there. */
export function arcs(day: Day): Arc[] {
  const [start, end] = bounds(day.key), len = end - start, out: Arc[] = [];
  const add = (kind: Arc['kind'], i: number, at: number, sec: number) => { const a = Math.max(0, (at - start) / len), b = Math.min(1, (at + sec * 1000 - start) / len); if (b > a && a < 1) out.push({ kind, i, a, b }); };
  day.plays.forEach((p, i) => add('play', i, p.at, p.sec));
  day.focus.forEach((f, i) => { for (const [at, sec] of f.parts ?? [[f.at, f.sec]]) add('focus', i, at, sec); });
  return out;
}
/** Which arc lies under a point. x and y are -1…1 from the centre, `turn` is how far the record has turned in radians. */
export function hit(list: Arc[], x: number, y: number, turn: number, g: { songs: [number, number]; gold: [number, number] }): Arc | null {
  const r = Math.hypot(x, y), kind = r >= (g.songs[1] + g.gold[0]) / 2 && r <= g.gold[1] + .03 ? 'focus' : r >= g.songs[0] - .02 && r < (g.songs[1] + g.gold[0]) / 2 ? 'play' : null; if (!kind) return null;
  const at = (((Math.atan2(x, -y) - turn) / (Math.PI * 2)) % 1 + 1) % 1; let best: Arc | null = null, near = .0035; // about five minutes of grace
  for (const c of list) { if (c.kind !== kind) continue; const d = at < c.a ? c.a - at : at > c.b ? at - c.b : 0; if (d < near) { near = d; best = c; if (!d) break; } }
  return best;
}
/** A steady stream of numbers from a track id, so a song always cuts the same groove. */
export function seeded(id: string): () => number { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }
