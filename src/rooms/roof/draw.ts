// The hand that draws the stars: one canvas over the painting. It draws at full pace only while something changes, otherwise a slow
// twinkle twelve times a second, and nothing at all while nobody can see it.
import { onMap, mapNow } from '../../scene/look.ts';
import { bridge } from '../../bridge/index.ts';
import type { SceneArt, StyleId } from '../../stage/types.ts';
import { seeded } from '../../days/model.ts';
import { AREA, dust, type P } from './sky.ts';

const TAU = Math.PI * 2, IVORY = '#f3ead6', ART = import.meta.env.BASE_URL === '/' ? '/art' : './art';
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), both = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };

/** `r` in pixels of the painting, `a` how far it has come out. `rays`: it stays, and has four thin strokes. */
export interface Dot { key: string; x: number; y: number; r: number; hex: string; a: number; rays: boolean }

/** Everything that stands in front of the sky: roofs, telescope, she herself. */
async function holeOf(style: StyleId, art: SceneArt): Promise<HTMLCanvasElement | null> {
  const pic = async (u: string) => { const r = await fetch(`${ART}/${u}`); if (!r.ok) throw new Error(u); return createImageBitmap(await r.blob()); };
  try {
    const [mask, ...figures] = await Promise.all([pic('ink/roof/mask.png'), ...art.layers.map((l) => pic(`${style}/roof/${l.id}-night.webp`))]), c = document.createElement('canvas'), k = mask.width / art.size[0]; c.width = Math.round(AREA[0] * k); c.height = Math.round(AREA[1] * k); // both sets of paintings share one drawing, and so one outline
    const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(mask, 0, 0); const d = g.getImageData(0, 0, c.width, c.height); for (let i = 0; i < d.data.length; i += 4) d.data[i + 3] = d.data[i]; g.putImageData(d, 0, 0);
    g.globalCompositeOperation = 'destination-out'; art.layers.forEach((l, i) => g.drawImage(figures[i], l.box[0] * k, l.box[1] * k, l.box[2] * k, l.box[3] * k)); return c;
  } catch (e) { console.warn('sky', e); return null; }
}

export function createPainter(canvas: HTMLCanvasElement) {
  const g = canvas.getContext('2d')!, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, specks = dust(170); let S = 1, hole: HTMLCanvasElement | null = null, dead = false, stars: Dot[] = [], air = 0, goal = 0, powder = 0, wanted = 0, over: string | null = null, falls: { at: number; from: P; to: P }[] = [];
  const out = new Map<string, number>(), hot = new Map<string, number>(); let first = true, last = 0, until = 0, id = 0, nap: ReturnType<typeof setTimeout> | undefined, visible = true;
  const size = () => { const k = mapNow().k * Math.min(2, devicePixelRatio || 1), s = Math.min(k, Math.sqrt(3.2e6 / (AREA[0] * AREA[1]))), w = Math.round(AREA[0] * s), h = Math.round(AREA[1] * s); if (canvas.width === w && canvas.height === h) return; canvas.width = w; canvas.height = h; S = w / AREA[0]; wake(80); };
  let fit: ReturnType<typeof setTimeout> | undefined; const offs = [onMap(() => { clearTimeout(fit); fit = setTimeout(size, 160); }), bridge.window.onVisible((v) => { visible = v; wake(80); })], see = () => wake(80); document.addEventListener('visibilitychange', see);

  /** A dab of gouache, not quite round, and the four thin strokes some of them get. Every star keeps its own hand. */
  const shapes = new Map<string, { dab: Path2D; rays: Path2D; phase: number }>();
  function shape(key: string): { dab: Path2D; rays: Path2D; phase: number } {
    let s = shapes.get(key); if (s) return s; const r = seeded(`dab ${key}`), dab = new Path2D(), rays = new Path2D(); r(); const pts = Array.from({ length: 9 }, (_, i): P => { const a = (i + (r() - .5) * .5) / 9 * TAU, d = 1 + (r() - .5) * .26; return [Math.cos(a) * d, Math.sin(a) * d]; }), half = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    dab.moveTo(...half(pts[8], pts[0])); pts.forEach((q, i) => dab.quadraticCurveTo(...q, ...half(q, pts[(i + 1) % 9]))); dab.closePath();
    const turn = r() * TAU / 18; for (let i = 0; i < 4; i++) { const a = turn + i * TAU / 4 + (r() - .5) * .14, long = 3 * (.86 + .3 * r()), c = Math.cos(a), q = Math.sin(a), w = .34; rays.moveTo(-q * w, c * w); rays.quadraticCurveTo(c * .95 - q * .1, q * .95 + c * .1, c * long, q * long); rays.quadraticCurveTo(c * .95 + q * .1, q * .95 - c * .1, q * w, -c * w); rays.closePath(); }
    shapes.set(key, (s = { dab, rays, phase: r() * TAU })); return s;
  }
  function star(key: string, x: number, y: number, r: number, hex: string, a: number, rays = false): void {
    if (a < .01) return; const s = shape(key); g.save(); g.translate(x, y); g.scale(r, r); g.globalAlpha = a; g.fillStyle = hex; if (rays) g.fill(s.rays); g.fill(s.dab); g.restore();
  }
  function fall(f: (typeof falls)[number], t: number): boolean {
    const p = (t - f.at) / 1500; if (p > 2.1) return false; const [x0, y0] = f.from, [x1, y1] = f.to, head = both(Math.min(1, p * .62 + .38 * p ** 2)), tail = clamp(p < 1 ? head - .42 * Math.min(1, p * 2.4) : .58 + .42 * both((p - 1) / 1.1)), X = (k: number) => x0 + (x1 - x0) * k, Y = (k: number) => y0 + (y1 - y0) * k, a = p < 1 ? Math.min(1, p * 6) : 1 - both((p - 1) / 1.1), len = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / len, ny = (x1 - x0) / len, w = p < 1 ? 1.7 : 1.1;
    const c = g.createLinearGradient(X(tail), Y(tail), X(head), Y(head)); c.addColorStop(0, '#f6ead000'); c.addColorStop(1, '#f9f0dc'); g.fillStyle = c; g.globalAlpha = a * (p < 1 ? .95 : .55); g.beginPath(); g.moveTo(X(tail), Y(tail)); g.lineTo(X(head) + nx * w, Y(head) + ny * w); g.lineTo(X(head) - nx * w, Y(head) - ny * w); g.fill(); return true;
  }

  function draw(t: number): void {
    const dt = Math.min(.1, (t - last) / 1000); last = t; let busy = false; const near = (v: number, to: number, rate: number) => { const n = Math.abs(to - v) < .004 ? to : v + (to - v) * Math.min(1, dt * rate); if (n !== to) busy = true; return n; };
    air = first ? goal : near(air, goal, 1.5); powder = first ? wanted : near(powder, wanted, 1.5); if (over && !hot.has(over)) hot.set(over, 0); for (const [k, v] of hot) { const n = near(v, k === over ? 1 : 0, 11); if (n || k === over) hot.set(k, n); else hot.delete(k); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, canvas.width, canvas.height); g.setTransform(S, 0, 0, S, 0, 0);
    if (powder > .01) { g.fillStyle = IVORY; for (const [i, s] of specks.entries()) { g.globalAlpha = powder * s.a * (calm ? 1 : .8 + .2 * Math.sin(t / 1700 + i * 2.4)); g.beginPath(); g.arc(s.x, s.y, Math.max(s.r, .6 / S), 0, TAU); g.fill(); } }
    for (const s of stars) { const p = shape(s.key).phase, h = hot.get(s.key) ?? 0, a = near(first ? s.a : out.get(s.key) ?? 0, s.a, 1.6), blink = calm ? 0 : Math.sin(t / (900 + 130 * (p % 3)) + p) * .5 + Math.sin(t / (370 + 60 * p) + p * 2) * .3; out.set(s.key, a); star(s.key, s.x, s.y, s.r * (.5 + .5 * a) * (1 + .4 * h), s.hex, clamp(air * a * (.88 + .12 * blink + .12 * h)), s.rays); }
    if (falls.length) { falls = falls.filter((f) => fall(f, t)); busy = true; }
    if (hole) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(hole, 0, 0, canvas.width, canvas.height); }
    if (busy) until = Math.max(until, t + 60); first = false;
  }
  const can = () => !dead && visible && !document.hidden && (air + goal + powder + wanted > .01 || falls.length > 0 || first);
  function loop(): void { id = 0; if (!can()) { if (!dead) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); } return; } const t = performance.now(); draw(t); if (t < until) id = requestAnimationFrame(loop); else if (!calm) { clearTimeout(nap); nap = setTimeout(() => { nap = undefined; if (!id) id = requestAnimationFrame(loop); }, 84); } }
  function wake(ms: number): void { until = Math.max(until, performance.now() + ms); if (!id && !dead) { clearTimeout(nap); id = requestAnimationFrame(loop); } }
  size();

  return {
    async mask(style: StyleId, art: SceneArt): Promise<void> { const h = await holeOf(style, art); if (!dead && h) { hole = h; wake(80); } },
    set(s: Dot[]): void { stars = s; const keys = new Set(s.map((x) => x.key)); for (const k of out.keys()) if (!keys.has(k)) out.delete(k); wake(200); },
    /** How much of the stars and of the dust between them the air lets through, 0…1. */
    light(a: number, d: number): void { if (a === goal && d === wanted) return; goal = a; wanted = d; wake(200); },
    point(key: string | null): void { if (key === over) return; over = key; wake(200); },
    fall(from: P, to: P): void { falls.push({ at: performance.now(), from, to }); wake(3200); },
    /** The sky as it stands, onto a photo. */
    photo(c: CanvasRenderingContext2D): void { draw(performance.now()); c.drawImage(canvas, 0, 0, AREA[0], AREA[1]); wake(80); },
    stop(): void { dead = true; cancelAnimationFrame(id); clearTimeout(nap); clearTimeout(fit); for (const f of offs) f(); document.removeEventListener('visibilitychange', see); },
  };
}
export type Painter = ReturnType<typeof createPainter>;
