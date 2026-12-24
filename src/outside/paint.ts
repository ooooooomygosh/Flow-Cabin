// The two small prints of this room: the day from midnight to midnight, and a stamp for every saved evening. Flat layers like cut paper.
import type { Moment } from './mixes.ts';
import { body, skyAt } from './sky.ts';

type G = CanvasRenderingContext2D; type Rgb = [number, number, number];
const read = (s: string): Rgb => s.match(/\d+/g)!.map(Number) as Rgb, css = (c: Rgb, a = 1) => `rgb(${c.map(Math.round).join(' ')} / ${a})`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const DARK: Rgb = [24, 27, 46], SNOW: Rgb = [246, 240, 230], MOONLIT: Rgb = [178, 192, 228], LIT = '#ffcf7d';
/** Tones of the land under a sky: hills far away, snow on the ground, trees. */
function tones(h: number) { const s = skyAt(h), high = read(s.high), mid = read(s.mid), low = read(s.low), up = body(h), day = up.sun ? Math.min(1, up.up * 2.2) : 0; return { high, mid, low, far: mix(mix(mid, low, .4), DARK, .2 + .14 * (1 - day)), ground: mix(mix(high, MOONLIT, .42), SNOW, day * .7), tree: mix(mix(high, DARK, .66), DARK, .3 * (1 - day)), day }; }
const fit = (c: HTMLCanvasElement, w: number, h: number): G => { const k = Math.min(3, Math.max(2, devicePixelRatio)); c.width = w * k; c.height = h * k; c.style.width = `${w}px`; c.style.height = `${h}px`; const g = c.getContext('2d')!; g.setTransform(k, 0, 0, k, 0, 0); return g; };

function pine(g: G, x: number, y: number, s: number): void { g.beginPath(); for (let i = 0; i < 3; i++) { const t = y - s + i * s * .27, w = s * (.15 + i * .085), b = t + s * .42; g.moveTo(x, t); g.lineTo(x + w, b); g.lineTo(x - w, b); g.closePath(); } g.rect(x - s * .035, y - s * .1, s * .07, s * .12); g.fill(); }
function hut(g: G, x: number, y: number, s: number, wall: string, roof: string, lit: boolean): void {
  g.fillStyle = wall; g.fillRect(x - s * .5, y - s * .52, s, s * .52); g.fillStyle = roof; g.beginPath(); g.moveTo(x - s * .68, y - s * .48); g.lineTo(x, y - s * .98); g.lineTo(x + s * .68, y - s * .48); g.closePath(); g.fill(); g.fillRect(x + s * .2, y - s * 1.02, s * .15, s * .36);
  if (lit) { g.fillStyle = LIT; g.fillRect(x - s * .17, y - s * .38, s * .32, s * .24); }
}

/** Dawn and dusk are short: side by side they would be two bright bars. On the print an hour runs into its neighbours, and the colours are those of an old sheet. */
function calm(h: number) {
  const s = [-1.6, -.8, 0, .8, 1.6].map((d) => tones((h + d + 24) % 24)), W = [.12, .22, .32, .22, .12], old = (c: Rgb): Rgb => { const y = c[0] * .3 + c[1] * .55 + c[2] * .15; return mix(mix(c, [y, y, y], .2), SNOW, .05); };
  const sum = (k: 'high' | 'mid' | 'low' | 'far' | 'ground') => old(s.reduce<Rgb>((a, t, i) => [a[0] + t[k][0] * W[i], a[1] + t[k][1] * W[i], a[2] + t[k][2] * W[i]], [0, 0, 0]));
  return { high: sum('high'), mid: sum('mid'), low: sum('low'), far: sum('far'), ground: sum('ground') };
}

/** Midnight at the left, midnight at the right. Every column has the light of its own hour. */
export function paintDay(c: HTMLCanvasElement, w: number, h: number): void {
  const g = fit(c, w, h), step = .5, hill = (x: number) => h * .70 - 5 * Math.sin(x * .031 + .6) - 3.4 * Math.sin(x * .071 + 2), near = (x: number) => h * .87 - 3.2 * Math.sin(x * .026 + 2.4) - 1.4 * Math.sin(x * .085);
  for (let x = 0; x < w; x += step) {
    const t = calm((x / w) * 24), wave = (y: number, k: number) => h * y + 2.6 * Math.sin(x * .045 + k) + 1.2 * Math.sin(x * .11 + k * 2.3), put = (col: Rgb, y: number) => { g.fillStyle = css(col); g.fillRect(x, y, step + .3, h - y); };
    put(t.high, 0); put(mix(t.high, t.mid, .55), wave(.17, 0)); put(t.mid, wave(.32, 1.3)); put(mix(t.mid, t.low, .55), wave(.46, 2.9)); put(t.low, wave(.58, 4.1)); put(t.far, hill(x)); put(t.ground, near(x));
  }
  g.fillStyle = css(SNOW, .8); for (const [x, y] of [[.03, .16], [.066, .33], [.1, .1], [.137, .25], [.166, .13], [.018, .42], [.115, .44], [.862, .3], [.885, .12], [.915, .24], [.948, .09], [.968, .34], [.99, .2]]) { const r = .55 + (x * 97 % 1) * .4; g.beginPath(); g.arc(x * w, y * h, r, 0, 7); g.fill(); }
  // the way of the sun, a dot for every half hour
  for (let q = 5.5; q < 19; q += .5) { g.fillStyle = css(SNOW, .5); g.beginPath(); g.arc(q / 24 * w, orbY(q, h), .6, 0, 7); g.fill(); }
  for (const [x, s] of [[6, 21], [17, 15], [44, 17], [52, 23], [61, 14], [92, 13], [118, 19], [127, 13], [150, 16], [172, 22], [181, 15], [221, 18], [230, 24]]) { const X = x / 236 * w; g.fillStyle = css(tones(X / w * 24).tree); pine(g, X, near(X) + 2.5, s * h / 84); }
  const X = w * .845, t = tones(20.3); hut(g, X, near(X) + 2, 15 * h / 84, css(mix(t.tree, DARK, .4)), css(mix(t.ground, SNOW, .3)), true);
}
/** Height of sun and moon on the strip. */
export const orbY = (hour: number, h: number): number => h * (.60 - .44 * body(hour).up);

/** An evening the size of a stamp, with its sky, its weather and what one hears in it. */
export function paintStamp(c: HTMLCanvasElement, W: number, H: number, m: Moment, clock: number): void {
  const g = fit(c, W, H), pad = 5, w = W - pad * 2, h = H - pad * 2, hour = m.hour ?? clock, t = tones(hour), l = m.levels, on = (v?: number) => (v ?? 0) > .02;
  g.fillStyle = '#fbf4e6'; g.fillRect(0, 0, W, H); g.save(); g.translate(pad, pad); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  const layer = (col: Rgb, y: number, a: number, k: number) => { g.fillStyle = css(col); g.beginPath(); g.moveTo(-1, h + 1); for (let x = -1; x <= w + 1; x += 2) g.lineTo(x, y + a * Math.sin(x * .07 + k) + a * .4 * Math.sin(x * .19 + k)); g.lineTo(w + 1, h + 1); g.fill(); }, wet = on(m.rain) || m.snow > .5, dull = (x: Rgb) => (wet ? mix(x, mix(t.far, [150, 150, 158], .35), .42) : x);
  g.fillStyle = css(dull(t.high)); g.fillRect(0, 0, w, h); layer(dull(mix(t.high, t.mid, .6)), h * .18, 1.2, 0); layer(dull(t.mid), h * .34, 1.4, 1.6); layer(dull(t.low), h * .5, 1.3, 3);
  if (!t.day && !wet) { g.fillStyle = css(SNOW, .8); for (const [x, y] of [[.1, .16], [.27, .3], [.4, .1], [.55, .24], [.9, .12]]) g.fillRect(x * w, y * h, 1, 1); }
  if (!on(m.rain)) { const b = body(hour), x = w * (.2 + .6 * (b.sun ? (hour - 5) / 14 : ((hour + 5) % 24) / 10)), y = h * (.52 - .32 * b.up); g.fillStyle = css(b.sun ? [255, 238, 200] : [244, 233, 206], m.snow > .5 ? .55 : 1); g.beginPath(); if (b.sun) g.arc(x, y, 5, 0, 7); else { g.arc(x, y, 4.6, .5, 4.6); g.arc(x + 2.6, y - 1.7, 4, 3.7, 1.4, true); } g.fill(); }
  const tree = css(t.tree);
  if (on(l.waves)) { // the sea instead of the garden
    const sea = mix(t.mid, DARK, .42); for (let i = 0; i < 4; i++) { const y = h * (.6 + i * .115); g.fillStyle = css(mix(sea, t.day ? SNOW : t.low, .06 + .05 * i)); g.fillRect(0, y, w, h); g.strokeStyle = css(SNOW, .3 + i * .13); g.lineWidth = .8; g.beginPath(); for (let x = -8 + (i % 2) * 6; x < w + 10; x += 12) { g.moveTo(x, y); g.quadraticCurveTo(x + 5, y + 2.6, x + 10, y); } g.stroke(); }
  } else { layer(t.far, h * .62, 2.4, 4.2); layer(t.ground, h * .82, 1.2, 1); g.fillStyle = tree; for (const [x, s] of [[.07, 21], [.18, 15], [.93, 24], [.83, 14]]) pine(g, w * x, h * .88, s); }
  if (on(l.train)) { const y = h * .74; g.fillStyle = css(DARK); for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(w * .1 + i * 14.5, y - 6.5, 13.5, 6.5, 1); g.fill(); } g.fillStyle = LIT; for (let i = 0; i < 12; i++) g.fillRect(w * .1 + 2 + Math.floor(i / 3) * 14.5 + (i % 3) * 3.7, y - 4.7, 2.2, 2); g.fillStyle = css(DARK, .6); g.fillRect(0, y, w, .8); }
  if (on(l.fire)) { const x = w * .6, y = h * .89; hut(g, x, y, 17, css(mix(t.tree, DARK, .5)), css(mix(t.ground, SNOW, .4)), true); g.strokeStyle = css(SNOW, .55); g.lineWidth = 1.3; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 4.7, y - 19); g.bezierCurveTo(x + 2, y - 23, x + 8, y - 25, x + 5, y - 30); g.stroke(); }
  if (on(l.birds)) { g.strokeStyle = css(t.day ? DARK : SNOW, .75); g.lineWidth = 1; for (const [x, y, s] of [[.3, .3, 4], [.42, .22, 3], [.5, .36, 3.4]]) { g.beginPath(); g.moveTo(w * x - s, h * y - s * .3); g.quadraticCurveTo(w * x - s * .4, h * y - s * .7, w * x, h * y); g.quadraticCurveTo(w * x + s * .4, h * y - s * .7, w * x + s, h * y - s * .3); g.stroke(); } }
  if (on(l.crickets)) { g.fillStyle = LIT; for (const [x, y] of [[.27, .84], [.34, .7], [.44, .88], [.5, .76], [.74, .8]]) { g.beginPath(); g.arc(w * x, h * y, .95, 0, 7); g.fill(); } }
  if (on(l.cafe)) { const x = w * .36, y = h * .93; g.fillStyle = css(SNOW); g.beginPath(); g.moveTo(x - 6, y - 7); g.lineTo(x + 6, y - 7); g.quadraticCurveTo(x + 5.5, y, x, y); g.quadraticCurveTo(x - 5.5, y, x - 6, y - 7); g.fill(); g.strokeStyle = css(SNOW); g.lineWidth = 1.2; g.beginPath(); g.arc(x + 6.5, y - 4.6, 2, -1.5, 1.7); g.stroke(); g.lineWidth = .8; g.beginPath(); for (const d of [-2, 2]) { g.moveTo(x + d, y - 9); g.bezierCurveTo(x + d - 2, y - 11, x + d + 2, y - 12.5, x + d, y - 14.5); } g.stroke(); }
  if (on(m.rain)) { g.strokeStyle = css(SNOW, .62); g.lineWidth = .8; g.beginPath(); const n = Math.round(12 + m.rain * 26); for (let i = 0; i < n; i++) { const x = (i * 37.7) % (w + 6), y = (i * 23.3) % h; g.moveTo(x, y); g.lineTo(x - 1.7, y + 5.5); } g.stroke(); }
  if (on(m.snow)) { g.fillStyle = css([255, 253, 248], .92); const n = Math.round(8 + m.snow * 34); for (let i = 0; i < n; i++) { g.beginPath(); g.arc((i * 29.3 + 5) % w, (i * 17.9 + 3) % h, i % 4 ? .7 : 1.15, 0, 7); g.fill(); } }
  g.restore(); perforate(g, W, H);
}
/** Holes along the edge, as if torn from a sheet. */
function perforate(g: G, W: number, H: number): void {
  g.globalCompositeOperation = 'destination-out'; const nx = Math.round(W / 6.4), ny = Math.round(H / 6.4), r = 1.75;
  g.beginPath(); for (let i = 0; i <= nx; i++) for (const y of [0, H]) { g.moveTo(i * W / nx + r, y); g.arc(i * W / nx, y, r, 0, 7); } for (let i = 1; i < ny; i++) for (const x of [0, W]) { g.moveTo(x + r, i * H / ny); g.arc(x, i * H / ny, r, 0, 7); } g.fill(); g.globalCompositeOperation = 'source-over';
}
