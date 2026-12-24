// The lantern as numbers: how far it has caught, how far the paper is warm, how much smoke hangs over it. Pure. Milliseconds.
export const CATCHES = 240, WARMS = 600, SMOKES = 700, SINKS = 260;
const unit = (x: number) => Math.max(0, Math.min(1, x)), soft = (x: number) => { const k = unit(x); return k * k * (3 - 2 * k); };
export interface Wick { /** The flame, 0 none … 1 as painted, and how blue it still is. */ flame: number; blue: number; /** The paper, from the foot upwards. */ warm: number; /** A thread over the lid, 0…1 of its time, null when there is none. */ smoke: number | null }
/** `ms` since it was lit or put out. */
export function wick(lit: boolean, ms: number): Wick {
  if (lit) return { flame: soft(ms / CATCHES), blue: 1 - soft((ms - 90) / (CATCHES + 60)), warm: soft((ms - CATCHES) / WARMS), smoke: null };
  return { flame: 1 - soft(ms / 90), blue: 0, warm: 1 - soft(ms / SINKS), smoke: ms > 60 && ms < 60 + SMOKES ? (ms - 60) / SMOKES : null };
}
export const settled = (lit: boolean, ms: number): boolean => ms > (lit ? CATCHES + WARMS : 60 + SMOKES);
