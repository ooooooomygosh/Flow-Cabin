// Where the slip lies, in window pixels: over the middle of the player, and as wide as the open glass (src/app/dock/shape.ts), so that both keep to the same edges. At the desk
// the flip clock stands there, so it lies right of that, before the house left of the door with the cat on its step, and by the fire left of the cat. Its foot is at the same height in every place. Pure.
import { LOW, sideOf } from '../scene/area.ts';
import type { SceneId } from '../stage/types.ts';

/** The first pixel of the desk's painting right of the clock (`CLOCK`: where that begins), the last of the yard's left of the door, and of the hearth's before the paws and whiskers of the cat: with two lines on it the slip is as high as its chin. In a narrow window the slip is shorter, in the smallest once more: there it ends where the face of the cat begins, and in the yard, where the door is nearer still, it is as short as its words allow. */
const FROM = 622, CLOCK = 246, DOOR = 742, CAT = 1024, WIDE = 528, SMALL = 500, LEAST = 478, YARD = 452, SHORT = 280;
/** From the lower edge of the window to the foot of the slip: the glass at rest and the air over it. */
export const FOOT = LOW + 12;
const free = (win: number, beside: boolean | number) => win - sideOf(beside);
export const slipWide = (win: number, beside: boolean | number): number => (win < 1060 ? LEAST : (beside ? free(win, beside) < 900 : win < 1160) ? SMALL : WIDE);
export const slipAt = (m: { k: number; ox: number }, win: number, beside: boolean | number, at: SceneId = 'desk'): { x: number; w: number } => {
  const door = m.ox + DOOR * m.k, wide = slipWide(win, beside), w = at === 'house' ? Math.round(Math.max(YARD, Math.min(wide, door - 12))) : wide, all = free(win, beside), from = at === 'desk' ? m.ox + FROM * m.k : at === 'house' ? door - w : Math.min((all - w) / 2, at === 'rest' ? m.ox + CAT * m.k - w : Infinity); return { x: Math.round(Math.max(12, Math.min(all - w - 12, from))), w };
};
/** Whether the clock on the desk stands in the picture. The camera shows all of it or nothing (src/scene/aim.ts). */
export const clockSeen = (m: { k: number; ox: number }): boolean => m.ox + CLOCK * m.k >= 0;
/** While something runs at the desk the slip is no longer than its words. Where a panel has pushed its place over the clock it takes what is left beside it instead. null: its usual place is free. */
export function runsAt(m: { k: number; ox: number }, win: number, beside: boolean): { x: number; w: number } | null {
  const from = Math.round(m.ox + FROM * m.k), right = free(win, beside) - 12; return clockSeen(m) && slipAt(m, win, beside).x < from && right - from >= SHORT ? { x: from, w: right - from } : null;
}
