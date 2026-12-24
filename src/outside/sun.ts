// Where the sun stands, from the usual formulas of the American weather service (good to a minute between the polar circles), and the light
// the paintings take from it. No page, no clock of its own: tested in node against printed tables.
import type { Light } from '../stage/types.ts';
import { momentOf, type Place } from './place.ts';

type Spot = Pick<Place, 'lat' | 'lon'>;
const MIN = 60_000, HOUR = 3600_000, DAY = 24 * HOUR, RAD = Math.PI / 180, sin = (d: number) => Math.sin(d * RAD), cos = (d: number) => Math.cos(d * RAD), clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** How far north of the equator the sun stands, in degrees, and how many minutes the sundial is ahead of the clock. */
function solar(at: number): { decl: number; ahead: number } {
  const T = (at / DAY + 2440587.5 - 2451545) / 36525, L = 280.46646 + T * (36000.76983 + T * .0003032), M = 357.52911 + T * (35999.05029 - T * .0001537), e = .016708634 - T * (.000042037 + T * .0000001267);
  const C = sin(M) * (1.914602 - T * (.004817 + T * .000014)) + sin(2 * M) * (.019993 - T * .000101) + sin(3 * M) * .000289, node = 125.04 - 1934.136 * T, long = L + C - .00569 - .00478 * sin(node), tilt = 23 + (26 + (21.448 - T * (46.815 + T * (.00059 - T * .001813))) / 60) / 60 + .00256 * cos(node);
  const y = Math.tan(tilt / 2 * RAD) ** 2; return { decl: Math.asin(sin(tilt) * sin(long)) / RAD, ahead: 4 / RAD * (y * sin(2 * L) - 2 * e * sin(M) + 4 * e * y * sin(M) * cos(2 * L) - .5 * y * y * sin(4 * L) - 1.25 * e * e * sin(2 * M)) };
}
/** Height of the middle of the sun over the horizon, in degrees. */
export function heightOf(at: number, p: Spot): number { const { decl, ahead } = solar(at), turn = ((at % DAY) / MIN + ahead + 4 * p.lon) / 4 - 180; return Math.asin(clamp(sin(p.lat) * sin(decl) + cos(p.lat) * cos(decl) * cos(turn), -1, 1)) / RAD; }

export interface Day {
  noon: number;
  /** Epoch ms. null where it does not rise, or does not set, on this day. */
  rise: number | null; set: number | null;
  /** First and last light (6° below the horizon). null where it does not get dark, or not light. */
  dawn: number | null; dusk: number | null;
  /** The sun can be seen at noon. */
  up: boolean;
}
/** Its upper edge on the horizon, bent up by the air. */ const EDGE = -.833, CIVIL = -6;
const days = new Map<string, Day>();
/** The day there to which a moment belongs, by the clocks of the place. */
export function dayAt(at: number, p: Place): Day {
  const twelve = momentOf(p.zone, at, 12), key = `${p.lat} ${p.lon} ${twelve}`, had = days.get(key); if (had) return had;
  let noon = Math.floor(twelve / DAY) * DAY + DAY / 2 - p.lon * 4 * MIN; for (let i = 0; i < 2; i++) noon = Math.floor(twelve / DAY) * DAY + DAY / 2 - (p.lon * 4 + solar(noon).ahead) * MIN; noon += Math.round((twelve - noon) / DAY) * DAY; // the one nearest to twelve o'clock
  const cross = (deg: number, side: -1 | 1): number | null => {
    let t = noon; for (let i = 0; i < 4; i++) { const { decl, ahead } = solar(t), c = (sin(deg) - sin(p.lat) * sin(decl)) / (cos(p.lat) * cos(decl)); if (!(Math.abs(c) <= 1)) return null; t = noon + side * Math.acos(c) / RAD * 4 * MIN - (ahead - solar(noon).ahead) * MIN; } return t;
  };
  const out: Day = { noon, rise: cross(EDGE, -1), set: cross(EDGE, 1), dawn: cross(CIVIL, -1), dusk: cross(CIVIL, 1), up: heightOf(noon, p) > EDGE }; if (days.size > 24) days.clear(); days.set(key, out); return out;
}

/** Minutes of evening light in the paintings round sunrise and sunset where twilight lasts 28 minutes. Where it takes longer they last longer, in the far north all night or all day. */
const BEFORE_RISE = 35, AFTER_RISE = 35, BEFORE_SET = 60, AFTER_SET = 30, USUAL = 28, LONGEST = 2.2;
export function lightOn(at: number, p: Place): Light {
  let day = false; for (const d of [dayAt(at, p), dayAt(at - DAY, p), dayAt(at + DAY, p)]) {
    if (d.rise == null || d.set == null) continue; const k = (d.dawn == null ? LONGEST : clamp((d.rise - d.dawn) / MIN / USUAL, .7, LONGEST)) * MIN;
    if ((at >= d.rise - BEFORE_RISE * k && at < d.rise + AFTER_RISE * k) || (at >= d.set - BEFORE_SET * k && at < d.set + AFTER_SET * k)) return 'dusk'; day ||= at >= d.rise && at < d.set;
  }
  if (day) return 'day'; const h = heightOf(at, p); return h > 8 ? 'day' : h > CIVIL ? 'dusk' : 'night'; // white nights, the midnight sun, and the noon of a polar night
}
/** The low sun of a day that is no evening yet, 0…1: everything it touches is a little warmer. */
export const goldAt = (at: number, p: Spot): number => { const h = heightOf(at, p); return h <= 0 ? 0 : clamp((21 - h) / 11); };
/** The age of the moon as a share of its month: 0 new, .25 half and growing, .5 full. Good to a few hours, and the eye sees days. */
export const moonAt = (at: number): number => { const m = (at - 947182440000) / DAY / 29.530588853; return m - Math.floor(m); };
