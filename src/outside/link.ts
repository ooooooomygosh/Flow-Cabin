// Weather and sound move together. Pure: takes what was and what is, returns what should be.
// Applying it to its own result changes nothing, so the two sides can never chase each other.
import type { SoundId } from '../ambience/index.ts';

export interface Air { rain: number; snow: number; levels: Partial<Record<SoundId, number>> }

/** The window at its wettest with drizzle alone; past this it is a downpour. */
const LIGHT = .6;
/** Full snow asks for this much wind. */
const GUST = .5;
const unit = (v: number) => Math.max(0, Math.min(1, v));
/** Two decimals: what a slider can show, and stable to compare. */
const tidy = (v: number) => Math.round(unit(v) * 100) / 100;

export const rainOnGlass = (rain = 0, storm = 0) => tidy(LIGHT * unit(rain) + unit(storm) * (1 - LIGHT * unit(rain)));
export const rainSounds = (glass: number) => (glass <= LIGHT ? { rain: tidy(glass / LIGHT), storm: 0 } : { rain: 1, storm: tidy((glass - LIGHT) / (1 - LIGHT)) });

/** Rises with its partner. Comes down with it only if the two were already moving together. */
function follow(before: number, after: number, own: number): number {
  if (after > before) return Math.max(own, after);
  return Math.abs(own - before) < .03 ? after : own;
}

export function link(prev: Air, next: Air): Air {
  const was = prev.levels, is = next.levels, levels = { ...is }; let { rain, snow } = next;
  if (rain !== prev.rain) Object.assign(levels, rainSounds(rain));
  else if ((is.rain ?? 0) !== (was.rain ?? 0) || (is.storm ?? 0) !== (was.storm ?? 0)) rain = rainOnGlass(is.rain, is.storm);
  const wind = is.wind ?? 0, gone = was.wind ?? 0;
  if (snow !== prev.snow) levels.wind = tidy(follow(prev.snow * GUST, snow * GUST, wind));
  // A breeze by itself must not bring snow: wind only drives what is falling already.
  else if (wind !== gone && snow > 0) snow = tidy(follow(gone / GUST, wind / GUST, snow));
  const same = (Object.keys(levels) as SoundId[]).every((k) => levels[k] === is[k]);
  return { rain, snow, levels: same ? is : levels };
}
