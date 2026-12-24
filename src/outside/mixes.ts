// A saved evening: hour, weather and sounds under one name.
import type { SoundId } from '../ambience/index.ts';

export interface Moment { /** null follows the clock. */ hour: number | null; rain: number; snow: number; levels: Partial<Record<SoundId, number>> }
export interface Mix extends Moment { id: string; name: string }
export const MOST = 6;

export const STARTERS: Mix[] = [
  { id: 'm1', name: '雪天炉火', hour: null, rain: 0, snow: .6, levels: { wind: .3, fire: .6 } },
  { id: 'm2', name: '雨夜', hour: 22, rain: .45, snow: 0, levels: { rain: .75, fire: .2 } },
  { id: 'm3', name: '听海', hour: 17.5, rain: 0, snow: 0, levels: { waves: .6, wind: .15 } },
  { id: 'm4', name: '清早', hour: 8, rain: 0, snow: .1, levels: { birds: .5, wind: .05 } },
];
const heard = (l: Moment['levels']) => Object.fromEntries(Object.entries(l).filter(([, v]) => v > 0).map(([k, v]) => [k, Math.round(v * 100) / 100])) as Moment['levels'];
export const snapshot = (m: Moment): Moment => ({ hour: m.hour, rain: m.rain, snow: m.snow, levels: heard(m.levels) });

const near = (a = 0, b = 0) => Math.abs(a - b) < .015;
/** Is this exactly what is outside right now? */
export function isOn(m: Moment, now: Moment): boolean {
  if ((m.hour == null) !== (now.hour == null) || !near(m.hour ?? 0, now.hour ?? 0) || !near(m.rain, now.rain) || !near(m.snow, now.snow)) return false;
  const keys = new Set([...Object.keys(m.levels), ...Object.keys(now.levels)]) as Set<SoundId>; return [...keys].every((k) => near(m.levels[k], now.levels[k]));
}
export const partOfDay = (h: number) => (h < 5 ? '深夜' : h < 8 ? '清晨' : h < 11.5 ? '上午' : h < 13.5 ? '中午' : h < 17 ? '下午' : h < 19.5 ? '傍晚' : '夜里');
export const NAMES: Partial<Record<SoundId, string>> = { waves: '海浪', train: '列车', birds: '鸟鸣', crickets: '夜虫', cafe: '咖啡馆', fire: '炉火' };
/** The things on the mantelpiece and the fire, the loudest first. */
export const loudest = (l: Moment['levels']): string[] => (Object.keys(NAMES) as SoundId[]).filter((k) => (l[k] ?? 0) > .02).sort((a, b) => l[b]! - l[a]!).map((k) => NAMES[k]!);
/** What it is like by the fire, in a few words: 下着雨 · 炉火. */
export function inWords(m: Pick<Moment, 'rain' | 'snow' | 'levels'>): string {
  const sky = m.rain > .05 && m.snow > .05 ? '雨夹着雪' : m.rain > .6 ? '下着大雨' : m.rain > .05 ? '下着雨' : m.snow > .6 ? '下着大雪' : m.snow > .05 ? '下着雪' : (m.levels.wind ?? 0) > .3 ? '起风了' : '';
  return [sky, ...loudest(m.levels).slice(0, 2)].filter(Boolean).join(' · ');
}
/** A first name for a new mix, so it can be saved without typing. */
export function nameFor(m: Moment, hour: number, taken: string[]): string {
  const part = partOfDay(m.hour ?? hour), what = m.rain > .6 ? '大雨' : m.rain > .05 ? '小雨' : m.snow > .4 ? '大雪' : m.snow > .05 ? '小雪' : loudest(m.levels)[0] ?? '安静', base = part + what;
  if (!taken.includes(base)) return base; for (let i = 2; ; i++) if (!taken.includes(`${base} ${i}`)) return `${base} ${i}`;
}
/** Saved documents may be old or damaged: keep what still makes sense. */
export function revive(list: unknown): Mix[] | null {
  if (!Array.isArray(list)) return null;
  const n = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d);
  return list.filter((m) => m && typeof m === 'object' && typeof m.name === 'string').slice(0, MOST).map((m, i) => ({ id: typeof m.id === 'string' ? m.id : `r${i}`, name: m.name.slice(0, 12), hour: typeof m.hour === 'number' ? Math.max(0, Math.min(24, m.hour)) : null, rain: n(m.rain), snow: n(m.snow), levels: heard(m.levels && typeof m.levels === 'object' ? m.levels : {}) }));
}
