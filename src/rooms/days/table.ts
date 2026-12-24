// The two open pages of the painted album: the day's record on the left, on the right the latest prints, or the six days before as long as
// there are none. Drawn flat; the stage lays them into the perspective and the light of the room.
import type { Stage } from '../../stage/stage.ts';
import type { Light, Quad, SceneArt } from '../../stage/types.ts';
import { album, inside, openUp, picOf } from '../../album/state.ts';
import { read } from '../../album/save.ts';
import { paintDay, dayNow } from '../../days/index.tsx';
import { seeded, type Day } from '../../days/model.ts';
import { dayAt, days, firstDay } from '../../days/state.ts';
import { hourNow, lightAt, scene } from '../../scene/state.ts';
import { lately } from './lately.ts';

/** The pages as they lie there, from edge to edge. The painter's own marks end a little earlier. */
const PAGE: Record<'pageL' | 'pageR', Quad> = { pageL: [[524, 694], [884, 704], [884, 816], [478, 808]], pageR: [[904, 706], [1200, 698], [1306, 804], [904, 816]] };
/** A page seen from above. One unit is a third of a painted pixel across, and from this low nearly an eighth of one down. */
const W = 1040, H = 880, WIDE = 414, HIGH = 122;
type Way = [x: number, y: number];

const said = (key: string) => { const [, m, d] = key.split('-').map(Number); return `${m} 月 ${d} 日`; };

/** One page, exactly as large as it will be on the screen: nothing in it is made smaller a second time. */
function sheet(k: number): [HTMLCanvasElement, CanvasRenderingContext2D] { const c = document.createElement('canvas'); c.width = Math.round(WIDE * k); c.height = Math.round(HIGH * k); const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.scale(c.width / W, c.height / H); return [c, g]; }
function shade(g: CanvasRenderingContext2D, k: number, [x, y]: Way): void { g.shadowColor = 'rgba(46, 26, 14, .5)'; g.shadowBlur = 3 * k; g.shadowOffsetX = x * k; g.shadowOffsetY = y * k; }
function record(g: CanvasRenderingContext2D, k: number, from: Way, d: Day, x: number, y: number, size: number): void {
  const c = document.createElement('canvas'); paintDay(c, d, { size: Math.max(120, Math.round(size * .7)), label: false }); g.save(); shade(g, k, from); g.fillStyle = '#0b0a09'; g.beginPath(); g.arc(x, y, size / 2 - 3, 0, 7); g.fill(); g.restore(); g.drawImage(c, x - size / 2, y - size / 2, size, size);
}
function pen(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, turn: number): void { g.save(); g.translate(x, y); g.rotate(turn); g.fillStyle = 'rgba(52, 36, 28, .82)'; g.font = `700 ${size}px "Cabin Serif", "Songti SC", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 0); g.restore(); }
/** Small pictures lose their edges when they are made smaller; this gives them back. */
function crisp(c: HTMLCanvasElement, g: CanvasRenderingContext2D, much = .38): void {
  const w = c.width, h = c.height, d = g.getImageData(0, 0, w, h), p = d.data, q = new Uint8ClampedArray(p), row = w * 4; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = (y * w + x) * 4; if (q[i + 3] < 250) continue; for (let j = i; j < i + 3; j++) p[j] = q[j] * (1 + 4 * much) - much * (q[j - 4] + q[j + 4] + q[j - row] + q[j + row]); } g.putImageData(d, 0, 0);
}
async function left(k: number, from: Way, d: Day): Promise<HTMLCanvasElement> { const [c, g] = sheet(k); await document.fonts.load('700 40px "Cabin Serif"', said(d.key)); record(g, k, from, d, W * .53, H * .44, 600); pen(g, said(d.key), W * .53, H * .885, 72, -.012); return c; }
function before(k: number, from: Way, list: Day[]): HTMLCanvasElement | null {
  if (!list.length) return null; const [c, g] = sheet(k); list.forEach((d, i) => { const r = seeded(`lies ${d.key}`), x = W * (.2 + .27 * (i % 3)) + (r() - .5) * 22, y = H * (i < 3 ? .24 : .7) + (r() - .5) * 20; record(g, k, from, d, x, y, 250); pen(g, String(Number(d.key.slice(8))), x, y + 178, 66, (r() - .5) * .08); }); return c;
}
/** Two prints at most, so large that one can see what is on them: the older one straight, the newer half over it. */
async function prints(k: number, from: Way, list: { id: string; url: string; shape: number }[]): Promise<HTMLCanvasElement> {
  const pics = await Promise.all(list.map((s) => read(s.url).catch(() => null))), [c, g] = sheet(k), lie = list.length > 1 ? [[.6, .6, .07], [.4, .39, 0]] : [[.5, .5, .045]];
  for (let i = list.length - 1; i >= 0; i--) {
    const im = pics[i]; if (!im) continue; const [x, y, turn] = lie[i], w = 690, h = w / 1.6, m = 24, foot = 66, r = seeded(`pen ${list[i].id}`); g.save(); g.translate(W * x, H * y); g.rotate(turn); const X = -w / 2 - m, Y = -(h + m + foot) / 2, fw = w + 2 * m, fh = h + m + foot; g.save(); shade(g, k, from); g.fillStyle = '#fffaf0'; g.fillRect(X, Y, fw, fh); g.restore();
    const s = Math.max(w / im.naturalWidth, h / im.naturalHeight), pw = w / s, ph = h / s; g.drawImage(im, (im.naturalWidth - pw) / 2, (im.naturalHeight - ph) / 2, pw, ph, -w / 2, Y + m, w, h); g.strokeStyle = 'rgba(126, 84, 44, .5)'; g.lineWidth = 3; g.strokeRect(X, Y, fw, fh);
    g.strokeStyle = 'rgba(52, 36, 28, .62)'; g.lineWidth = 8; g.lineCap = 'round'; for (let n = 0, a = -w / 2 + 12; n < 3; n++) { const b = a + 40 + r() * 70; g.beginPath(); g.moveTo(a, Y + m + h + foot / 2 + (r() - .5) * 12); g.lineTo(b, Y + m + h + foot / 2 + (r() - .5) * 12); g.stroke(); a = b + 22; } g.restore();
  }
  crisp(c, g); return c;
}

let laid = '', on: Stage | null = null, held: SceneArt | null = null;
/** Keeps the painted pages up to date. Called four times a second: it only works when something on them has changed. */
export function layTable(stage: Stage): void {
  const art = stage.art; if (stage.scene !== 'days' || !art) return; if (held !== art) { held = art; for (const n of ['pageL', 'pageR'] as const) if (art.spots[n]) art.spots[n].quad = PAGE[n]; }
  openUp(); if (!album.get().ready) return; const now = Date.now(), list = inside().slice(0, 2), s = scene.get(), l = lightAt(hourNow(s.hour)), light: Light = l, k = Math.round(stage.scale * Math.min(2, devicePixelRatio || 1) * 1.1 * 12) / 12;
  const key = [...list.map((x) => x.id), days.get().rev, Math.floor(now / 6e5), light, k].join(' '); if (key === laid && on === stage) return; laid = key; on = stage;
  const from: Way = light === 'night' || light === 'dusk' ? [2.4, .6] : [1.6, 1.8], all = lately(now, dayAt, firstDay(now), dayNow(now));
  void Promise.all([left(k, from, all[0]), list.length ? prints(k, from, list.map((x) => ({ id: x.id, url: picOf(x), shape: 1.6 }))) : before(k, from, all.slice(1))]).then(([a, b]) => { if (laid !== key || on !== stage) return; stage.put('pageL', a); stage.put('pageR', b); });
}
