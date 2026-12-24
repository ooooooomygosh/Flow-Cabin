// How the little window on the desktop is laid out: animals that sit on a card. Pure; the shell uses it too, for the size of the window.
export type Size = 's' | 'm' | 'l';
export type Who = 'cat' | 'dog' | 'both';
export const ROOM = .12, GROUND = .89; // of a drawing's cell: free height above it for jumping, and where the paws stand
const SIDE: Record<Size, number> = { s: 160, m: 212, l: 276 }, CARD = { w: 332, h: 92 }, EDGE = 16, LEFT = 36; // the edge keeps the shadow of the card, whose middle lies a little to the left of one animal alone
export interface Shape { w: number; h: number; side: number; /** Left edge of every canvas. */ at: number[]; ground: number; card: { x: number; y: number; w: number; h: number } }
/** They stand in the middle. On both sides there is room for the whole card, which moves along under them where the screen ends. */
export function shapeOf(size: Size, who: Who): Shape {
  const side = SIDE[size], mid = CARD.w + EDGE, ground = Math.round((ROOM + GROUND) * side), y = ground - 6, mids = who === 'both' ? [-LEFT - side * .27, -LEFT + side * .27] : [0];
  return { w: mid * 2, h: y + CARD.h + EDGE, side, at: mids.map((m) => Math.round(mid + m - side / 2)), ground, card: { x: mid - LEFT - CARD.w / 2, y, ...CARD } };
}
export const SMALLEST = shapeOf('s', 'cat'), LARGEST = shapeOf('l', 'cat'), USUAL = shapeOf('m', 'cat');
/** How much of the window lies below the floor when the card stands on it, and when the paws do. The same for every size. */
export const UNDER = { card: 10, paws: USUAL.h - USUAL.ground - 2 };
/** How far the card has to move to lie on the screen, as near to its edges as to the floor. `x`: where the window begins, `from` and `to`: the screen. */
export const leanOf = ({ card }: Shape, x: number, from: number, to: number): number => { const gap = EDGE - UNDER.card, l = x + card.x; return Math.max(from + gap - l, Math.min(0, to - gap - l - card.w)); };

/** Takes place `i` of `n`. Answers how to leave it again, which does nothing once somebody else has it. */
export function seat<T>(all: (T | null)[], who: T, i: number, n: number): () => void { all[i] = who; all.length = n; return () => { if (all[i] === who) all[i] = null; }; }

/** Where the window goes when it is let go: it drops to the lower edge of the screen when that is near, and never disappears under it.
 *  `foot`: what touches the ground, from the top of the window. */
export function landing(y: number, foot: number, floor: number, near = 150): number { const gap = floor - (y + foot); return gap < near ? floor - foot : y; }
/** Milliseconds a fall takes. */
export const fallTime = (px: number): number => Math.round(Math.sqrt(Math.max(0, px)) * 21);

export interface Pets { who: Who; size: Size; /** The card with the song, its words and the time. Off: only the animals. */ card: boolean; /** They type along when somebody types anywhere on the computer. */ typeAlong: boolean;
  /** How many keys were pressed today: a number, never which ones. */ typed: { day: string; n: number } | null; /** It has introduced itself. */ met: boolean }
export const PETS: Pets = { who: 'cat', size: 'm', card: true, typeAlong: true, typed: null, met: false };
export function revivePets(d: Partial<Pets>): Pets { return { who: d.who === 'dog' || d.who === 'both' ? d.who : 'cat', size: d.size === 's' || d.size === 'l' ? d.size : 'm', card: d.card !== false, typeAlong: d.typeAlong !== false, typed: d.typed && typeof d.typed.day === 'string' && Number.isFinite(d.typed.n) ? { day: d.typed.day, n: d.typed.n } : null, met: d.met === true }; }
