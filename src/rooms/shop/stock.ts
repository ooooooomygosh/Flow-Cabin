// What stands on the shelf: albums and playlists under one roof, what is said about them, and one taken by chance. No React, no page.
import type { Album, Playlist, Track } from '../../shared/types.ts';
import { initials, mosaic, spell, total, type ShelfItem, type ShelfSort } from '../../library/model.ts';
import { seeded } from '../../days/model.ts';

/** One thing that can be taken from the wall. */
export interface Item { key: string; kind: 'album' | 'list'; title: string; by: string; cover?: string; /** Up to four sleeves of a playlist. */ covers?: string[]; album?: ShelfItem; list?: Playlist }

const made = new WeakMap<object, Item>();
const once = (o: object, f: () => Item): Item => { let i = made.get(o); if (!i) made.set(o, (i = f())); return i; };
export const ofAlbum = (a: ShelfItem): Item => once(a, () => ({ key: a.id, kind: 'album', title: a.title, by: a.artists.join(' / '), cover: a.cover, album: a }));
export const ofList = (p: Playlist): Item => once(p, () => ({ key: `list ${p.id}`, kind: 'list', title: p.title, by: '', cover: p.cover, covers: mosaic(p.tracks ?? []), list: p }));
/** The same thing as it is now: a list gets another name and other songs on its own page, a record may have left the disk. null: it is gone. */
export function asNow(i: Item, list: (id: string) => Playlist | undefined, album: (id: string) => ShelfItem | undefined): Item | null {
  if ((i.list ?? i.album)?.source !== 'local') return i; if (i.album) { const a = album(i.key); return a ? ofAlbum(a) : null; }
  const p = list(i.list!.id); return !p ? null : p.title === i.title && p.tracks === i.list!.tracks ? i : ofList(p);
}

/** Width of a line, in letters. */
export const ems = (t: string): number => [...t].reduce((n, c) => n + (c > '\u2e80' ? 1 : .55), 0);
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
/** One of them by chance (0…1), more likely the longer it has not been heard. */
export function lucky<T extends { key: string }>(items: T[], heard: Map<string, number>, chance: number): T | undefined {
  const w = items.map((i) => pull(heard.get(i.key))); let left = chance * w.reduce((a, b) => a + b, 0); for (let n = 0; n < items.length; n++) { left -= w[n]; if (left < 0) return items[n]; } return items.at(-1);
}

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
