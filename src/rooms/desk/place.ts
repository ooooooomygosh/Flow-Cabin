// Where the slip lies on the desk, in window pixels: right of the flip clock, and as wide as the open glass of the player under it (src/app/dock/shape.ts), so that both keep to the same edges. Pure.
import { PANEL } from '../../scene/area.ts';

/** The first pixel of the painting right of the clock, and the row its middle lies on. In a narrow window it is shorter, in the smallest once more: it ends where the face of the cat begins. */
export const FROM = 622, LOW = 884; const WIDE = 528, SMALL = 500, LEAST = 478;
const free = (win: number, beside: boolean) => win - (beside ? PANEL : 0);
export const slipWide = (win: number, beside: boolean): number => (win < 1060 ? LEAST : (beside ? free(win, true) < 900 : win < 1160) ? SMALL : WIDE);
export const slipAt = (m: { k: number; ox: number }, win: number, beside: boolean): { x: number; w: number } => { const w = slipWide(win, beside); return { x: Math.max(12, Math.min(free(win, beside) - w - 12, Math.round(m.ox + FROM * m.k))), w }; };
