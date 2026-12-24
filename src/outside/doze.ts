// Going to sleep: for half an hour everything stays as it is, and in the last minutes it sinks to nothing. Pure.
export const LONG = 30, SINKS = 6 * 60_000;
/** How much of it all is still there: 1, and towards the end down to 0. */
export function share(from: number, until: number, now: number): number { const sinks = Math.min(SINKS, Math.max(1, (until - from) * .5)), k = Math.max(0, Math.min(1, (until - now) / sinks)); return k * k * (3 - 2 * k); }
export const minutesLeft = (until: number, now: number): number => Math.max(1, Math.ceil((until - now) / 60_000));
