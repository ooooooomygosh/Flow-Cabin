// The painted drawers as pictures of their own, so that a front can come forward, and small paper labels in the light that falls on them.
import type { Light, StyleId } from '../../stage/types.ts';
import { ART } from '../../stage/art.ts';
import { painting } from '../../stage/pictures.ts';

/** Left edge and width of the columns, upper edge and height of the rows, on the painting (scene.json of both styles). */
export const COLS = [[50, 100], [160, 98], [268, 96], [377, 94], [483, 94], [588, 98]] as const, ROWS = [[329, 82], [418, 84], [508, 84], [599, 77]] as const;
export type Box = [x: number, y: number, w: number, h: number];
export const boxOf = (no: number): Box => { const [x, w] = COLS[(no - 1) % 6], [y, h] = ROWS[Math.floor((no - 1) / 6)]; return [x, y, w, h]; };
/** The label on a front, from its upper left corner. */
export const LABEL: Box = [9, 17, 23, 47];
const X = 40, Y = 320, W = 660, H = 366; // the part of the painting with all drawers

export interface Cabinet { /** Pixels of the pictures for one pixel of the painting. */ k: number; front(no: number): HTMLCanvasElement; label(no: number): HTMLCanvasElement; /** Paper lying in the drawer: its colour there, and how much light a picture on it gets, 0…1. */ lit(no: number): { paper: string; light: number } }
/** The lamp is off: the same sum as `dark` in the shaders of the stage. */
export const dark = (r: number, g: number, b: number): [number, number, number] => { const l = r * .3 + g * .59 + b * .11, f = .72 + .5 * l; return [(l + (r - l) * .62) * .27 * f, (l + (g - l) * .62) * .33 * f, (l + (b - l) * .62) * .52 * f]; };
/** Label paper right under the lantern, at the far end of the cabinet, and with the lamp off. */
const LAMP = [216, 183, 136], SHADE = [118, 102, 90], MOON = [80, 84, 98];
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return [c, c.getContext('2d', { willReadFrequently: true })!] as const; };

let kept: { key: string; job: Promise<Cabinet> } | null = null;
export function cabinet(style: StyleId, light: Light): Promise<Cabinet> { const key = `${style} ${light}`; if (kept?.key !== key) { kept = { key, job: make(style, light) }; kept.job.catch(() => { kept = null; }); } return kept!.job; }
async function make(style: StyleId, light: Light): Promise<Cabinet> {
  const im = await painting(`${ART}/${style}/days/room-${light === 'dim' ? 'night' : light}.webp`);
  const k = im.width / 1672, [all, g] = canvas(W * k, H * k); g.drawImage(im, X * k, Y * k, W * k, H * k, 0, 0, all.width, all.height); im.close();
  if (light === 'dim') { const d = g.getImageData(0, 0, all.width, all.height), p = d.data; for (let i = 0; i < p.length; i += 4) { const [r, q, b] = dark(p[i] / 255, p[i + 1] / 255, p[i + 2] / 255); p[i] = r * 255; p[i + 1] = q * 255; p[i + 2] = b * 255; } g.putImageData(d, 0, 0); }
  // Paper in the light that falls on the wood behind it. By day that is the colour of the wood there divided by its colour in the sun, sharp enough for the
  // stripes of the window. By lamplight the wood swallows nearly everything, so only the shape of the light is taken from it, far softer, and the paper has its own two colours.
  const lamp = light === 'night' || light === 'dim', [soft, s] = canvas(W / 3, H / 3); s.filter = `blur(${lamp ? 8 : 2.5}px)`; s.drawImage(all, 0, 0, soft.width, soft.height); s.filter = 'none'; const d = s.getImageData(0, 0, soft.width, soft.height), p = d.data, floor = light === 'day' ? .32 : .2, wood = [214, 118, 62], paper = [244, 214, 172];
  if (light === 'night') { let lo = 255, hi = 0; for (let y = 8; y < 112; y++) for (let x = 6; x < 210; x++) { const v = p[(y * soft.width + x) * 4]; if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < p.length; i += 4) { const t = clamp((p[i] - lo) / (hi - lo)) ** .5; for (let c = 0; c < 3; c++) p[i + c] = SHADE[c] + (LAMP[c] - SHADE[c]) * t; p[i + 3] = 255; } }
  else if (light === 'dim') for (let i = 0; i < p.length; i += 4) { const t = (i / 4 % soft.width) / soft.width; for (let c = 0; c < 3; c++) p[i + c] = MOON[c] * (.8 + .2 * t); p[i + 3] = 255; } // the lamp is off: a little of the night comes from the window on the right
  else for (let i = 0; i < p.length; i += 4) { const lum = Math.min(1, (p[i] / wood[0] + p[i + 1] / wood[1] + p[i + 2] / wood[2]) / 3) ** .62; for (let c = 0; c < 3; c++) { const own = Math.min(1.05, p[i + c] / wood[c]) ** .62; p[i + c] = paper[c] * (floor + (1 - floor) * (lum + own) / 2); } p[i + 3] = 255; } s.putImageData(d, 0, 0);
  const lit = (no: number) => { const [x, y] = boxOf(no), i = (Math.round((y + 40 - Y) / 3) * soft.width + Math.round((x + 20 - X) / 3)) * 4; return { paper: `rgb(${[0, 1, 2].map((c) => Math.min(250, p[i + c] * 1.04) | 0)})`, light: Math.min(1, (p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) / 216) }; };
  const label = (no: number) => { const [x, y] = boxOf(no), [lx, ly, w, h] = LABEL, [c, q] = canvas(w * 3, h * 3); q.imageSmoothingQuality = 'high'; q.drawImage(soft, (x + lx - X) / 3, (y + ly - Y) / 3, w / 3, h / 3, 0, 0, c.width, c.height); return c; };
  const front = (no: number) => {
    const [x, y, w, h] = boxOf(no), [c, q] = canvas(w * k, h * k); q.drawImage(all, (x - X) * k, (y - Y) * k, w * k, h * k, 0, 0, c.width, c.height);
    if (no === 20) { const [a, b, aw, ah] = boxOf(19), e = 12; q.drawImage(all, (a - X) * k, (b + ah - e - Y) * k, aw * k, e * k, 0, (h - e) * k, w * k, e * k); } // the camera stands in front of this one
    return c;
  };
  return { k, front, label, lit };
}
