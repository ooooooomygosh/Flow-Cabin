// What a place sounds like by itself. Pure: where one is, what hour and weather it is there, and out come the levels of the sounds, 0…1 each, as a slider shows them.
// Everything lies well under the music. In a pause between two songs one notices where one sits, and that is all it is for.
import type { SoundId } from '../ambience/index.ts';
import type { Light, SceneId } from '../stage/types.ts';
import type { Air } from './weather.ts';

export type Levels = Partial<Record<SoundId, number>>;
export interface Around { room: SceneId; light: Light; /** The sun is coming up or has not been up for long. */ early: boolean; /** A night on which one could sit outside without a coat. */ warm: boolean; air: Air }

/** The window at its wettest with drizzle alone; past this it is a downpour. */
const LIGHT = .6;
const unit = (v: number) => Math.max(0, Math.min(1, v)), tidy = (v: number) => Math.round(unit(v) * 100) / 100;
/** One word, two recordings: light rain, and from a certain strength on a heavy one with it. */
export const rainSounds = (rain: number): { rain: number; storm: number } => (rain <= LIGHT ? { rain: tidy(rain / LIGHT), storm: 0 } : { rain: 1, storm: tidy((rain - LIGHT) / (1 - LIGHT)) });
export const rainHeard = (rain = 0, storm = 0): number => tidy(LIGHT * unit(rain) + unit(storm) * (1 - LIGHT * unit(rain)));

/** Under the open sky. */
export const isOpen = (r: SceneId): boolean => r === 'roof' || r === 'house';
/** What the place has of its own, whatever the weather. */
const OWN: Partial<Record<SceneId, Levels>> = { rest: { fire: .55 }, train: { train: .46 }, brew: { cafe: .3 } };
/** How much the window lets through of what is above this many hertz: nothing. In the open there is no window. */
export const muffle = (r: SceneId): number => (isOpen(r) ? 18_000 : r === 'train' ? 1500 : r === 'rest' || r === 'brew' ? 2400 : 1700);

export function bedOf(a: Around): Levels {
  const out: Levels = { ...OWN[a.room] }, open = isOpen(a.room), { rain, wind, snow } = a.air, dry = rain < .05, far = a.light === 'day' ? 1 : .9;
  if (rain > .02) { const r = rainSounds(rain); out.rain = r.rain * .62; if (r.storm) out.storm = r.storm * .60; }
  // One hears wind when it blows, and out there a breath of it always
  const blows = Math.max(0, (wind - .3) / .7) * .62, breath = open ? (a.room === 'roof' ? .24 : .22) + wind * .18 : snow > .2 ? .10 : 0; if (Math.max(blows, breath) > .02) out.wind = Math.max(blows, breath);
  if (open && dry && a.light !== 'day' && a.warm && !a.early) out.crickets = (a.light === 'night' ? .40 : .24) * far;
  if (open && dry && a.early && a.light !== 'night' && snow < .05) out.birds = a.room === 'roof' ? .34 : .28;
  return Object.fromEntries((Object.entries(out) as [SoundId, number][]).map(([k, v]) => [k, tidy(v)]).filter(([, v]) => (v as number) > 0)) as Levels;
}
/** The sounds somebody has set by hand win, also when they were set to nothing. Everything else is what the place has by itself. */
export function together(auto: Levels, hand: Levels, share = 1): Levels {
  const out: Levels = {}; for (const id of new Set([...Object.keys(auto), ...Object.keys(hand)]) as Set<SoundId>) { const v = Math.round(unit(hand[id] ?? auto[id] ?? 0) * share * 1000) / 1000; if (v >= .004) out[id] = v; } return out;
}
