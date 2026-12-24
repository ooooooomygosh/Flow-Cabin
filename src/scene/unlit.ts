// A paper lantern that is off. The painting only knows it burning, and darkened it would still have the flame in its middle: a blue sun. Its paper is painted again, dull and flat, with the ribs it has,
// and given to the stage as a piece of the picture. So whatever lies on the picture sees it too: the glass of the player, which would otherwise lie behind it, and a photo.
import { painting } from '../stage/pictures.ts';
import type { Stage } from '../stage/stage.ts';
import type { SceneId, StyleId } from '../stage/types.ts';
import { wake } from './look.ts';

/** The paper on the painting: a ball, cut off by the cap above and the foot below. `moon`: the side the night comes from. */
export interface Paper { x: number; y: number; rx: number; ry: number; top: number; low: number; moon: -1 | 1 }
const ROOF: Paper = { x: 544, y: 829, rx: 73.2, ry: 82, top: 766, low: 892, moon: -1 };
export const PAPERS: Partial<Record<SceneId, Record<StyleId, Paper>>> = { roof: { ink: ROOF, soft: ROOF }, days: { ink: { x: 232.5, y: 207, rx: 97.4, ry: 84, top: 128, low: 283.5, moon: 1 }, soft: { x: 232, y: 209.5, rx: 98.6, ry: 83.5, top: 131, low: 283.5, moon: 1 } } };
export const boxOf = (p: Paper): [x: number, y: number, w: number, h: number] => [p.x - p.rx, p.top, p.rx * 2, p.low - p.top];
const NEAR = [76, 84, 104], FAR = [43, 48, 64];

const asked = new WeakMap<Stage, Set<string>>();
/** Hangs the paper of the room that is on screen, as soon as it is evening: then it is there at the moment the lamp goes out. Costs nothing once it hangs. */
export function unlit(st: Stage): void {
  const { scene: id, style, art, wish } = st, p = id && style && PAPERS[id]?.[style]; if (!p || !art || (wish.light === 'day' && !wish.dark)) return;
  const n = `out.${style}`, key = `${id}.${n}`, had = asked.get(st) ?? new Set<string>(); asked.set(st, had);
  if (!art.spots[n]) { const [x, y, w, h] = boxOf(p); art.spots[n] = { quad: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], shade: 0, out: true }; }
  if (!had.has(key)) { had.add(key); paint(`${st.base}/room-night.webp`, p).then((c) => { st.put(key, c, { quiet: true }); wake(600); }, () => { had.delete(key); }); }
}
async function paint(url: string, p: Paper): Promise<HTMLCanvasElement> {
  const im = await painting(url);
  const box = boxOf(p), k = im.width / 1672, c = document.createElement('canvas'), w = (c.width = Math.round(box[2] * k)), h = (c.height = Math.round(box[3] * k)), g = c.getContext('2d', { willReadFrequently: true })!, s = document.createElement('canvas'); s.width = w; s.height = h; const b = s.getContext('2d', { willReadFrequently: true })!;
  const cut = [box[0] * k, box[1] * k, w, h, 0, 0, w, h] as const; g.drawImage(im, ...cut); b.filter = `blur(${7 * k}px)`; b.drawImage(im, ...cut); im.close(); const a = g.getImageData(0, 0, w, h), q = b.getImageData(0, 0, w, h).data, d = a.data, lum = (v: Uint8ClampedArray, i: number) => v[i] * .3 + v[i + 1] * .59 + v[i + 2] * .11 + 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, u = ((x + .5) / k - p.rx) / p.rx, v = ((y + .5) / k + p.top - p.y) / p.ry, r = Math.hypot(u, v), t = Math.max(0, Math.min(1, (1 - u * p.moon) / 2)), e = t * t * (3 - 2 * t), rib = Math.max(.42, Math.min(1.04, (lum(d, i) / lum(q, i)) ** 1.5)), round = 1 - .16 * r ** 6;
    for (let n = 0; n < 3; n++) d[i + n] = (NEAR[n] + (FAR[n] - NEAR[n]) * e) * rib * round; d[i + 3] = 255 * Math.max(0, Math.min(1, (1 - r) * p.rx * k / 1.6));
  }
  g.putImageData(a, 0, 0); return c;
}
