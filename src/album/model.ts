// What lies in the album and in which order. No page, no camera: tested in node.
import { addDays, dayOf } from '../days/model.ts';
import { recordId } from '../shared/loose.ts';
import type { SceneId } from '../stage/types.ts';

/** A photo the listener took. The picture itself is kept beside it (keep.ts). */
export interface Photo { id: string; at: number; room: SceneId; /** What was sounding. */ song?: { title: string; artist: string }; /** Written by the listener; '' shows the song or the room. */ text: string }
/** 可颂, caught in the act. `no` is the picture, `at` tells two prints of it apart. `gone`: taken out of the album, and it does not come back. */
export interface Moment { no: number; at: number; text?: string; gone?: true }
export type Shot = ({ kind: 'photo' } & Photo) | { kind: 'cat'; id: string; at: number; no: number; /** Which of its two lines. */ line: 0 | 1; text: string };

export const LONGEST = 40;
/** Pages hold four prints. */
export const PER = 4;

/** What a friend would write under them, and the rooms they were caught in. The second line is for when a picture comes back. `snow`: it lies outside in the picture, or the garden is green in it. */
export const CATS: { room: SceneId; snow?: boolean; says: [string, string] }[] = [
  { room: 'desk', snow: true, says: ['伸手去够你的杯子', '杯子早就空了，它还在够'] }, { room: 'desk', snow: true, says: ['躺在本子上，叫也叫不走', '本子刚翻开，它就躺下了'] }, { room: 'desk', snow: true, says: ['扒着窗户看雪，看了好久', '窗外有动静，它先看见的'] }, { room: 'plan', says: ['想把墙上的纸揭下来', '纸角翘起来了，是它干的'] },
  { room: 'shop', says: ['钻进唱片箱，假装自己是一张', '找了半天，原来在唱片箱里'] }, { room: 'shop', says: ['你挑唱片，它在灯下睡着了', '还没挑好，它已经睡了一觉'] }, { room: 'listen', says: ['想按住转着的唱片', '唱片转一圈，它的头也转一圈'] }, { room: 'listen', says: ['挨着你睡着了', '一首歌没放完就睡着了'] },
  { room: 'rest', snow: false, says: ['炉子前最暖的地方是它的', '烤得暖烘烘的，摸上去发烫'] }, { room: 'brew', snow: true, says: ['凑过去闻了闻点心', '点心少了一角，它不承认'] }, { room: 'train', snow: true, says: ['看山往后跑，看呆了', '过了隧道，它还趴在窗边'] }, { room: 'roof', snow: true, says: ['坐在栏杆上看别人家的灯', '对面又亮了一盏，它盯着看'] },
  { room: 'days', says: ['抽屉里暖和，它先占了', '抽屉关不上，里面有它'] }, { room: 'days', says: ['睡在相册上，今天翻不成了', '相册又给它当了枕头'] },
];

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const when = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
const words = (v: unknown) => (typeof v === 'string' ? v.slice(0, LONGEST) : '');
/** Reads one photo as it was kept. null when it makes no sense. */
export function readPhoto(v: unknown): Photo | null {
  const o = obj(v), s = obj(o.song); if (typeof o.id !== 'string' || !o.id || !when(o.at) || typeof o.room !== 'string') return null;
  return { id: o.id, at: o.at, room: o.room as SceneId, text: words(o.text), ...(typeof s.title === 'string' && s.title ? { song: { title: s.title, artist: typeof s.artist === 'string' ? s.artist : '' } } : {}) };
}
/** The saved list of moments: every picture once a day, whatever the file says. */
export function readMoments(v: unknown): Moment[] {
  const seen = new Set<string>(), out: Moment[] = [];
  for (const e of Array.isArray(v) ? v : []) { const o = obj(e), no = o.no as number; if (!Number.isInteger(no) || no < 1 || no > CATS.length || !when(o.at)) continue; const key = `${no} ${dayOf(o.at)}`; if (seen.has(key)) continue; seen.add(key); out.push({ no, at: o.at, ...(words(o.text) ? { text: words(o.text) } : {}), ...(o.gone ? { gone: true as const } : {}) }); }
  return out;
}

/** A number from 0 to 1 that stays the same all day. */
const luck = (day: string): number => { let h = 2166136261; for (const c of `cat ${day}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); return ((h ^ (h >>> 13)) >>> 0) / 2 ** 32; };
/** Which moment turns up now, if any: one a day at most. The first three come at once, later ones about every third day. Each picture once, and rather one from the
 *  room one is in; when all have been there, one may come back after sixty days. `r` is 0…1.
 *  `white`: snow lies now. A picture with another season in its window waits for it. */
export function pick(had: Moment[], room: SceneId, now: number, r: number, lucky = luck(dayOf(now)) < .35, white?: boolean): number | null {
  const today = dayOf(now); if (had.some((m) => dayOf(m.at) === today) || (had.length >= 3 && !lucky)) return null; const long = addDays(today, -60);
  const all = CATS.map((c, i) => ({ no: i + 1, room: c.room, snow: c.snow })).filter((c) => white == null || c.snow == null || c.snow === white), fresh = all.filter((c) => !had.some((m) => m.no === c.no)), left = fresh.length ? fresh : all.filter((c) => had.every((m) => m.no !== c.no || (!m.gone && dayOf(m.at) <= long))), here = left.filter((c) => c.room === room), from = here.length ? here : left;
  return from.length ? from[Math.min(from.length - 1, Math.floor(r * from.length))].no : null;
}
export const catId = (m: Moment): string => `cat-${m.no}-${m.at.toString(36)}`;
/** The evening a print belongs to: until four in the morning it is still yesterday, as in the diary. */
export const yearOf = (at: number): number => Number(dayOf(at).slice(0, 4));
/** One book for each year, the latest first. The year that is running always has one. */
export const years = (list: Shot[], now = Date.now()): number[] => [...new Set([yearOf(now), ...list.map((s) => yearOf(s.at))])].sort((a, b) => b - a);
/** Everything in the album, the newest first. */
export function shots(photos: Photo[], cats: Moment[]): Shot[] {
  return [...photos.map((p): Shot => ({ kind: 'photo', ...p })), ...cats.filter((m) => !m.gone).map((m): Shot => { const n = cats.filter((x) => x.no === m.no && x.at < m.at).length; return { kind: 'cat', id: catId(m), at: m.at, no: m.no, line: n % 2 ? 1 : 0, text: m.text ?? '' }; })].sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));
}
/** The first page belongs to the diary, the prints begin on the second. Always an even number of pages. */
export function pages(list: Shot[]): Shot[][] { const out: Shot[][] = [[]]; for (let i = 0; i < list.length; i += PER) out.push(list.slice(i, i + PER)); if (out.length % 2) out.push([]); return out; }
/** On which pair of pages a print lies. */
export const spreadOf = (index: number): number => Math.floor((Math.floor(index / PER) + 1) / 2);

/** The line on a print when nothing was written on it. */
export function lineOf(s: Shot, roomName: string): string { return s.text || (s.kind === 'cat' ? CATS[s.no - 1].says[s.line] : s.song ? `听着《${s.song.title}》` : `在${roomName}`); }
/** The small line below, the day as the diary has it. The year only when it is not this one. */
export function dateOf(at: number, now = Date.now()): string { const [y, m, d] = dayOf(at).split('-').map(Number); return `${y === yearOf(now) ? '' : `${y} 年 `}${m} 月 ${d} 日`; }
/** The time beside it. In the small hours it says so, for the date is still the evening's. */
export function clockOf(at: number): string { const d = new Date(at), h = d.getHours(); return `${h < 4 ? '夜里 ' : ''}${h}:${String(d.getMinutes()).padStart(2, '0')}`; }
/** Prints lie a little askew, each always in the same way. Degrees. */
export function askew(id: string): number { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 9973; return ((h % 29) / 28 - .5) * 3; }

/** Has the whole record been heard? `done` are the songs that ran to their end since it was put on. */
export function wholeRecord(done: ReadonlySet<string>, queue: { id: string; albumId?: string }[], last: { id: string; albumId?: string }): boolean {
  if (!recordId(last)) return false; const own = queue.filter((t) => t.albumId === last.albumId); return own.length >= 3 && own.every((t) => done.has(t.id));
}
