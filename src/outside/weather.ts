// The weather as the paintings, the sounds and the words need it. Pure: takes what the weather service says and returns how it looks outside.
import type { SkyNow } from '../shared/sky.ts';
import type { Place } from './place.ts';

export type Kind = 'clear' | 'cloudy' | 'overcast' | 'fog' | 'drizzle' | 'rain' | 'storm' | 'flurry' | 'snow';
/** How much there is of everything, 0…1 each. */
export interface Air { rain: number; snow: number; cloud: number; fog: number; thunder: number; wind: number; /** Snow on the ground. */ lying: number }
export interface Weather extends Air { kind: Kind; /** °C. null when nobody knows. */ temp: number | null }
export const KINDS: { id: Kind; name: string }[] = [
  { id: 'clear', name: '晴' }, { id: 'cloudy', name: '多云' }, { id: 'overcast', name: '阴' }, { id: 'fog', name: '雾' }, { id: 'drizzle', name: '小雨' }, { id: 'rain', name: '雨' }, { id: 'storm', name: '雷雨' }, { id: 'flurry', name: '小雪' }, { id: 'snow', name: '雪' },
];
export const nameOf = (k: Kind): string => KINDS.find((x) => x.id === k)!.name;
export const AIR: (keyof Air)[] = ['rain', 'snow', 'cloud', 'fog', 'thunder', 'wind', 'lying'];

/** Each kind as it is when one chooses it by hand. */
const USUAL: Record<Kind, Air> = {
  clear: { rain: 0, snow: 0, cloud: 0, fog: 0, thunder: 0, wind: .15, lying: 0 }, cloudy: { rain: 0, snow: 0, cloud: .5, fog: 0, thunder: 0, wind: .22, lying: 0 }, overcast: { rain: 0, snow: 0, cloud: 1, fog: 0, thunder: 0, wind: .2, lying: 0 },
  fog: { rain: 0, snow: 0, cloud: .8, fog: 1, thunder: 0, wind: .06, lying: 0 }, drizzle: { rain: .3, snow: 0, cloud: .9, fog: .12, thunder: 0, wind: .15, lying: 0 }, rain: { rain: .62, snow: 0, cloud: 1, fog: .2, thunder: 0, wind: .28, lying: 0 },
  storm: { rain: .95, snow: 0, cloud: 1, fog: .25, thunder: 1, wind: .6, lying: 0 }, flurry: { rain: 0, snow: .28, cloud: .92, fog: 0, thunder: 0, wind: .12, lying: 1 }, snow: { rain: 0, snow: .62, cloud: .95, fog: .15, thunder: 0, wind: .22, lying: 1 },
};
export const isKind = (v: unknown): v is Kind => typeof v === 'string' && v in USUAL;
export const weatherOf = (kind: Kind, temp: number | null = null): Weather => ({ kind, temp, ...USUAL[kind] });

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), two = (v: number) => Math.round(clamp(v) * 100) / 100;
/** WMO code → kind, and how strong it is within its kind, 0…1. */
export function kindOf(code: number): [Kind, number] {
  if (code <= 1) return ['clear', code]; if (code === 2) return ['cloudy', .5]; if (code === 3) return ['overcast', .5]; if (code === 45 || code === 48) return ['fog', code === 48 ? 1 : .6];
  if (code >= 51 && code <= 57) return ['drizzle', [51, 56].includes(code) ? .2 : code === 53 ? .5 : .8]; if (code === 61 || code === 66 || code === 80) return ['drizzle', 1];
  if (code === 63 || code === 81) return ['rain', .4]; if (code === 65 || code === 67) return ['rain', .8]; if (code === 82) return ['rain', 1];
  if (code === 71 || code === 77 || code === 85) return ['flurry', .5]; if (code === 73) return ['snow', .4]; if (code === 75 || code === 86) return ['snow', .9];
  if (code >= 95) return ['storm', code === 95 ? .5 : 1]; return ['cloudy', .5];
}
/** Below a breath of wind nothing moves, at 55 km/h everything does. */
export const windOf = (kmh: number): number => two(.06 + .94 * clamp(kmh / 55));
export function fromSky(s: SkyNow): Weather {
  const [kind, k] = kindOf(s.code), u = USUAL[kind], falls = kind === 'flurry' || kind === 'snow', wets = u.rain > 0, cover = s.cloud / 100;
  const rain = !wets ? 0 : kind === 'drizzle' ? .2 + .18 * k : kind === 'storm' ? .8 + .2 * k : Math.max(.45 + .5 * k, clamp(s.wet / 14, 0, .95)), snow = !falls ? 0 : kind === 'flurry' ? .2 + .2 * k : Math.max(.45 + .5 * k, clamp(s.snow / 4));
  const cloud = kind === 'clear' ? Math.min(.22, cover * .4) : kind === 'cloudy' ? .35 + .3 * cover : kind === 'overcast' ? .85 + .15 * cover : Math.max(u.cloud, cover * .95);
  // a centimetre on the ground is white; what falls on warm ground whitens the roofs too, for as long as it falls
  return { kind, temp: Math.round(s.temp) || 0, rain: two(rain), snow: two(snow), cloud: two(cloud), fog: two(kind === 'fog' ? .7 + .3 * k : u.fog), thunder: u.thunder, wind: windOf(s.wind), lying: two(Math.max(s.depth / .02, falls ? 1 : 0)) };
}

export const FRESH = 6 * 3600_000;
/** What a thermometer usually says there at this time of the year, by latitude alone. */
export function usual(at: number, p: Pick<Place, 'lat'>): number {
  const year = Math.cos(((at / 864e5 - 15) / 365.2425) * 2 * Math.PI) * (p.lat >= 0 ? 1 : -1), far = Math.abs(p.lat); return 27 - .45 * Math.max(0, far - 10) - year * far * .2; // year: 1 in deep winter, -1 at the height of summer
}
/** Snow that lay there yesterday still lies there. */
const LIES = 48 * 3600_000;
/** Nobody has been able to ask for hours: weather that is likely at this time of the year, and no temperature that would pretend to be known. `last`: the last answer from the same place. Of that only the ground is still good. */
export function bySeason(at: number, p: Pick<Place, 'lat'>, last?: SkyNow | null): Weather { const t = usual(at, p), w = t < -6.5 ? { ...weatherOf('cloudy'), lying: 1 } : weatherOf(t > 17 ? 'clear' : 'cloudy'); return last && at - last.at < LIES ? { ...w, lying: fromSky(last).lying } : w; }

/** In words: 多云, and the wind when one hears it. */
export function inWords(w: Pick<Weather, 'kind' | 'wind'>): string { const n = nameOf(w.kind); return w.kind === 'storm' || w.wind < .55 ? n : w.wind > .82 ? `${n}，风很大` : `${n}，有风`; }

/** Weather never jumps. It goes from what it was to what it will be in `sec` seconds, slowly at both ends. */
export interface Turn { from: Air; to: Air; at: number; sec: number }
export const SLOW = 30, BY_HAND = 3;
const airOf = (w: Air): Air => ({ rain: w.rain, snow: w.snow, cloud: w.cloud, fog: w.fog, thunder: w.thunder, wind: w.wind, lying: w.lying });
export const same = (a: Air, b: Air): boolean => AIR.every((k) => Math.abs(a[k] - b[k]) < .004);
export const turnTo = (now: Air, to: Air, at: number, sec: number): Turn => ({ from: airOf(now), to: airOf(to), at, sec });
export function during(t: Turn, at: number): Air { const u = t.sec > 0 ? clamp((at - t.at) / 1000 / t.sec) : 1, k = u * u * (3 - 2 * u), out = { ...t.to }; if (u < 1) for (const a of AIR) out[a] = Math.round((t.from[a] + (t.to[a] - t.from[a]) * k) * 1000) / 1000; return out; }
export const over = (t: Turn, at: number): boolean => at - t.at >= t.sec * 1000;

/** Whether the lamps are lit by day. Two thresholds here as well. */
export const isGrey = (w: Pick<Air, 'cloud' | 'fog'>, was: boolean): boolean => Math.max(w.cloud, w.fog) > (was ? .58 : .66);
/** White or green paintings. Between the two thresholds it stays as it is, or a few flakes would repaint the world twice in a minute. */
export const isWhite = (w: Pick<Air, 'snow' | 'lying'>, was: boolean): boolean => (was ? w.lying > .3 || w.snow > .04 : w.lying > .6 || (w.snow > .12 && w.lying > .3));
