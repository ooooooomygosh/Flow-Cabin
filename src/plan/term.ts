// The two other calendars on a Chinese wall: solar terms and the lunar day.
import { TERMS, termOn } from '../rooms/days/terms.ts';

export interface Term { name: string; /** Number of its picture, public/art/cards/term-NN.webp. */ card: number }

/** The term that begins on this calendar day (counted in Beijing, as almanacs do), or null. The drawers in the attic go by the same days. */
export function termOf(key: string): Term | null { const s = termOn(key); return s.from === key ? { name: TERMS[s.no - 1].name, card: s.no } : null; }

const TENS = ['初', '十', '廿'], DIGITS = ['十', '一', '二', '三', '四', '五', '六', '七', '八', '九']; let moon: Intl.DateTimeFormat | null | undefined;
export function lunarDay(d: number): string { return d === 20 ? '二十' : d === 30 ? '三十' : TENS[Math.floor((d - 1) / 10)] + DIGITS[d % 10]; }
/** 冬月十五. Empty where the system has no lunar calendar. */
export function lunar(key: string): string {
  try {
    moon ??= new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { month: 'long', day: 'numeric' }); const [y, m, d] = key.split('-').map(Number), p = moon.formatToParts(new Date(y, m - 1, d, 12)), month = p.find((x) => x.type === 'month')?.value ?? '', day = Number(p.find((x) => x.type === 'day')?.value);
    return month && day >= 1 && day <= 30 ? month.replace('十一月', '冬月').replace('十二月', '腊月') + lunarDay(day) : '';
  } catch { moon = null; return ''; }
}
