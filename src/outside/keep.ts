// What is kept of the world outside from one day to the next, and how it comes back. Pure.
import { STYLES, scene, type SceneState } from '../scene/state.ts';
import type { SkyNow } from '../shared/sky.ts';
import type { Levels } from './bed.ts';
import { revivePlace } from './place.ts';
import { isKind } from './weather.ts';

export interface OutsideState {
  /** What was measured last, and where. */
  sky: { at: string; now: SkyNow } | null;
  /** The level a sound comes back to when it is switched on again. */
  last: Levels;
}

const one = <T,>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);
/** What is kept of all this. Before version 2 the hour and the weather were whatever somebody had pinned once, a little snow for most: that is let go. */
export interface Kept extends Pick<SceneState, 'style' | 'lamp' | 'fps' | 'quality' | 'follow' | 'place' | 'hand'> { v: 2 }
export const toKeep = (s: SceneState): Kept => ({ v: 2, style: s.style, lamp: s.lamp, fps: s.fps, quality: s.quality, follow: s.follow, place: s.place, hand: s.hand });
export function reviveScene(d: Partial<Kept>, s: SceneState = scene.get()): Partial<SceneState> {
  const h = d.v === 2 ? d.hand : null, hand = h && typeof h.hour === 'number' && h.hour >= 0 && h.hour <= 24 && isKind(h.kind) ? { hour: h.hour, kind: h.kind } : null, follow = !(d.v === 2 && d.follow === false && hand);
  return { style: one(d.style, STYLES.map((x) => x.id), s.style), lamp: d.lamp !== false, fps: one(d.fps, [30, 60], s.fps), quality: one(d.quality, ['auto', 'high', 'low'], s.quality), follow, place: d.v === 2 ? revivePlace(d.place) : null, hand, hour: follow ? null : hand!.hour, ...(follow ? {} : { kind: hand!.kind }) };
}
export function reviveOutside(d: Partial<OutsideState>): OutsideState {
  const n = d.sky?.now as unknown as Record<string, unknown> | undefined, ok = typeof d.sky?.at === 'string' && !!n && ['at', 'temp', 'code', 'cloud', 'wind', 'wet', 'snow', 'depth'].every((k) => Number.isFinite(n[k])) && (n.at as number) < Date.now() + 3600_000;
  return { sky: ok ? d.sky! : null, last: d.last && typeof d.last === 'object' ? Object.fromEntries(Object.entries(d.last).filter(([, v]) => typeof v === 'number' && v > 0 && v <= 1)) : {} };
}
