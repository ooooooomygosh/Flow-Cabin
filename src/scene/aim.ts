// Which part of a painting a window shows. A face or an animal is either whole in it, with some air, or not there at all:
// an open panel must never cut the cat in half. No page, no stage: tested in node.
import type { SceneArt, SceneId } from '../stage/types.ts';
import { area } from './area.ts';

type Span = [from: number, to: number];
/** Other things a room lives from: the clock on the desk, the left end of the rails, the moon over the listening room. */
const KEEP: Record<string, Span[]> = { desk: [[246, 581]], shop: [[84, 120]], listen: [[1492, 1604], [362, 1581]] };
/** Of the cat asleep on the desk it is the face that must not be cut, and no paw may lie there alone. The one in the attic has its air behind the tail already: what is left goes to the first drawers. */
const PETS: Record<string, Span[]> = { desk: [[1334, 1537]], days: [[1357, 1632]], train: [[1313, 1672]] }, FACE: Record<string, Span> = { shop: [1150, 1310], desk: [974, 1280] };
export interface Framed { size: [number, number]; focus: [number, number]; keep?: Span[]; /** Those of them that are whole or not there. */ whole?: Span[]; /** Left and right edge of her face, and of every animal, on the painting. */ face: Span | null; pets: Span[]; head?: number }
/** What a window flatter than the painting takes away comes from above by this share: so the desk keeps its clock and the cat, the shop its upper records, and before the house no cat is cut in half. */
const HEAD: Record<string, number> = { house: .42, desk: .78, shop: .25, brew: .4 };
/** Window pixels that stay free beside them. */
const AIR = 24;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Pixels of the window for one of the painting: the same sum as Stage.view(). */
export const scaleIn = (size: [number, number], w: number, h: number): number => Math.max(w / size[0], h / size[1]) * 1.012;
export function framed(art: Pick<SceneArt, 'size' | 'focus' | 'layers'>, id = ''): Framed {
  const eyes = art.layers.find((l) => l.face)?.face?.box, span = (x: number, w: number): Span => [Math.max(0, x), Math.min(art.size[0], x + w)];
  return { size: art.size, focus: [...art.focus], keep: KEEP[id], whole: id === 'desk' ? KEEP.desk : undefined, face: FACE[id] ?? (eyes ? span(eyes[0] - eyes[2] * .35, eyes[2] * 1.7) : null), pets: PETS[id] ?? art.layers.filter((l) => l.id === 'cat').map((l) => span(l.box[0], l.box[2])), head: HEAD[id] };
}
/** Where to look, 0…1 of the painting, when it has to fill `w` × `h` pixels: as close to its own focus as they allow. */
export function aim(a: Framed, w: number, h: number): [number, number] {
  const W = a.size[0], k = scaleIn(a.size, w, h), half = w / k / 2, air = AIR / k, H = a.size[1], see = h / k, y = a.head == null || see >= H ? a.focus[1] : ((H - see) * a.head + see / 2) / H; if (!(half > 0) || half * 2 >= W) return [a.focus[0], y];
  const lo = (s: Span) => Math.max(0, s[0] - air), hi = (s: Span) => Math.min(W, s[1] + air), take = (x: number, s: Span) => (hi(s) - lo(s) > half * 2 ? x : x + half < hi(s) ? hi(s) - half : x - half > lo(s) ? lo(s) + half : x);
  const whole = (x: number, s: Span) => x - half <= lo(s) + .5 && x + half >= hi(s) - .5, away = (x: number, s: Span) => x + half <= s[0] - air + .5 || x - half >= s[1] + air - .5;
  let x = clamp(a.focus[0] * W, half, W - half); for (const p of [...(a.keep ?? []), ...a.pets, ...(a.face ? [a.face] : [])]) x = take(x, p); // the later, the dearer
  for (const p of a.pets) if (!whole(x, p) && !away(x, p)) { const o = clamp(p[0] + p[1] > (a.face ? a.face[0] + a.face[1] : W) ? p[0] - air - half : p[1] + air + half, half, W - half); if (away(o, p) && (!a.face || whole(o, a.face))) x = o; } // both do not fit: then the animal is out of the picture
  for (const k of a.keep ?? []) for (const p of a.pets) { if (whole(x, k) || away(x, k)) continue; const o = clamp(p[0] > k[0] ? p[0] - air - half : p[1] + air + half, half, W - half); if (whole(o, k) && (!a.face || whole(o, a.face))) x = o; } // nor half a clock for the sake of a cat
  for (const k of a.whole ?? []) if (!whole(x, k) && !away(x, k)) { const o = clamp(k[1] + air + half, half, W - half); if (away(o, k) && (!a.face || whole(o, a.face)) && a.pets.every((p) => whole(o, p) || away(o, p))) x = o; } // and where only half a clock is left, none
  return [x / W, y];
}
/** The attic, where the album lies: her eyes as in both of its scene.json, and the cat. */
export const ATTIC: Framed = { size: [1672, 941], focus: [.5, .5], face: [1031, 1332], pets: PETS.days };
/** Left and right edge of what can be seen, in pixels of the painting. */
export function edges(a: Framed, w: number, h: number): Span { const W = a.size[0], half = w / scaleIn(a.size, w, h) / 2, x = clamp(aim(a, w, h)[0] * W, half, Math.max(half, W - half)); return [x - half, x + half]; }
/** Where the painting of a room is going to lie, for what is laid on it before it has come: the same sum as Stage.view(). `whole`: nobody draws its ends out, so it fills the window by itself. */
export function before(w: number, h: number, beside: number, id: SceneId, whole = false): { k: number; ox: number; oy: number } {
  const r = area(w, h, beside, whole ? undefined : id), a = framed({ size: ATTIC.size, focus: [.5, .5], layers: [] }, id), k = scaleIn(a.size, r.w, r.h), [x, y] = aim(a, r.w, r.h), at = (from: number, long: number, size: number, f: number) => from + clamp(long / 2 - f * size * k, long - size * k, 0); return { k, ox: at(r.x, r.w, a.size[0], x), oy: at(r.y, r.h, a.size[1], y) };
}
