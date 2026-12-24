// The sleeve she holds: drawn here, lit like the blank one in the painting, and handed to the stage. A new record slides in before the old one.
import { hourNow, roomLight, scene } from '../../scene/state.ts';
import { pictures } from '../../scene/covers.ts';
import { theStage, wake } from '../../scene/look.ts';
import type { Stage } from '../../stage/stage.ts';
import { thumb } from '../../lib/thumb.ts';
import type { Item } from './stock.ts';

const N = 640, TIME = 300, SPOT = 'shop.sleeve'; // the name with the room in front belongs to this painting alone
const sheet = () => { const c = document.createElement('canvas'); c.width = c.height = N; return c; };
const face = async (cover: string | undefined, title: string, artist?: string) => (await pictures({ cover: thumb(cover, 384), title, artist })).full;

/** A paper band round the left edge, as on Japanese records. The name of a playlist stands on it. */
function band(g: CanvasRenderingContext2D, text: string): void {
  const w = N * .17, size = N * .105, max = Math.floor((N - size) / (size * 1.08)), s = [...text], show = s.length > max ? [...s.slice(0, max - 1), '…'] : s;
  g.fillStyle = 'rgba(20, 12, 6, .35)'; g.fillRect(w, 0, 5, N); g.fillStyle = '#efe3ca'; g.fillRect(0, 0, w, N); g.fillStyle = '#2b231c'; g.font = `700 ${size}px 'Cabin Serif', 'Songti SC', serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  show.forEach((c, i) => { const y = size * (.95 + i * 1.08); if (c === '…' || /[\x21-\x7e]/.test(c)) { g.save(); g.translate(w / 2, y); g.rotate(Math.PI / 2); g.fillText(c, 0, 0); g.restore(); } else g.fillText(c, w / 2, y); });
}
async function print(i: Item): Promise<HTMLCanvasElement> {
  if (i.kind === 'album') return face(i.cover, i.title, i.by.split(' / ')[0] || undefined);
  const covers = i.cover ? [i.cover] : i.covers ?? [], c = sheet(), g = c.getContext('2d')!, all = await Promise.all(covers.length ? covers.map((x) => face(x, i.title)) : [face(undefined, i.title)]), h = N / 2, q = (im: HTMLCanvasElement, x: number, y: number, w: number, t: number) => { const s = Math.max(w, t), k = im.width / s; g.drawImage(im, (s - w) / 2 * k, (s - t) / 2 * k, w * k, t * k, x, y, w, t); };
  g.imageSmoothingQuality = 'high';
  if (all.length === 1) q(all[0], 0, 0, N, N); else if (all.length === 2) all.forEach((im, k) => q(im, k * h, 0, h, N)); else if (all.length === 3) { q(all[0], 0, 0, h, N); q(all[1], h, 0, h, h); q(all[2], h, h, h, h); } else all.forEach((im, k) => q(im, (k % 2) * h, k > 1 ? h : 0, h, h));
  if (covers.length) band(g, i.title); return c;
}

/** Colour of the light on the blank sleeve, near the lamps and away from them, measured in the paintings. */
const LIGHT = { day: ['#fffaf2', '#ece0d4'], dusk: ['#fff4e2', '#e6d0bb'], night: ['#fff0d6', '#d9b48c'], dim: ['#c9b08e', '#8a7054'] };
const lightNow = () => roomLight(hourNow(scene.get().hour));

const out = sheet(); let on: HTMLCanvasElement | null = null, under: HTMLCanvasElement | null = null, at = 0, id = 0, want = '', token = 0, seen: Stage | null = null;
function paint(): void {
  id = 0; const st = theStage(); if (!st) return; if (!on) { st.put(SPOT, null); return; }
  const g = out.getContext('2d')!, p = Math.min(1, (performance.now() - at) / TIME), e = 1 - (1 - p) ** 3; g.imageSmoothingQuality = 'high'; g.globalCompositeOperation = 'source-over';
  if (under && p < 1) { const x = -N * (1 - e); g.drawImage(under, 0, 0, N, N); g.fillStyle = `rgba(16, 8, 4, ${.34 * (1 - e * e)})`; g.fillRect(0, 0, N, N); g.save(); g.shadowColor = 'rgba(0, 0, 0, .7)'; g.shadowBlur = 30; g.drawImage(on, x, 0, N, N); g.restore(); } else g.drawImage(on, 0, 0, N, N);
  const [near, far] = LIGHT[lightNow()], l = g.createLinearGradient(0, 0, N, N); l.addColorStop(0, near); l.addColorStop(1, far); g.globalCompositeOperation = 'multiply'; g.fillStyle = l; g.fillRect(0, 0, N, N);
  st.put(SPOT, out); if (p < 1) { wake(200); id = requestAnimationFrame(paint); } else under = null;
}
/** Put this into her hands; null leaves the plain sleeve of the painting. Called as often as one likes. */
export async function hold(i: Item | null): Promise<void> {
  const st = theStage(), face = i ? `${i.key}\n${i.cover ?? i.covers?.join() ?? ''} ${i.title}\n` : '', key = i ? face + lightNow() : ''; if (!st || (key === want && st === seen)) return;
  const same = !!i && want.startsWith(`${i.key}\n`), fresh = st !== seen, lit = !!i && want.startsWith(face) && !fresh /* only the light has changed */; want = key; seen = st; const my = ++token, next = i && (lit && on ? on : await print(i)); if (my !== token) return;
  under = on && next && !same && !fresh ? on : null; on = next; at = under ? performance.now() : 0; cancelAnimationFrame(id); paint();
}
