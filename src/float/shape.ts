// The two windows that come out of the cabin on their own: a player, and the words of the song on the desktop itself. How large they are and what they look like. Pure; the shell uses it too.
export type Small = 'player' | 'words';
export const SMALLS: readonly Small[] = ['player', 'words'];

/** What the player is made of. */
export type Skin = 'cover' | 'glass' | 'disc' | 'tape' | 'house';
export const SKINS: readonly { id: Skin; name: string }[] = [{ id: 'cover', name: '封面' }, { id: 'glass', name: '玻璃' }, { id: 'disc', name: '唱片' }, { id: 'tape', name: '磁带' }, { id: 'house', name: '小屋' }];
/** How the words lie on the desktop. */
export type Lay = 'line' | 'pair' | 'column' | 'wall' | 'glass';
export const LAYS: readonly { id: Lay; name: string }[] = [{ id: 'line', name: '一行' }, { id: 'pair', name: '两行' }, { id: 'column', name: '竖排' }, { id: 'wall', name: '整面' }, { id: 'glass', name: '玻璃条' }];
export type Dye = 'cream' | 'gold' | 'cover';
export const DYES: readonly { id: Dye; name: string }[] = [{ id: 'cream', name: '奶白' }, { id: 'gold', name: '淡金' }, { id: 'cover', name: '跟着封面' }];

/** At rest it is a cover, 400 by 400. Drawn out it has room for the words, and pushed together it is a strip. In between, whoever pulls at its edge decides. */
export const PLAYER = { width: 400, height: 400, minWidth: 300, minHeight: 84, maxWidth: 640 };
export const LONG = 1000, STRIP = 88;
export type Form = 'strip' | 'card' | 'tall';
/** Under this height there is only room for a row; from this much more than a square on, the words come. */
const LOW = 210, MORE = 120;
export const formOf = (w: number, h: number): Form => (h < LOW ? 'strip' : h > w + MORE ? 'tall' : 'card');

/** How large the window of the words is for a way of lying and a size of the letters: room for two rows, the line below them and the bar. What the hand has drawn, the width of the lines and the length of the wall, stays as it was. */
export const BAR = 46;
export function roomFor(lay: Lay, size: number, was?: { width: number; height: number }): { width: number; height: number } {
  const r = Math.round, wide = was?.width ?? 900; return lay === 'column' ? { width: r(BAR + size * 5.2 + 40), height: was?.height ?? 640 } : lay === 'wall' ? was ?? { width: 480, height: 720 } : { width: was?.width ?? (lay === 'glass' ? 620 : wide), height: r(BAR + (lay === 'glass' ? Math.max(76, size * 2.5 + 26) : size * (lay === 'pair' ? 4.6 : 4.1) + 34)) };
}
export const SIZES = [20, 24, 28, 34, 40, 48, 58, 70] as const;
export const WORDS = { ...roomFor('line', 34), minWidth: 170, minHeight: 110, maxWidth: 1800 };
export const sizeBy = (now: number, d: 1 | -1): number => (d > 0 ? SIZES.find((s) => s > now) : SIZES.findLast((s) => s < now)) ?? now;

export interface Spot { x: number; y: number; width: number; height: number }
export interface Floats {
  /** `long`: how high it was drawn out the last time. `sheet`: what stands in it then. */
  skin: Skin; pinned: boolean; sheet: 'words' | 'next'; long: number;
  lay: Lay; dye: Dye; size: number; /** Presses go through the words to what lies below. */ locked: boolean;
  /** Every way of lying has a place of its own on the desktop. */ spots: Partial<Record<Lay, Spot>>;
}
export const FLOATS: Floats = { skin: 'cover', pinned: true, sheet: 'words', long: LONG, lay: 'line', dye: 'cream', size: 34, locked: false, spots: {} };
const one = <T extends string>(v: unknown, all: readonly { id: T }[], or: T): T => all.find((a) => a.id === v)?.id ?? or;
const spot = (v: unknown): v is Spot => !!v && typeof v === 'object' && (['x', 'y', 'width', 'height'] as const).every((k) => Number.isFinite((v as Spot)[k]));
/** Whatever was saved, by this version or another one, becomes something that can be shown. */
export function reviveFloats(d: Partial<Floats>): Floats {
  const spots: Floats['spots'] = {}; if (d.spots && typeof d.spots === 'object') for (const { id } of LAYS) { const s = (d.spots as Record<string, unknown>)[id]; if (spot(s)) spots[id] = { x: s.x, y: s.y, width: s.width, height: s.height }; }
  return { skin: one(d.skin, SKINS, 'cover'), pinned: d.pinned !== false, sheet: d.sheet === 'next' ? 'next' : 'words', long: Number.isFinite(d.long) ? Math.max(PLAYER.width + MORE + 40, Math.min(3000, d.long!)) : LONG,
    lay: one(d.lay, LAYS, 'line'), dye: one(d.dye, DYES, 'cream'), size: SIZES.find((s) => s === d.size) ?? 34, locked: d.locked === true, spots };
}

/** The record player as it is drawn, in a square of 400: the middle of the record, where the arm turns, how long it is, and between which grooves the needle goes. */
export const DECK = { x: 188, y: 204, r: 172, pivot: { x: 360, y: 50 }, arm: 214, first: 164, last: 70 };
/** Which way the arm points, in degrees, clockwise from the right: over the groove that is `share` of the way in, or beside the record. */
export function armAt(share: number, on: boolean): number {
  const { x, y, pivot: p, arm, first, last } = DECK, d = Math.hypot(p.x - x, p.y - y), r = first + (last - first) * Math.max(0, Math.min(1, share || 0)), off = Math.acos((d * d + arm * arm - r * r) / (2 * d * arm)) * 180 / Math.PI;
  return Math.atan2(y - p.y, x - p.x) * 180 / Math.PI - (on ? off : 53);
}

/** A cassette: the tape goes from the left reel to the right one, and there is always the same length of it. `full` and `empty` are the radii of a reel with all of it and with none. */
export function reels(share: number, full: number, empty: number): [left: number, right: number] {
  const p = Math.max(0, Math.min(1, share || 0)), all = full ** 2 - empty ** 2; return [Math.sqrt(empty ** 2 + all * (1 - p)), Math.sqrt(empty ** 2 + all * p)];
}
/** The tape runs past the head at one speed: the fuller a reel, the slower it turns. Degrees a second, for so many pixels a second. */
export const turnOf = (radius: number, speed: number): number => (speed / Math.max(1, radius)) * 180 / Math.PI;
