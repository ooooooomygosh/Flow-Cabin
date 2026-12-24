// The 24 solar terms: their names, one line of the old calendar for each, and the day on which each begins. No page, tested in node.
import { addDays } from '../../days/model.ts';

export interface Term { /** 1…24, 小寒 first: the order of the year, of the drawers and of the pictures. */ no: number; name: string; /** One of its three pentads, as the old calendar has them. */ says: string; /** Where the eye falls in its picture, 0…1 from the left. */ eye: number }
export const TERMS: Term[] = ([
  ['小寒', '鹊始巢', .2], ['大寒', '水泽腹坚', .7], ['立春', '东风解冻', .74], ['雨水', '草木萌动', .6], ['惊蛰', '桃始华', .85], ['春分', '玄鸟至', .42],
  ['清明', '虹始见', .8], ['谷雨', '萍始生', .66], ['立夏', '蚯蚓出', .62], ['小满', '麦秋至', .75], ['芒种', '螳螂生', .56], ['夏至', '蝉始鸣', .85],
  ['小暑', '温风至', .55], ['大暑', '大雨时行', .8], ['立秋', '凉风至', .82], ['处暑', '禾乃登', .5], ['白露', '玄鸟归', .24], ['秋分', '水始涸', .3],
  ['寒露', '菊有黄华', .8], ['霜降', '草木黄落', .72], ['立冬', '水始冰', .78], ['小雪', '虹藏不见', .6], ['大雪', '荔挺出', .68], ['冬至', '水泉动', .8],
] as [string, string, number][]).map(([name, says, eye], i) => ({ no: i + 1, name, says, eye }));

const sin = (deg: number) => Math.sin(deg * Math.PI / 180), DAY = 864e5, J2000 = 2451545;
/** Apparent longitude of the sun in degrees; T is in Julian centuries of dynamical time from J2000. J. Meeus, Astronomical Algorithms,
 *  2nd ed., ch. 25 (0.01°), with the pull of Venus, Jupiter and the Moon from his Astronomical Formulae for Calculators, ch. 18. The
 *  moments come out within six minutes of his chapter 27 (test/album/terms.test.ts), and a date needs no more. */
export function sunAt(T: number): number {
  const M = 357.52911 + 35999.05029 * T - .0001537 * T * T, t = T + 1; // the corrections count from 1900
  return 280.46646 + 36000.76983 * T + .0003032 * T * T + (1.914602 - .004817 * T) * sin(M) + (.019993 - .000101 * T) * sin(2 * M) + .000289 * sin(3 * M)
    + .00134 * sin(90 + 153.23 + 22518.7541 * t) + .00154 * sin(90 + 216.57 + 45037.5082 * t) + .002 * sin(90 + 312.69 + 32964.3577 * t) + .00179 * sin(350.74 + 445267.1142 * t) + .00178 * sin(231.19 + 20.2 * t)
    - .00569 - .00478 * sin(125.04 - 1934.136 * T);
}
/** The moment (epoch ms) when the sun reaches the longitude of a term. */
export function momentOf(year: number, no: number): number {
  const aim = 285 + 15 * (no - 1); let jd = (Date.UTC(year, 0, 5, 12) + (no - 1) * 15.2184 * DAY) / DAY + 2440587.5;
  for (let i = 0; i < 6; i++) { const off = ((aim - sunAt((jd - J2000) / 36525) + 180) % 360 + 360) % 360 - 180; jd += off / 360 * 365.2422; }
  return (jd - 2440587.5) * DAY - 70_000; // dynamical time runs 70 seconds ahead in these decades
}
const kept = new Map<number, string>();
/** Its first day in the calendar, YYYY-MM-DD. The calendar goes by Beijing time wherever one lives. */
export function startOf(year: number, no: number): string {
  const key = year * 100 + no; let d = kept.get(key); if (!d) kept.set(key, (d = new Date(momentOf(year, no) + 8 * 36e5).toISOString().slice(0, 10))); return d;
}

/** One term of one year. `to` is its last day. */
export interface Span { year: number; no: number; from: string; to: string }
export function spanOf(year: number, no: number): Span { return { year, no, from: startOf(year, no), to: addDays(no === 24 ? startOf(year + 1, 1) : startOf(year, no + 1), -1) }; }
/** The term a day lies in. The first days of January still belong to the 冬至 of the old year. */
export function termOn(day: string): Span { const y = Number(day.slice(0, 4)); for (let no = 24; no > 0; no--) if (startOf(y, no) <= day) return spanOf(y, no); return spanOf(y - 1, 24); }
export function daysOf(s: Span): string[] { const out: string[] = []; for (let d = s.from; d <= s.to; d = addDays(d, 1)) out.push(d); return out; }
/** The years in which this term was lived with the cabin, the latest first. The one that is running now always counts. */
export function lived(no: number, today: string, first: string | null, was: (day: string) => boolean): Span[] {
  const out: Span[] = [], from = Number((first ?? today).slice(0, 4)) - 1;
  for (let y = Number(today.slice(0, 4)); y >= from; y--) { const s = spanOf(y, no); if (s.from > today) continue; if (s.to >= today || (first && s.to >= first && daysOf(s).some(was))) out.push(s); }
  return out;
}
/** 12 月 22 日 到 1 月 4 日 */
export const said = (day: string) => `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`;
