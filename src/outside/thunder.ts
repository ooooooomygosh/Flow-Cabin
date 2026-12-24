// Lightning now and then, far away, and its thunder some seconds later. Pure: when the next one comes, and how bright it is while it lasts.
/** Never closer than this, in seconds. */
export const APART = 25;
export interface Bolt { /** Seconds until it flashes, counted from the last one. */ in: number; /** Seconds from the light to the sound. */ late: number; /** How strong, 0…1. The far ones are weaker and rumble later. */ power: number }
export function nextBolt(luck: () => number): Bolt { const far = luck(); return { in: APART + 1 + 50 * luck() ** 1.4, late: 2 + 4 * far, power: Math.round((1 - .55 * far) * 100) / 100 }; }

export const FLASH = 1.15;
/** Brightness `t` seconds after it began: a short one, a brighter one and a long dying away, as clouds light up from inside. Never a third: a whole screen that flickers is no pleasure, and for some people a danger. */
export function flash(t: number, power = 1): number {
  if (t < 0 || t > FLASH) return 0; const beat = (at: number, top: number, sinks: number) => (t < at ? 0 : t < at + .035 ? top * (t - at) / .035 : top * Math.exp(-(t - at - .035) / sinks));
  return power * Math.min(1, beat(0, .5, .10) + beat(.19, .86, .26)) * Math.min(1, (FLASH - t) / .3);
}
