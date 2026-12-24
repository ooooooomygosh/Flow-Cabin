// Which windows of the house are lit. Pure.
import type { SceneId } from '../../stage/types.ts';

/** One after another, the way somebody walks through the house in the evening: from the desk, where she sits, down to the kitchen and up to the roof. The carriage behind the house comes last. */
export const WINDOWS: readonly SceneId[] = ['desk', 'rest', 'brew', 'shop', 'listen', 'plan', 'days', 'roof', 'train'];
const OFF = .1, unit = (x: number) => Math.max(0, Math.min(1, x));
/** Nobody works: she is in, the fire is on, and the other rooms are not quite dark. */
const HOME: Partial<Record<SceneId, number>> = { desk: .92, rest: .7, brew: .4 };
/** `k`: how far the stretch is, 0…1. The first window is hers and always lit, the last one comes with the bell. Each takes a moment to come up. */
export function lit(k: number | null): Partial<Record<SceneId, number>> {
  const n = WINDOWS.length - 1; return Object.fromEntries(WINDOWS.map((id, i) => [id, k == null ? HOME[id] ?? .22 : i ? OFF + (1 - OFF) * unit((k * n - i) * 12 + 1) : 1]));
}
/** Somebody comes home: from the train and the roof down to the study, where the last one lights up. */
export function home(k: number): Partial<Record<SceneId, number>> { const n = WINDOWS.length; return Object.fromEntries(WINDOWS.map((id, i) => [id, OFF + (1 - OFF) * unit(k * n - (n - 1 - i))])); }
