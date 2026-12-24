// Colours taken from a cover. The maths is pure (tested in node); only tintOf() needs a canvas.
import { useEffect, useState } from 'react';
import { thumb } from './thumb.ts';

export interface Tint {
  /** Dark page background made from the cover, still close to ink. */ ground: string;
  /** Mid tone for painting the day's record. */ paint: string;
  /** Light readable accent. */ accent: string;
  /** True hue of the cover, 0…360, before greens are turned to olive. null when the cover is grey. For sorting. */
  hue?: number | null;
}
export const INK_TINT: Tint = { ground: '#171614', paint: '#8a7a5f', accent: '#dfc08a' };
const TEXT = '#ece4d4', WARM = 82;

type Three = [number, number, number];

// ---- colour spaces -------------------------------------------------------------------------------------------------
const toLinear = (v: number) => { const c = v / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; };
const LINEAR = Float64Array.from({ length: 256 }, (_, i) => toLinear(i));
const toByte = (v: number) => Math.round(255 * Math.max(0, Math.min(1, v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055)));

export function rgbToLab(r: number, g: number, b: number): Three {
  const R = LINEAR[r], G = LINEAR[g], B = LINEAR[b];
  const l = Math.cbrt(.4122214708 * R + .5363325363 * G + .0514459929 * B), m = Math.cbrt(.2119034982 * R + .6806995451 * G + .1073969566 * B), s = Math.cbrt(.0883024619 * R + .2817188376 * G + .6299787005 * B);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
}
function labToLinear(L: number, a: number, b: number): Three {
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
}
/** OKLCH to #rrggbb. Chroma gives way when the colour does not fit in sRGB, so hue and lightness hold. */
export function lchToHex(L: number, C: number, h: number): string {
  const r = h * Math.PI / 180, cos = Math.cos(r), sin = Math.sin(r), fits = (c: number) => labToLinear(L, c * cos, c * sin).every((v) => v > -.0005 && v < 1.0005);
  let c = C; if (!fits(c)) { let lo = 0, hi = C; for (let i = 0; i < 12; i++) { c = (lo + hi) / 2; if (fits(c)) lo = c; else hi = c; } c = lo; }
  return '#' + labToLinear(L, c * cos, c * sin).map((v) => toByte(v).toString(16).padStart(2, '0')).join('');
}
const bytes = (hex: string): Three => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export function hexToLch(hex: string): Three { const [L, a, b] = rgbToLab(...bytes(hex)); return [L, Math.hypot(a, b), (Math.atan2(b, a) * 180 / Math.PI + 360) % 360]; }

const luminance = (hex: string) => { const [r, g, b] = bytes(hex); return .2126 * LINEAR[r] + .7152 * LINEAR[g] + .0722 * LINEAR[b]; };
/** WCAG contrast ratio of two #rrggbb colours. */
export function contrast(a: string, b: string): number { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
/** Ink or cream, whichever reads better on this colour. */
export const readableOn = (hex: string): string => (contrast(hex, '#171614') >= contrast(hex, '#f6eedf') ? '#171614' : '#f6eedf');

/** The cabin has no green: leaf greens become olive gold, teals lean to blue. Other hues pass through. */
export function calmHue(h: number): number {
  if (h > 104 && h <= 160) return 104 - (h - 104) / 56 * 12;
  if (h > 160 && h < 215) return 205 + (h - 160) / 55 * 10;
  return h;
}

// ---- reading a cover -----------------------------------------------------------------------------------------------
interface Cluster { L: number; C: number; h: number; share: number }

/** Group pixels by colour. Hue counts for more than light, so a shaded red wall stays one red. */
export function clusters(px: ArrayLike<number>, k = 7): Cluster[] {
  const pts: Three[] = [];
  for (let i = 0; i + 3 < px.length; i += 4) if (px[i + 3] >= 128) pts.push(rgbToLab(px[i], px[i + 1], px[i + 2]));
  if (!pts.length) return [];
  const dist = (p: Three, q: Three) => ((p[0] - q[0]) * .55) ** 2 + ((p[1] - q[1]) * 1.7) ** 2 + ((p[2] - q[2]) * 1.7) ** 2;
  // Farthest-first seeds make the result the same every time.
  const seeds: Three[] = [pts[pts.length >> 1]], near = pts.map((p) => dist(p, seeds[0]));
  while (seeds.length < k) { let far = 0; for (let i = 1; i < pts.length; i++) if (near[i] > near[far]) far = i; if (near[far] < .0004) break; const s = pts[far]; seeds.push(s); for (let i = 0; i < pts.length; i++) near[i] = Math.min(near[i], dist(pts[i], s)); }
  const count = new Array<number>(seeds.length);
  for (let round = 0; round < 8; round++) {
    const sum = seeds.map((): Three => [0, 0, 0]); count.fill(0);
    for (const p of pts) { let best = 0, bd = Infinity; for (let j = 0; j < seeds.length; j++) { const d = dist(p, seeds[j]); if (d < bd) { bd = d; best = j; } } const s = sum[best]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; count[best]++; }
    let moved = 0; for (let j = 0; j < seeds.length; j++) if (count[j]) { const n: Three = [sum[j][0] / count[j], sum[j][1] / count[j], sum[j][2] / count[j]]; moved += dist(n, seeds[j]); seeds[j] = n; }
    if (moved < 1e-6) break;
  }
  return seeds.map(([L, a, b], j) => ({ L, C: Math.hypot(a, b), h: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360, share: count[j] / pts.length })).filter((c) => c.share > 0).sort((a, b) => b.share - a.share);
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const apart = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
/** How coloured something looks. The same chroma shows far more on a dark tone than on a light one. */
const vivid = (c: Cluster) => c.C / (.3 + .7 * c.L), GREY = .04;

/** Ground, paint and accent from raw RGBA pixels. */
export function tintFromPixels(px: ArrayLike<number>): Tint {
  const all = clusters(px); if (!all.length) return { ...INK_TINT, hue: null };
  // Specks do not speak for the cover, but a small strong shape may.
  const loud = all.filter((c) => vivid(c) > GREY && c.share > .02), weigh = (f: (c: Cluster) => number) => loud.reduce<Cluster | null>((best, c) => (!best || f(c) > f(best) ? c : best), null);
  const lead = weigh((c) => c.share ** .55 * Math.min(c.C, .17) * (1 - .55 * Math.abs(c.L - .58)));
  if (!lead) { const L = all.reduce((s, c) => s + c.L * c.share, 0); return { ground: lchToHex(.212, .006, WARM), paint: lchToHex(L > .62 ? .66 : clamp(L * .62 + .1, .3, .46), .012, WARM), accent: INK_TINT.accent, hue: null }; }
  const base = weigh((c) => c.share * (.62 + .38 * Math.min(vivid(c), .2) / .2)) ?? lead;
  const spark = weigh((c) => c.share ** .28 * Math.min(c.C, .18) * (.45 + c.L) * (apart(c.h, base.h) > 34 ? 1.45 : 1)) ?? lead;

  let gl = clamp(.2 + base.L * .055, .205, .25); const gh = calmHue(base.h), gc = clamp(base.C * .34, .008, .036);
  let ground = lchToHex(gl, gc, gh); while (contrast(ground, TEXT) < 11 && gl > .15) ground = lchToHex(gl -= .01, gc, gh);
  let al = .815; const ah = calmHue(spark.h), ac = clamp(spark.C * .8, .05, ah !== spark.h ? .085 : .115);
  let accent = lchToHex(al, ac, ah); while (contrast(accent, ground) < 7 && al < .95) accent = lchToHex(al += .01, ac, ah);
  const ph = calmHue(lead.h), pc = clamp(lead.C, .03, ph !== lead.h ? .08 : .14); let pl = clamp(lead.L, .36, .7), paint = lchToHex(pl, pc, ph);
  const away = readableOn(paint) === '#171614' ? .01 : -.01; while (contrast(paint, readableOn(paint)) < 4.6) paint = lchToHex(pl += away, pc, ph); // titles are printed on it
  return { ground, paint, accent, hue: Math.round(lead.h * 10) / 10 };
}

// ---- pictures ------------------------------------------------------------------------------------------------------
const known = new Map<string, Tint>(), asked = new Map<string, Promise<Tint>>();
const SIDE = 44;

async function read(src: string): Promise<Tint> {
  const img = new Image(); img.crossOrigin = 'anonymous'; img.decoding = 'async'; img.src = thumb(src, 96); await img.decode();
  const c = document.createElement('canvas'); c.width = c.height = SIDE;
  const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'medium'; g.drawImage(img, 0, 0, SIDE, SIDE);
  return tintFromPixels(g.getImageData(0, 0, SIDE, SIDE).data);
}
/** Never rejects: a cover that cannot be read is ink. Failures are not remembered, so a later try may succeed. */
export async function tintOf(src: string | undefined): Promise<Tint> {
  if (!src) return INK_TINT;
  const hit = known.get(src); if (hit) return hit;
  let p = asked.get(src);
  if (!p) {
    p = read(src).then((t) => { if (known.size > 4000) known.delete(known.keys().next().value!); known.set(src, t); return t; }, () => INK_TINT).finally(() => asked.delete(src));
    asked.set(src, p);
  }
  return p;
}
/** The tint if this cover has already been read. */
export const peekTint = (src: string | undefined): Tint | undefined => (src ? known.get(src) : undefined);

/** React: ink until the picture has been read. */
export function useTint(src: string | undefined): Tint {
  const [got, setGot] = useState<{ src?: string; tint: Tint }>(() => ({ src, tint: peekTint(src) ?? INK_TINT }));
  useEffect(() => { let live = true; void tintOf(src).then((tint) => { if (live) setGot((g) => (g.src === src && g.tint === tint ? g : { src, tint })); }); return () => { live = false; }; }, [src]);
  return got.src === src ? got.tint : peekTint(src) ?? INK_TINT;
}
