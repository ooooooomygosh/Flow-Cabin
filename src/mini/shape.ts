// How the little window on the desktop is laid out: animals that sit on a card. Pure; the shell uses it too, for the size of the window.
export type Size = 's' | 'm' | 'l';
export type Who = 'cat' | 'dog' | 'both';
export const ROOM = .12, GROUND = .89; // of a drawing's cell: free height above it for jumping, and where the paws stand
const SIDE: Record<Size, number> = { s: 160, m: 212, l: 276 }, CARD = { w: 332, h: 92 }, EDGE = 16; // the edge keeps the shadow of the card
export interface Shape { w: number; h: number; side: number; /** Left edge of every canvas. */ at: number[]; ground: number; card: { x: number; y: number; w: number; h: number } }
export function shapeOf(size: Size, who: Who): Shape {
  const side = SIDE[size], w = CARD.w + EDGE * 2, ground = Math.round((ROOM + GROUND) * side), y = ground - 6, mids = who === 'both' ? [.5 - side * .27 / w, .5 + side * .27 / w] : [.6];
  return { w, h: y + CARD.h + EDGE, side, at: mids.map((m) => Math.round(w * m - side / 2)), ground, card: { x: EDGE, y, ...CARD } };
}
export const SMALLEST = shapeOf('s', 'cat'), LARGEST = shapeOf('l', 'cat'), USUAL = shapeOf('m', 'cat');
/** How much of the window lies below the floor when the card stands on it, and when the paws do. The same for every size. */
export const UNDER = { card: 10, paws: USUAL.h - USUAL.ground - 2 };

/** Where the window goes when it is let go: it drops to the lower edge of the screen when that is near, and never disappears under it.
 *  `foot`: what touches the ground, from the top of the window. */
export function landing(y: number, foot: number, floor: number, near = 150): number { const gap = floor - (y + foot); return gap < near ? floor - foot : y; }
/** Milliseconds a fall takes. */
export const fallTime = (px: number): number => Math.round(Math.sqrt(Math.max(0, px)) * 21);

export interface Pets { who: Who; size: Size; /** The card with the song, its words and the time. Off: only the animals. */ card: boolean }
export const PETS: Pets = { who: 'cat', size: 'm', card: true };
export function revivePets(d: Partial<Pets>): Pets { return { who: d.who === 'dog' || d.who === 'both' ? d.who : 'cat', size: d.size === 's' || d.size === 'l' ? d.size : 'm', card: d.card !== false }; }
