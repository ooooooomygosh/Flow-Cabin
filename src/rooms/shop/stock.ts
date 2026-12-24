// What stands in the shop: albums and playlists under one roof, searching among them, and the record of the evening. No React, no page.
import type { Album, Playlist, Track } from '../../shared/types.ts';
import { albumFields, initials, matcher, mosaic, spell, total, trackFields, type ShelfItem, type ShelfSort } from '../../library/model.ts';
import { seeded } from '../../days/model.ts';

/** One thing that can be taken from the wall. */
export interface Item { key: string; kind: 'album' | 'list'; title: string; by: string; cover?: string; /** Up to four sleeves of a playlist. */ covers?: string[]; album?: ShelfItem; list?: Playlist }

const made = new WeakMap<object, Item>();
const once = (o: object, f: () => Item): Item => { let i = made.get(o); if (!i) made.set(o, (i = f())); return i; };
export const ofAlbum = (a: ShelfItem): Item => once(a, () => ({ key: a.id, kind: 'album', title: a.title, by: a.artists.join(' / '), cover: a.cover, album: a }));
export const ofList = (p: Playlist): Item => once(p, () => ({ key: `list ${p.id}`, kind: 'list', title: p.title, by: '', cover: p.cover, covers: mosaic(p.tracks ?? []), list: p }));

const fieldsOf = (i: Item) => (i.album ? albumFields(i.album) : () => [i.title]);
/** Does the record itself answer to these words? */
export const named = (i: Item, q: string): boolean => matcher(q)(i, fieldsOf(i));
/** The first song that answers to them, -1 when none does. */
export function songAt(tracks: Track[] | undefined, q: string): number { if (!tracks || !q.trim()) return -1; const hit = matcher(q); return tracks.findIndex((t) => hit(t, trackFields(t))); }
/** Records that answer themselves come first, then the ones with a song that does. */
export function sift(items: Item[], q: string, songs: (i: Item) => Track[] | undefined = () => undefined): Item[] {
  if (!q.trim()) return items; const hit = matcher(q), self: Item[] = [], inside: Item[] = [];
  for (const i of items) if (hit(i, fieldsOf(i))) self.push(i); else if (songs(i)?.some((t) => hit(t, trackFields(t)))) inside.push(i);
  return [...self, ...inside];
}
/** A song found somewhere else stands on the wall as the album it is from. */
export const homeOf = (t: Track): Album | null => (t.albumId && t.album ? { id: t.albumId, source: t.source, title: t.album, artists: t.artists, cover: t.cover, year: t.year } : null);
/** One from each source in turn, every album once. */
export function weave(lists: Album[][]): Album[] { const out: Album[] = [], ids = new Set<string>(); for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) { const a = l[i]; if (a && !ids.has(a.id)) { ids.add(a.id); out.push(a); } } return out; }

/** 2021 · 8 首 · 47 分钟, as far as it is known. */
export function facts(i: Item, tracks?: Track[]): string {
  const n = tracks?.length ?? (i.album ?? i.list)?.trackCount ?? 0, sec = tracks ? total(tracks) : 0;
  return [i.album?.year || null, n ? `${n} 首` : null, sec > 0 ? spell(sec) : null].filter(Boolean).join(' · ');
}

/** Days since each album was last heard, before today. `days` runs from yesterday backwards. */
export function lastHeard(days: Iterable<Iterable<string | undefined>>): Map<string, number> { const out = new Map<string, number>(); let n = 0; for (const d of days) { n++; for (const id of d) if (id && !out.has(id)) out.set(id, n); } return out; }
const pull = (ago: number | undefined): number => (ago == null ? 1.8 : ago < 7 ? .12 : ago < 30 ? .6 : 1 + Math.min(ago, 240) / 80);
/** One record for the evening. The day decides, records that have not been heard for long come first. It stays the same all day, whatever is played. */
export function tonight<T extends { id: string }>(albums: T[], heard: Map<string, number>, day: string): T | undefined {
  let best: T | undefined, top = -Infinity; for (const a of albums) { const r = seeded(`${day} ${a.id}`); r(); const k = Math.log(Math.max(1e-9, r())) / pull(heard.get(a.id)); if (k > top) { top = k; best = a; } } return best;
}
/** Another one out of the crate, never the one already in her hands. */
export function draw<T>(items: T[], not: T | null, chance: number): T | undefined { const rest = items.filter((i) => i !== not); return rest[Math.min(rest.length - 1, Math.floor(chance * rest.length))]; }

/** The same small tilt for the same record: sleeves are set down by hand. Degrees. */
export function tilt(key: string): number { const r = seeded(key); r(); return Math.round((r() - .5) * 18) / 10; }

const HUES: [number, string][] = [[22, '红'], [58, '橙'], [104, '黄'], [168, '绿'], [218, '青'], [282, '蓝'], [330, '紫'], [361, '红']];
/** What is written on the divider before a record: by whom it is, its year, its colour, or when it came to the shelf. */
export function divider(a: ShelfItem, sort: ShelfSort, now: number, tone?: { hue: number | null }): string {
  if (sort === 'artist') return initials(a.artists[0] ?? '')[0]?.toUpperCase() ?? '无名';
  if (sort === 'year') return a.year ? String(a.year) : '年份不详';
  if (sort === 'colour') return !tone ? '还没看' : tone.hue == null ? '灰' : HUES.find(([h]) => tone.hue! < h)![1];
  if (!a.at) return '更早'; const d = new Date(a.at), n = new Date(now), y = n.getFullYear() - d.getFullYear(); return y > 1 ? `${d.getFullYear()} 年` : `${y ? '去年 ' : ''}${d.getMonth() + 1} 月`;
}
