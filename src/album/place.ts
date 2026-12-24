// Where things held up in front of the painting have room, in window pixels. The girl's face and the cat stay free.
import { ATTIC, aim } from '../scene/aim.ts';
import { HIGH, TOP, area } from '../scene/area.ts';
export interface Sight { /** Picture → window: x' = ox + x·k. */ k: number; ox: number; oy: number; /** The part of the window the picture fills. */ x: number; y: number; w: number; h: number }
export interface Rect { x: number; y: number; w: number; h: number }
const W = 1672, H = 941;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Where the picture lies once it has come to rest, and what of it the controls leave free, with the glass of the player open (the same sum as Stage.view, looking where src/scene/camera.ts looks). */
export function sight(w: number, h: number, beside: boolean): Sight {
  const a = area(w, h, beside, 'days'), k = Math.max(a.w / W, a.h / H) * 1.012, [fx, fy] = aim(ATTIC, a.w, a.h);
  return { k, ox: clamp(a.w / 2 - W * k * fx, a.w - W * k, 0), oy: clamp(a.y + a.h / 2 - H * k * fy, a.y + a.h - H * k, a.y), x: 0, y: TOP, w: a.w, h: h - TOP - HIGH };
}
/** A picture of this shape in a white border, as large as the place to the left of her allows. Where that is too narrow, beside a panel in a small window, it lies below her chin like the open book. `foot` is the writing strip, `under` what stands below the card. */
export function heldAt(s: Sight, shape: number, o: { most: number; edge: number; foot: number; under: number }): Rect & { pic: { w: number; h: number } } {
  const left = 24, low = s.ox + 1080 * s.k < left + 420, right = low ? s.ox + 1396 * s.k - 6 : Math.max(left + 420, s.ox + 990 * s.k), top = low ? s.oy + 384 * s.k : s.y, all = Math.min(right, s.w - 24) - left, roomW = all - Math.max(0, all - 520) * .18, roomH = s.y + s.h - top - (low ? 20 : 48) - o.under;
  const pw = Math.floor(Math.min(o.most, roomW - 2 * o.edge, (roomH - o.edge - o.foot) * shape)), ph = Math.round(pw / shape), w = pw + 2 * o.edge, h = ph + o.edge + o.foot;
  return { w, h, x: Math.round(left + (all - w) / 2), y: Math.round(top + (s.y + s.h - top - o.under - h) / 2), pic: { w: pw, h: ph } };
}
/** The open album: below her chin and left of the cat, so that she looks down at it. The glass of the player has room to open under it. */
export function bookAt(s: Sight): Rect {
  const left = 16, right = Math.min(s.w - 16, s.ox + 1396 * s.k - 6), top = Math.max(s.y + 16, s.oy + 384 * s.k), low = s.y + s.h - 10, h = Math.round(low - top), w = Math.round(Math.min(right - left, h * 2.7));
  return { w, h, x: Math.round(left + (right - left - w) / 2), y: Math.round(top) };
}
/** How wide a photo can be so that two by two prints fit on a page. */
export function printOn(page: { w: number; h: number }, o: { padX: number; padY: number; gap: number; edge: number; foot: number }): number {
  return Math.floor(Math.max(80, Math.min((page.w - 2 * o.padX - o.gap) / 2 - 2 * o.edge, ((page.h - 2 * o.padY - o.gap) / 2 - o.edge - o.foot) * 1.6)));
}
