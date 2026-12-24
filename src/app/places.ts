// The rooms in their order, and what is remembered of them.
import type { SceneId } from '../stage/types.ts';

/** In the order of the strip and of the number keys. */
export const SCENES: SceneId[] = ['desk', 'plan', 'shop', 'listen', 'rest', 'brew', 'train', 'roof', 'days'];
/** `last`: the scene somebody was in last, pages lie over it and the next start begins there. `room`: the last one that was not the house itself. */
export interface Been { last: SceneId; room: SceneId }
export const FRESH: Been = { last: 'house', room: 'desk' };
/** Older versions knew other places: what is not a room any more leads to the house. */
export function reviveBeen(d: { last?: unknown; room?: unknown } | null | undefined): Been {
  const known = (v: unknown): v is SceneId => (SCENES as unknown[]).includes(v), last = known(d?.last) ? d.last : 'house';
  return { last, room: known(d?.room) ? d.room : last === 'house' ? FRESH.room : last };
}
