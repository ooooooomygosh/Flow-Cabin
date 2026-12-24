// Drawing the record. Everything is drawn in fractions of the radius, so a thumbnail and a poster come from one hand.
// The light is part of the object: it is drawn into the groove lines, the way light sits on real vinyl.
import { readableOn } from '../lib/tint.ts';
import { arcs, bounds, byAlbum, place, seeded, type Arc, type Day } from './model.ts';

type G = CanvasRenderingContext2D;
type RGB = [number, number, number];
const TAU = Math.PI * 2, TOP = -Math.PI / 2;
export const VINYL = '#0b0a09';
const CREAM: RGB = [236, 226, 205], GOLD: RGB = [223, 192, 138], METAL: RGB = [212, 166, 90], INK: RGB = [11, 10, 9];

export interface Geometry { songs: [number, number]; gold: [number, number]; label: number }
/** Small records need a wider gold track to stay readable. */
export const geometry = (size: number): Geometry => (size < 72 ? { songs: [.36, .8], gold: [.85, .96], label: .3 } : size < 200 ? { songs: [.37, .85], gold: [.885, .955], label: .3 } : { songs: [.385, .875], gold: [.905, .952], label: .3 });

export const rgb = (hex: string): RGB => { const n = parseInt(/^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : '8a7a5f', 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const angle = (f: number) => f * TAU + TOP;

function ring(g: G, r: number, a = 0, b = 1) { g.beginPath(); g.arc(0, 0, r, angle(a), angle(b)); }
function sector(g: G, r0: number, r1: number, a: number, b: number) { g.beginPath(); g.arc(0, 0, r1, angle(a), angle(b)); g.arc(0, 0, r0, angle(b), angle(a), true); g.closePath(); }

/** Two fans of light from the upper left, following the direction of the grooves. */
function light(g: G, strength: number, colour: RGB = CREAM): CanvasGradient {
  const c = g.createConicGradient(-2.2, 0, 0), lobe = (mid: number, wide: number, s: number) => { for (let i = -5; i <= 5; i++) { const x = i / 5; c.addColorStop(((mid + x * wide) % 1 + 1) % 1, css(colour, strength * s * Math.cos(x * Math.PI / 2) ** 2.4)); } };
  // The stops start and end inside the first fan, so its middle sits on the seam.
  c.addColorStop(0, css(colour, strength)); c.addColorStop(1, css(colour, strength));
  for (let i = 1; i <= 5; i++) { const x = i / 5, v = strength * Math.cos(x * Math.PI / 2) ** 2.4; c.addColorStop(x * .085, css(colour, v)); c.addColorStop(1 - x * .085, css(colour, v)); }
  lobe(.5, .11, .62);
  return c;
}

/** The black disc with its edge. `cut` is the part of the ring that has been engraved; the rest is still smooth. */
export function drawBlank(g: G, R: number, inner: number, outer: number, cut = 1): void {
  g.fillStyle = VINYL; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
  const pitch = R > 90 ? Math.max(1.5, R * .0074) : Math.max(1.6, R * .055), r = seeded('groove');
  if (cut > 0) for (let q = inner * R; q < outer * R; q += pitch) { g.lineWidth = pitch * .42; g.strokeStyle = css(CREAM, .045 + r() * .05); ring(g, q, 0, cut); g.stroke(); }
}
/** The light over a finished disc. On a turning record this layer stays where it is. */
export function drawLight(g: G, R: number, inner: number, outer: number, strength = 1, cut = 1, linesOnly = false): void {
  const pitch = R > 90 ? Math.max(1.5, R * .0074) : Math.max(1.6, R * .055), r = seeded('light');
  g.save(); g.globalCompositeOperation = 'screen';
  const soft = light(g, .05 * strength), hard = light(g, .17 * strength);
  if (!linesOnly) { g.fillStyle = soft; sector(g, inner * R, outer * R, 0, 1); g.fill(); }
  g.strokeStyle = hard; g.lineWidth = pitch * .45;
  for (let q = inner * R + pitch / 2; q < outer * R; q += pitch) { g.globalAlpha = .45 + r() * .55; ring(g, q, 0, cut); g.stroke(); }
  g.globalAlpha = 1; g.restore(); if (linesOnly) return;
  g.lineWidth = Math.max(.6, R * .0036); g.strokeStyle = css(CREAM, .13); ring(g, R - g.lineWidth / 2); g.stroke();
  if (R > 40) { g.strokeStyle = light(g, .5 * strength); ring(g, R - g.lineWidth / 2); g.stroke(); }
}

/** Seconds of a day's hours, or a song's groove: fine lines whose brightness is the song's own. */
function drawSong(g: G, R: number, geo: Geometry, a: number, b: number, tint: string, id: string): void {
  const base = rgb(tint), [i0, o0] = geo.songs, r = seeded(id), fine = R > 90;
  const wide = Math.max(b - a, (fine ? .9 : 1.1) / (o0 * R * TAU)); b = a + wide;
  if (!fine) { g.fillStyle = css(mix(base, CREAM, .06)); sector(g, i0 * R, o0 * R, a, b); g.fill(); return; }
  const arcPx = wide * TAU * o0 * R, gap = arcPx > 3 ? .45 / (o0 * R * TAU) : 0; a += gap; b -= gap;
  // Loudness is unknown, so a seeded curve stands in for it: a slow swell with finer movement on top.
  const p1 = r() * TAU, p2 = r() * TAU, f1 = 1.2 + r() * 2.2, f2 = 6 + r() * 9, from = i0 + r() * .018, to = o0 - r() * .03;
  g.fillStyle = css(mix(base, INK, .5)); sector(g, from * R, to * R, a, b); g.fill();
  const pitch = Math.max(1.5, R * .0074);
  for (let q = from * R + pitch / 2; q < to * R; q += pitch) {
    const t = (q / R - from) / (to - from), v = .5 + .32 * Math.sin(p1 + t * f1 * TAU) + .14 * Math.sin(p2 + t * f2 * TAU) + (r() - .5) * .1;
    g.lineWidth = pitch * (.5 + .22 * v); g.strokeStyle = css(v > .5 ? mix(base, CREAM, (v - .5) * .5) : mix(base, INK, (.5 - v) * .62)); ring(g, q, a, b); g.stroke();
  }
}

/** Polished gold: turned lines whose shine changes with the angle, as on a brass ring. */
export function drawGold(g: G, R: number, r0: number, r1: number, a: number, b: number, colour: RGB = METAL): void {
  const w = (r1 - r0) * R, wide = Math.max(b - a, 1.2 / (r1 * R * TAU)); b = a + wide;
  if (w < 5) { g.fillStyle = css(mix(colour, [255, 226, 170], .16)); sector(g, r0 * R, r1 * R, a, b); g.fill(); return; }
  const c = g.createConicGradient(-2.2, 0, 0), hi = mix(colour, [255, 232, 180], .36), lo = mix(colour, [84, 50, 14], .4);
  // Six slow turns of light around the ring; both ends meet at the bright one.
  for (let i = 0; i <= 24; i++) c.addColorStop(i / 24, css(mix(lo, hi, .5 + .5 * Math.cos(i / 24 * TAU * 6 / 2) * (i % 12 < 3 || i % 12 > 9 ? 1 : .55))));
  g.fillStyle = c; sector(g, r0 * R, r1 * R, a, b); g.fill();
  const n = Math.max(2, Math.round(w / 2.4)); g.lineWidth = Math.max(.5, w / n * .28);
  for (let i = 1; i < n; i++) { g.strokeStyle = css(mix(colour, [70, 42, 12], .7), .5); ring(g, (r0 + (r1 - r0) * i / n) * R, a, b); g.stroke(); }
  g.lineWidth = Math.max(.6, R * .0028); g.strokeStyle = css([255, 238, 200], .75); ring(g, r1 * R - g.lineWidth / 2, a, b); g.stroke();
}

const WEEK = '日一二三四五六';
function drawLabel(g: G, day: Day, R: number, geo: Geometry, text: boolean): void {
  const top = byAlbum(day.plays)[0], base = top ? rgb(top.tint) : ([44, 40, 35] as RGB), L = geo.label * R, face = mix(base, INK, top ? .1 : 0);
  if (R > 60) { g.strokeStyle = css(CREAM, .07); g.lineWidth = Math.max(.6, R * .003); for (const q of [.322, .338, .362]) { ring(g, q * R); g.stroke(); } }
  g.fillStyle = css(face); g.beginPath(); g.arc(0, 0, L, 0, TAU); g.fill();
  if (R > 60) {
    const hex = '#' + face.map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''), fore = rgb(readableOn(hex));
    g.strokeStyle = css(fore, .3); g.lineWidth = Math.max(.5, R * .0028); ring(g, L * .93); g.stroke();
    if (text) {
      const [y, m, d] = day.key.split('-').map(Number), serif = (px: number) => `700 ${px}px "Cabin Serif", "Songti SC", serif`;
      g.fillStyle = css(fore, .95); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = serif(L * .62); g.fillText(String(d), 0, -L * .16);
      g.font = serif(L * .2); g.fillStyle = css(fore, .82); g.fillText(`${m} 月`, 0, L * .42);
      g.font = serif(L * .145); g.fillStyle = css(fore, .62); g.fillText(`星期${WEEK[new Date(y, m - 1, d).getDay()]}`, 0, L * .66);
    }
  }
  g.fillStyle = css(INK); g.beginPath(); g.arc(0, 0, Math.max(R * .016, .8), 0, TAU); g.fill();
  if (R > 60) { g.strokeStyle = css(CREAM, .35); g.lineWidth = Math.max(.5, R * .0025); ring(g, R * .016); g.stroke(); }
}

export interface Look {
  label?: boolean;
  /** Set for today: the ring is engraved up to this moment and still smooth after it. */
  now?: number | null;
  /** Leave the light out, for a record that turns under a separate layer of light. */
  still?: boolean;
  /** Arcs that stay bright while the rest steps back, for pointing at one album. */
  lit?: ((arc: Arc) => boolean) | null;
}
/** Draws a day around the origin with radius R. */
export function drawDay(g: G, day: Day, R: number, o: Look = {}): void {
  const geo = geometry(R * 2), list = arcs(day), cut = o.now == null ? 1 : Math.max(0, Math.min(1, place(day.key, o.now)));
  drawBlank(g, R, geo.songs[0], .985, cut);
  for (const c of list) {
    g.globalAlpha = !o.lit || o.lit(c) ? 1 : .2;
    if (c.kind === 'play') { const p = day.plays[c.i]; drawSong(g, R, geo, c.a, c.b, p.tint, p.track.id); } else drawGold(g, R, ...geo.gold, c.a, c.b);
  }
  g.globalAlpha = 1;
  if (R > 110) { // the hours, engraved in the rim: four, ten, sixteen and twenty-two are longer
    const [start, end] = bounds(day.key);
    for (let h = 0; h < 24; h++) {
      const f = (new Date(start).setHours(4 + h) - start) / (end - start), q = angle(f);
      if (h % 6 === 0 && R > 180) { g.save(); g.rotate(q + Math.PI / 2); g.fillStyle = css(CREAM, .62); g.font = `700 ${R * .031}px "Cabin Serif", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.translate(0, -R * .9675); if (h === 12) g.rotate(Math.PI); g.fillText(String((4 + h) % 24), 0, 0); g.restore(); continue; } // sixteen would read as ninety-one upside down
      const long = h % 6 === 0; g.strokeStyle = css(CREAM, long ? .55 : .24); g.lineWidth = Math.max(.7, R * .0034); g.beginPath(); g.moveTo(Math.cos(q) * R * .984, Math.sin(q) * R * .984); g.lineTo(Math.cos(q) * R * (long ? .962 : .97), Math.sin(q) * R * (long ? .962 : .97)); g.stroke();
    }
  }
  if (cut < 1 && cut > 0 && R > 40) { const q = angle(cut); g.strokeStyle = css(GOLD, .85); g.lineWidth = Math.max(.8, R * .0045); g.beginPath(); g.moveTo(Math.cos(q) * R * geo.songs[0], Math.sin(q) * R * geo.songs[0]); g.lineTo(Math.cos(q) * R * .985, Math.sin(q) * R * .985); g.stroke(); }
  if (!o.still) drawLight(g, R, geo.songs[0], .985, R > 90 ? 1 : .7, cut);
  drawLabel(g, day, R, geo, o.label ?? R > 60);
}

/** Sizes a canvas for the screen and returns a context with the origin in the middle. */
export function stage(canvas: HTMLCanvasElement, size: number, dpr = Math.min(3, globalThis.devicePixelRatio || 1)): G | null {
  const px = Math.max(1, Math.round(size * dpr)); if (canvas.width !== px || canvas.height !== px) { canvas.width = px; canvas.height = px; }
  const g = canvas.getContext('2d'); if (!g) return null;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px); g.setTransform(px / size, 0, 0, px / size, px / 2, px / 2); return g;
}
