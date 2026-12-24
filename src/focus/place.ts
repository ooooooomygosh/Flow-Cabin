// Where the glass lies in the places one sits in, in window pixels: the row that says what this stretch is for is written on it above the song (src/focus/Slip.tsx), and it is as long as that row needs. At the desk
// the flip clock stands there, so it lies right of that, before the house left of the door with the cat on its step, and by the fire left of the cat. Pure.
import { sideOf } from '../scene/area.ts';
import type { SceneId } from '../stage/types.ts';

/** The first pixel of the desk's painting right of the clock (`CLOCK`: where that begins), the last of the yard's left of the door, and of the hearth's before the paws and whiskers of the cat: the glass is as high as its chin. In a narrow window it is shorter, in the smallest once more: there it ends where the face of the cat begins, and in the yard, where the door is nearer still, it is as short as its words allow. */
const FROM = 622, CLOCK = 246, DOOR = 742, CAT = 1024, WIDE = 528, SMALL = 500, LEAST = 478, YARD = 452;
const free = (win: number, beside: boolean | number) => win - sideOf(beside);
export const slipWide = (win: number, beside: boolean | number): number => (win < 1060 ? LEAST : (beside ? free(win, beside) < 900 : win < 1160) ? SMALL : WIDE);
/** Where a panel leaves too little of the picture for it right of the clock, it is shorter there: it never comes to lie before a clock that counts. */
export const slipAt = (m: { k: number; ox: number }, win: number, beside: boolean | number, at: SceneId = 'desk'): { x: number; w: number } => {
  const door = m.ox + DOOR * m.k, wide = slipWide(win, beside), w = at === 'house' ? Math.round(Math.max(YARD, Math.min(wide, door - 12))) : wide, all = free(win, beside), from = at === 'desk' ? m.ox + FROM * m.k : at === 'house' ? door - w : Math.min((all - w) / 2, at === 'rest' ? m.ox + CAT * m.k - w : Infinity), left = Math.floor(all - 12 - from); if (at === 'desk' && clockSeen(m) && left < w && left >= LEAST) return { x: all - 12 - left, w: left };
  return { x: Math.round(Math.max(12, Math.min(all - w - 12, from))), w };
};
/** Whether the clock on the desk stands in the picture. The camera shows all of it or nothing (src/scene/aim.ts). */
export const clockSeen = (m: { k: number; ox: number }): boolean => m.ox + CLOCK * m.k >= 0;
