// Where the stars stand over the roof. No page, no canvas, no clock: tested in node. Every place is in pixels of the painting.
import { addDays, dayOf, seeded, type Day } from '../../days/model.ts';
import { edges, scaleIn, type Framed } from '../../scene/aim.ts';
import { UNDER, area } from '../../scene/area.ts';

export type P = [x: number, y: number];
export interface Field { l: number; t: number; r: number; /** Window pixels for one of the painting, with the controls shown. */ k: number }
/** The part of the painting the canvas of the stars covers, from its upper left corner. It lies on the page, over the glass of the player: it has to end above it. */
export const AREA: P = [1490, 580];
const PIC: P = [1672, 941], clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** What has to stay whole in the picture when a panel is open, as in scene.json: her face and the cat. */
const ROOF: Framed = { size: PIC, focus: [.5, .5], face: [1147, 1340], pets: [[1306, 1571]] };
/** The part of the painted sky one can count on in a window of this size: below the words of the strip, whether they are there or not, so nothing moves when they leave. */
export function fieldOf(w: number, h: number, beside = false): Field {
  const a = area(w, h, beside, 'roof'), k = scaleIn(PIC, a.w, a.h), [l, r] = edges(ROOF, a.w, a.h), t = (PIC[1] - a.h / k) / 2 + (UNDER - a.y) / k;
  return { l: Math.round(Math.max(l, 40) + 16), t: Math.round(Math.max(t, 14) + 16), r: Math.round(Math.min(r, EDGE + 40) - 40), k };
}
/** Her hair begins a little to the right of this. */
const EDGE = 1082;
/** The lower edge of the free sky: over the church, along the telescope, over the bench. */
const FLOOR: P[] = [[0, 440], [250, 446], [305, 430], [360, 446], [500, 430], [545, 326], [592, 304], [645, 330], [755, 402], [840, 430], [900, 446], [1010, 440], [1090, 380]];
export function floorAt(x: number): number { const i = FLOOR.findIndex((p) => p[0] >= x); if (i < 1) return i ? FLOOR.at(-1)![1] : FLOOR[0][1]; const [a, b] = [FLOOR[i - 1], FLOOR[i]]; return mix(a[1], b[1], (x - a[0]) / (b[0] - a[0])); }
export const toSky = (f: Field, [u, v]: P): P => { const x = mix(f.l, f.r, u); return [x, mix(f.t, floorAt(x), v)]; };

/** The n-th place, 0…1 each way. Whichever numbers follow one another, their places keep apart and never form a row, and a number keeps its place for good. */
export const placeOf = (n: number): P => { const w = (x: number) => x - Math.floor(x); return [w(.5 + n * .7548776662466927), w(.5 + n * .5698402909980532)]; };

/** A finished stretch of work stays in the sky for so many days, and so many of one day have a place of their own. */
export const DAYS = 35, OF_A_DAY = 4;
export interface Star { key: string; at: number; day: string; sec: number; note: string; /** Its number for `placeOf`. */ n: number }
export function starsOf(days: Day[], now: number): Star[] {
  const from = addDays(dayOf(now), 1 - DAYS); return days.filter((d) => d.key >= from).flatMap((d) => { const n = Math.round(Date.parse(d.key) / 864e5) * OF_A_DAY; return d.focus.filter((x) => x.finished).slice(-OF_A_DAY).map((x) => ({ key: `s${x.at}`, at: x.at, day: d.key, sec: x.sec, note: x.note.trim(), n: n + d.focus.filter((y) => y.finished).indexOf(x) % OF_A_DAY })); });
}
/** An hour makes a large star, a quarter of one a small one. */
export const radius = (sec: number): number => 2.9 + 1.7 * clamp((sec / 60 - 10) / 60);

/** So many come out one after another while somebody works, whatever the length: the last one with the bell. */
export const TONIGHT = 24;
/** How far each of them is out after this share of the time, 0…1. */
export const comes = (i: number, progress: number): number => clamp((progress * TONIGHT - i) / 1);
/** Their places, away from the ones that stay. */
export function tonight(f: Field, taken: P[], apart = 30): P[] {
  const out: P[] = []; for (let n = 0; out.length < TONIGHT && n < 400; n++) { const p = toSky(f, placeOf(1000 + n)); if (n >= 200 || taken.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) >= apart)) out.push(p); } return out;
}

/** The dust of the sky, always the same: one loose band, like the milky way. */
export function dust(n: number): { x: number; y: number; r: number; a: number }[] {
  const w = seeded('dust over the roof'); return Array.from({ length: n }, () => { const x = w(), h = (w() + w() + w() + w() - 2) / 2; return { x: x * AREA[0], y: 200 + 96 * Math.sin(Math.PI * 1.7 * x + .7) + h * 190, r: .9 + .8 * w(), a: .3 + .4 * w() }; });
}
/** The bright ones come out first in the evening. `b`: how bright, 0…1. */
export const seen = (b: number, dark: number): number => (dark >= 1 ? 1 : dark <= 0 ? 0 : clamp((dark - (1 - b) * .72) / .3) * (.35 + .55 * dark));
