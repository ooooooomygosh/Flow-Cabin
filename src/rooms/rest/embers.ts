// The fire as numbers: how high it burns for a sound level and what a fresh log adds. Pure.
export interface Log { at: number; /** Which of the places on the pile. */ place: number }
export const BURNS = 48_000, FALL = 520, PLACES = 3;

/** A quiet fire. It burns whether one hears it or not; the sound only makes it higher. */
export const LOW = .42;
/** `kept`: how much of the fire itself is still there, 1 fresh … 0 gone out. */
export const height = (level: number, kept = 1): number => { const k = Math.max(0, Math.min(1, kept)); return LOW * k ** .6 + .68 * Math.min(1, Math.max(0, level)) * (.25 + .75 * k); };
/** What a stretch of work leaves of the fire. `k`: how far it is, null while nobody works. The last of it are low flames over the embers, not a dark hearth. */
export const left = (k: number | null): number => (k == null ? 1 : 1 - .82 * Math.max(0, Math.min(1, k)) ** 1.3);
/** Coming in, one finds it catching: from embers to its height in this time. */
export const CATCH = 1600;
export const caught = (ms: number): number => { const k = Math.max(0, Math.min(1, ms / CATCH)); return k * k * (3 - 2 * k); };
/** A fire that went out is lit again the next time somebody comes by after this long. */
export const NIGHT = 6 * 3600_000;
export const covered = (at: number | null, now: number): boolean => at != null && now - at < NIGHT;
/** A log helps most when it has just caught and is forgotten when it is burnt. */
export const heat = (l: Log, now: number): number => { const t = now - l.at - FALL; return t <= 0 ? 0 : t >= BURNS ? 0 : Math.min(1, t / 900) * (1 - t / BURNS) ** .6; };
export const fuller = (logs: readonly Log[], now: number): number => Math.min(.46, logs.reduce((a, l) => a + heat(l, now) * .27, 0));
/** The embers a log throws up when it lands. */
export const burst = (logs: readonly Log[], now: number): number => logs.reduce((a, l) => { const t = now - l.at - FALL; return Math.max(a, t < 0 || t > 2600 ? 0 : 1 - t / 2600); }, 0);
/** One more on the pile. The oldest makes room. */
export function lay(logs: readonly Log[], now: number): Log[] {
  const live = logs.filter((l) => now - l.at < BURNS + FALL).slice(-(PLACES - 1)), free = [0, 1, 2].find((p) => !live.some((l) => l.place === p)) ?? 0; return [...live, { at: now, place: free }];
}
