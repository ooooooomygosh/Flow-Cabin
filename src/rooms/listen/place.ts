// Where things stand on the wall of the listening room, in window pixels. Pure.
export interface Rect { x: number; y: number; w: number; h: number }
export interface View { k: number; ox: number; oy: number }

/** Painted: the left margin of the wall, the edge of the curtain, the top of the lamp shade, the sleeve (its left edge, and a hand above the board it stands on). */
const LEFT = 64, CURTAIN = 950, SHADE = 386, SLEEVE = [337, 648] as const;
/** The top of the sleeve, and how far to the right it is all that stands in the way of the words. */
const BOARD = 432, TURN = 560;
/** Everything written begins below the strip, in window pixels, whether the strip is there or not. */
export const HEAD = 58;
const SIZE = [1672, 941] as const, FOCUS = [.5, .42] as const;
/** Never closer to the window than this: the time of a pointed line has to fit there. */
const EDGE = 56;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** The same sum as Stage.view: which part of the painting fills `r`. `x`: where it looks, 0…1 of the painting, `near`: how much nearer it is drawn while somebody works. */
export function viewOf(r: Rect, x: number = FOCUS[0], near = 1): View {
  const [w, h] = SIZE, k = Math.max(r.w / w, r.h / h) * 1.012 * near; return { k, ox: clamp(r.x + r.w / 2 - x * w * k, r.x + r.w - w * k, r.x), oy: clamp(r.y + r.h / 2 - FOCUS[1] * h * k, r.y + r.h - h * k, r.y) };
}
/** The wall as it will hang when the picture has come to rest in `r`. `to`: what the camera says of that place, without the step nearer. */
export const restsAt = (r: Rect, to: { k: number; ox: number }, near: number): View => viewOf(r, (r.x + r.w / 2 - to.ox) / to.k / SIZE[0], near);
/** So little is left of the way that one sees no difference in how the wall is used. */
export const close = (a: View, b: View): boolean => Math.abs(a.ox - b.ox) < 6 && Math.abs(a.oy - b.oy) < 6 && Math.abs(a.k - b.k) * CURTAIN < 6;
/** Where the wall ends and the curtain begins. */
export const curtainOf = (v: View): number => v.ox + CURTAIN * v.k;
/** Left edge of everything written on this wall. */
export const leftOf = (v: View): number => Math.max(v.ox + LEFT * v.k, EDGE);
/** The line everything of the lyrics hangs from: `share` of the way between the top of the picture and the lamp. */
export const lineOf = (v: View, top: number, share: number): number => { const t = Math.max(top, v.oy); return t + (v.oy + SHADE * v.k - t) * share; };
export const heightOf = (v: View, top: number): number => Math.max(120, v.oy + SHADE * v.k - Math.max(top, v.oy));
/** Short rows may go on below the shade of the lamp, down to the sleeve: by how much, and how far to the right. */
export const belowOf = (v: View): { by: number; turn: number } => ({ by: (BOARD - SHADE) * v.k, turn: v.ox + TURN * v.k });
/** A line holds at least seven signs, in em with a little air, and no letter is smaller than this. */
const LEAST = 7.1, SMALL = 17, wideOf = (v: View): number => curtainOf(v) - leftOf(v);
/** Size of a sung line. Where a panel leaves little of the wall the letters are smaller, so that a line does not break after three. */
export const sizeAt = (v: View): number => Math.min(clamp(54 * v.k, 27, 76), Math.max(SMALL, wideOf(v) / LEAST));
/** In a small window the settings leave no wall to write on. */
export const holds = (v: View): boolean => wideOf(v) >= LEAST * SMALL;
/** Width of a line in em. */
export function measure(v: View): number {
  const em = Math.max(LEAST, Math.min(18, wideOf(v) / sizeAt(v))); return Math.floor((em - .02) * 4) / 4 + .02; // quarters with a little air: rounding to pixels must not decide about a line break
}
/** Room for the small words between the margin and the sleeve, and where the last of them stands. */
export function besideSleeve(v: View): { w: number; y: number } { return { w: v.ox + SLEEVE[0] * v.k - 24 * Math.min(1, v.k) - leftOf(v), y: v.oy + SLEEVE[1] * v.k }; }

/** The slips on this wall. The songs of the record lie above its sleeve; another version of the words has the wall to itself. */
const FACE = 1016; // where her hair begins: nothing lies over her face
export function songsAt(v: View): { x: number; low: number; w: number; h: number } { const low = v.oy + BOARD * v.k - 6; return { x: leftOf(v), low, w: Math.max(260, Math.min(360, 300 * v.k)), h: Math.max(130, low - HEAD - 2) }; }
export function pickerAt(v: View, area: { w: number; h: number }, low: number): { x: number; y: number; w: number; h: number } { const x = leftOf(v), y = HEAD + 14; /* below the rooms of the word */ return { x, y, w: Math.min(744, area.w - x - 24, v.ox + FACE * v.k - x), h: Math.min(500, area.h - low - y - 12) }; }
