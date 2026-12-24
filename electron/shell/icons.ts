// Small pictures drawn in code: the record in the menu bar and the buttons on the Windows taskbar.
import { nativeImage } from 'electron';

type Shape = (x: number, y: number) => boolean;
type Layer = [Shape, r: number, g: number, b: number];
/** Rasterises shapes given in 0…1 coordinates, the last one on top, with 6 × 6 samples per pixel. BGRA, premultiplied. */
export function raster(size: number, layers: Layer[]): Buffer {
  const out = Buffer.alloc(size * size * 4), n = 6, top = [...layers].reverse();
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const sum = [0, 0, 0, 0];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const l = top.find(([f]) => f((x + (i + .5) / n) / size, (y + (j + .5) / n) / size)); if (l) { sum[0] += l[3]; sum[1] += l[2]; sum[2] += l[1]; sum[3] += 255; } }
    for (let k = 0; k < 4; k++) out[(y * size + x) * 4 + k] = Math.round(sum[k] / (n * n));
  }
  return out;
}
/** A record: the disc, one groove that catches the light, the label and the hole. */
export const record: Shape = (x, y) => {
  const dx = x - .5, dy = y - .5, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx) * 180 / Math.PI;
  if (r > .46 || r < .055) return false;
  if (r > .17 && r < .225) return false;
  return !(r > .31 && r < .365 && ((a > -80 && a < -10) || (a > 100 && a < 170)));
};
const tri = (x: number, y: number, ax: number, bx: number) => { const t = (x - ax) / (bx - ax); return t >= 0 && t <= 1 && Math.abs(y - .5) <= .3 * (1 - t); };
const box = (x: number, y: number, a: number, b: number) => x >= a && x <= b && Math.abs(y - .5) <= .3;
const SHAPES: Record<'play' | 'pause' | 'next' | 'prev', Shape> = { play: (x, y) => tri(x, y, .26, .8), pause: (x, y) => box(x, y, .26, .41) || box(x, y, .59, .74), next: (x, y) => tri(x, y, .2, .66) || box(x, y, .68, .78), prev: (x, y) => tri(x, y, .8, .34) || box(x, y, .22, .32) };

const disc = (a: number, b = 0): Shape => (x, y) => { const r = Math.hypot(x - .5, y - .5); return r <= a && r >= b; };
/** The Windows taskbar may be light or dark, so this record brings its own edge. */
const COLOUR: Layer[] = [[disc(.5), 236, 228, 212], [disc(.43), 23, 22, 20], [disc(.34, .3), 74, 69, 60], [disc(.19), 223, 192, 138], [disc(.055), 23, 22, 20]];

function image(points: number, layers: Layer[], scales: number[]): Electron.NativeImage {
  const img = nativeImage.createEmpty(); for (const s of scales) img.addRepresentation({ scaleFactor: s, width: points * s, height: points * s, buffer: nativeImage.createFromBitmap(raster(points * s, layers), { width: points * s, height: points * s }).toPNG() }); return img;
}
export function trayIcon(): Electron.NativeImage {
  if (process.platform !== 'darwin') return image(16, COLOUR, [1, 1.25, 1.5, 2, 3]);
  const img = image(18, [[record, 0, 0, 0]], [1, 2, 3]); img.setTemplateImage(true); return img;
}
export const buttonIcon = (name: keyof typeof SHAPES, dark: boolean): Electron.NativeImage => image(16, [dark ? [SHAPES[name], 236, 228, 212] : [SHAPES[name], 40, 37, 32]], [1, 2]);
