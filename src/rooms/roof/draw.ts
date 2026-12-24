// The hand that draws the sky: one canvas over the painting. It draws at full pace only while something moves, otherwise a slow
// twinkle twelve times a second, and nothing at all while nobody can see it.
import { onMap, mapNow } from '../../scene/look.ts';
import { bridge } from '../../bridge/index.ts';
import type { SceneArt, StyleId } from '../../stage/types.ts';
import { seeded } from '../../days/model.ts';
import { AREA, type P } from './sky.ts';

const TURN = 1672, TAU = Math.PI * 2, IVORY = '#f3ead6', WARM = '#fdf6e8', CHALK = '#ffffff', ART = import.meta.env.BASE_URL === '/' ? '/art' : './art';
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (t: number) => { const x = clamp(t); return 1 - (1 - x) ** 3; }, both = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };

/** `a`: how far it has come out in the evening. Until then the day is a point of chalk on the sky. `rays`: today and the fullest days of the month. */
export interface Dot { key: string; x: number; y: number; /** Pixels of the painting. */ r: number; hex: string; a: number; rays: boolean }
export interface Sky { id: string; stars: Dot[]; links: [number, number][]; wishes: { id: number; x: number; y: number; lit: boolean }[]; today: string | null; dust: { x: number; y: number; r: number; a: number; hex: string }[]; /** Which month of the year is overhead, in turns. */ turn: number; /** How dark it is, 0…1. */ dark: number }
export interface Air { /** Lines and stars, the dust between them, 0…1. */ stars: number; dust: number }
export interface Fall { from: P; to: P }

/** Two colours of paint stirred together, `t` of the second. */
export function stir(a: string, b: string, t: number): string { const n = (h: string, i: number) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16); return '#' + [0, 1, 2].map((i) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * t).toString(16).padStart(2, '0')).join(''); }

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
  const g = canvas.getContext('2d')!, calm = matchMedia('(prefers-reduced-motion: reduce)').matches; let S = 1, hole: HTMLCanvasElement | null = null, dead = false;
  const out = new Map<string, number>(); let string: { from: P; to: P } | null = null, pull = 0; let now: Sky | null = null, old: { sky: Sky; dir: number } | null = null, slid = -1e9, dir = 0, turn = 0, turnFrom = 0; const born = new Map<string, number>(), hot = new Map<string, number>(), was = new Map<string, P>(); let moved = -1e9, over: string | null = null, falls: { at: number; from: P; to: P; ms: number }[] = [];
  let air: Air = { stars: 0, dust: 0 }, goal: Air = { stars: 0, dust: 0 }, beat = 0, beats = false, first = true, last = 0, until = 0, id = 0, nap: ReturnType<typeof setTimeout> | undefined, visible = true;
  const dust = document.createElement('canvas');

  // ── size ──
  const size = () => { const k = mapNow().k * Math.min(2, devicePixelRatio || 1), s = Math.min(k, Math.sqrt(3.2e6 / (AREA[0] * AREA[1]))), w = Math.round(AREA[0] * s), h = Math.round(AREA[1] * s); if (canvas.width === w && canvas.height === h) return; canvas.width = w; canvas.height = h; S = w / AREA[0]; powder(); wake(80); };
  let fit: ReturnType<typeof setTimeout> | undefined; const offs = [onMap(() => { clearTimeout(fit); fit = setTimeout(size, 160); }), bridge.window.onVisible((v) => { visible = v; wake(80); })], see = () => wake(80); document.addEventListener('visibilitychange', see);
  /** The dust is painted once per month and size, one whole turn of it. */
  function powder(): void {
    dust.width = Math.round(TURN * S); dust.height = Math.round(AREA[1] * S); if (!now) return; const d = dust.getContext('2d')!; d.setTransform(S, 0, 0, S, 0, 0);
    for (const s of now.dust) { d.fillStyle = stir(WARM, s.hex, .55); d.globalAlpha = s.a; d.beginPath(); d.arc(s.x * TURN, s.y, Math.max(s.r, .7 / S), 0, TAU); d.fill(); }
  }

  // ── one star ──
  /** A dab of gouache, not quite round, and the four thin strokes some of them get. Every day keeps its own hand. */
  const shapes = new Map<string, { dab: Path2D; rays: Path2D }>();
  function shape(key: string): { dab: Path2D; rays: Path2D } {
    let s = shapes.get(key); if (s) return s; const r = seeded(`dab ${key}`), dab = new Path2D(), rays = new Path2D(); r(); const pts = Array.from({ length: 9 }, (_, i): P => { const a = (i + (r() - .5) * .5) / 9 * TAU, d = 1 + (r() - .5) * .26; return [Math.cos(a) * d, Math.sin(a) * d]; }), half = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    dab.moveTo(...half(pts[8], pts[0])); pts.forEach((q, i) => dab.quadraticCurveTo(...q, ...half(q, pts[(i + 1) % 9]))); dab.closePath();
    const turn = r() * TAU / 18; for (let i = 0; i < 4; i++) { const a = turn + i * TAU / 4 + (r() - .5) * .14, long = 2.2 * (.86 + .3 * r()), c = Math.cos(a), q = Math.sin(a), w = .34; rays.moveTo(-q * w, c * w); rays.quadraticCurveTo(c * .95 - q * .1, q * .95 + c * .1, c * long, q * long); rays.quadraticCurveTo(c * .95 + q * .1, q * .95 - c * .1, q * w, -c * w); rays.closePath(); }
    shapes.set(key, (s = { dab, rays })); return s;
  }
  function star(key: string, x: number, y: number, r: number, hex: string, a: number, rays = false): void {
    if (a < .01) return; const s = shape(key); g.save(); g.translate(x, y); g.scale(r, r); g.globalAlpha = a; g.fillStyle = hex; if (rays) g.fill(s.rays); g.fill(s.dab); g.globalAlpha = a * .3; g.strokeStyle = stir(hex, '#2a2030', .8); g.lineWidth = .24; g.stroke(s.dab); g.restore();
  }
  /** By day: the same dab in chalk, and a ring round today. */
  function chalk(key: string, x: number, y: number, r: number, a: number, ring: boolean): void {
    if (a < .01) return; const R = 2 + 2 * clamp((r - 1.6) / 3.2); g.save(); g.translate(x, y); g.globalAlpha = a * .75; g.fillStyle = CHALK; g.scale(R, R); g.fill(shape(key).dab); g.restore();
    if (ring) { g.globalAlpha = a * .7; g.strokeStyle = CHALK; const w = g.lineWidth; g.lineWidth = 1.2; g.beginPath(); g.ellipse(x, y, R + 5.6, R + 5.1, -.5, .5, .5 + TAU * .965); g.stroke(); g.lineWidth = w; }
  }
  /** A wish is written like a changing star on an old chart: a point in a ring. */
  function wish(x: number, y: number, lit: boolean, a: number, t: number, grow: number, dark: number): void {
    const p = lit ? .5 + .5 * Math.sin(t / 1900) : 0; g.globalAlpha = a * (lit ? 1 : .8); g.fillStyle = g.strokeStyle = stir(CHALK, lit ? '#f0c9b4' : '#e2bfae', dark); g.beginPath(); g.arc(x, y, (lit ? 2.5 : 1.9) * grow, 0, TAU); g.fill();
    g.lineWidth = 1.15; g.globalAlpha = a * (lit ? .85 : .5); g.beginPath(); g.arc(x, y, (6.4 + p * 1.3) * grow, 0, TAU); g.stroke();
  }
  const phase = new Map<string, number>(), ph = (k: string) => { let v = phase.get(k); if (v == null) phase.set(k, (v = seeded(`blink ${k}`)() * TAU)); return v; };
  const place = (s: Dot, t: number): P => { const w = was.get(s.key), k = both((t - moved) / 620); return w && k < 1 ? [w[0] + (s.x - w[0]) * k, w[1] + (s.y - w[1]) * k] : [s.x, s.y]; };

  const come = (s: Dot) => out.get(s.key) ?? s.a;
  function sky(m: Sky, t: number, shift: number, alpha: number, live: boolean): void {
    const at = m.stars.map((s) => place(s, t)), born1 = m.stars.map((s) => (live ? ease((t - (born.get(s.key) ?? 0)) / 520) : 1)); g.save(); g.translate(shift, 0); g.lineCap = 'round';
    for (const [n, [i, j]] of m.links.entries()) { // the lines keep a little away from the stars, as on a chart
      const a = m.stars[i], b = m.stars[j], k = live ? both((t - Math.max(born.get(a.key) ?? 0, born.get(b.key) ?? 0) - 240) / 520) : 1, [x0, y0] = at[i], [x1, y1] = at[j], d = Math.hypot(x1 - x0, y1 - y0) || 1, gap = (s: Dot) => (s.rays && s.a > .3 ? s.r * 2.4 : s.r) + (s.key === m.today && s.a < .7 ? 8 : 4), r0 = gap(a), r1 = gap(b); if (k <= 0 || d < r0 + r1 + 4) continue;
      const near = Math.max(hot.get(a.key) ?? 0, hot.get(b.key) ?? 0), dark = Math.min(come(a), come(b)), e0 = r0 / d, e1 = e0 + (1 - r1 / d - e0) * k, line = () => { g.beginPath(); g.moveTo(x0 + (x1 - x0) * e0, y0 + (y1 - y0) * e0); g.lineTo(x0 + (x1 - x0) * e1, y0 + (y1 - y0) * e1); g.stroke(); };
      if (dark > .01) { g.strokeStyle = IVORY; g.lineWidth = Math.max(1, .95 / S); g.globalAlpha = alpha * dark * (.27 + .3 * near); line(); }
      if (dark < .99) { g.strokeStyle = CHALK; g.lineWidth = Math.max(1.2, 1.1 / S); g.globalAlpha = alpha * (1 - dark) * (.3 + .3 * near); line(); g.globalAlpha *= .5; g.setLineDash([5 + n % 4 * 3, 3 + n % 3 * 2, 13, 2]); line(); g.setLineDash([]); } // chalk does not take everywhere
    }
    m.stars.forEach((s, i) => {
      const p = ph(s.key), h = hot.get(s.key) ?? 0, mine = live && s.key === m.today ? beat * (.5 + .5 * Math.sin(t / 1150)) : 0, blink = calm ? 0 : Math.sin(t / (900 + 130 * (p % 3)) + p) * .5 + Math.sin(t / (370 + 60 * p) + p * 2) * .3, k = born1[i], a = come(s), r = s.r * (.4 + .6 * k) * (1 + .28 * h + .2 * mine);
      star(s.key, at[i][0], at[i][1], r, stir(WARM, s.hex, .45), clamp(alpha * k * a * (.9 + .1 * blink + .1 * h)), s.rays); chalk(s.key, at[i][0], at[i][1], r, alpha * k * (1 - a), s.key === m.today);
    });
    for (const w of m.wishes) { const k = live ? ease((t - (born.get(`w${w.id}`) ?? 0)) / 700) : 1; wish(w.x, w.y, w.lit, alpha * k, calm ? 0 : t, (1 + .8 * (1 - k)) * (1 + .2 * (hot.get(`w${w.id}`) ?? 0)), m.dark); }
    g.restore();
  }
  /** From the slip of paper to its star, hanging a little. */
  function thread(dark: number): void {
    if (!string || pull < .01) return; const { from: [x0, y0], to: [x1, y1] } = string, d = Math.hypot(x1 - x0, y1 - y0), k = both(pull), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + Math.min(16, d * .09), X = x0 + (cx - x0) * k, Y = y0 + (cy - y0) * k, q = (a: number, b: number, c: number) => (1 - k) ** 2 * a + 2 * k * (1 - k) * b + k * k * c;
    g.globalAlpha = .62; g.strokeStyle = dark > .5 ? '#e6d9bd' : CHALK; g.lineWidth = Math.max(1 / S * Math.min(2, devicePixelRatio || 1) * .9, .9); g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(X, Y, q(x0, cx, x1), q(y0, cy, y1)); g.stroke();
  }
  function fall(f: (typeof falls)[number], t: number): boolean {
    const p = (t - f.at) / f.ms; if (p < 0) return true; if (p > 2.1) return false; const [x0, y0] = f.from, [x1, y1] = f.to, head = both(Math.min(1, p * .62 + .38 * p ** 2)), tail = clamp(p < 1 ? head - .42 * Math.min(1, p * 2.4) : .58 + .42 * both((p - 1) / 1.1)), X = (k: number) => x0 + (x1 - x0) * k, Y = (k: number) => y0 + (y1 - y0) * k, a = p < 1 ? Math.min(1, p * 6) : 1 - both((p - 1) / 1.1), len = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / len, ny = (x1 - x0) / len, w = p < 1 ? 1.7 : 1.1;
    const c = g.createLinearGradient(X(tail), Y(tail), X(head), Y(head)); c.addColorStop(0, '#f6ead000'); c.addColorStop(1, '#f9f0dc'); g.fillStyle = c; g.globalAlpha = a * (p < 1 ? .95 : .55); g.beginPath(); g.moveTo(X(tail), Y(tail)); g.lineTo(X(head) + nx * w, Y(head) + ny * w); g.lineTo(X(head) - nx * w, Y(head) - ny * w); g.fill(); if (p < 1.15) star('fall', X(head), Y(head), 3, WARM, a * (p < 1 ? 1 : 1 - (p - 1) / .15)); return true;
  }

  // ── the clock ──
  function draw(t: number, photo = false): void {
    const dt = Math.min(.1, (t - last) / 1000); last = t; let busy = false; const near = (v: number, to: number, rate: number) => { const n = Math.abs(to - v) < .004 ? to : v + (to - v) * Math.min(1, dt * rate); if (n !== to) busy = true; return n; };
    air = first ? { ...goal } : { stars: near(air.stars, goal.stars, 1.5), dust: near(air.dust, goal.dust, 1.5) }; beat = near(beat, beats ? 1 : 0, 1.2); if (now) for (const x of now.stars) out.set(x.key, near(out.get(x.key) ?? x.a, x.a, 1.1)); if (string) pull = near(pull, 1, 9); else pull = 0; if (over && !hot.has(over)) hot.set(over, 0); for (const [k, v] of hot) { const n = near(v, k === over ? 1 : 0, 11); if (n || k === over) hot.set(k, n); else hot.delete(k); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, canvas.width, canvas.height); if (!now) return; g.setTransform(S, 0, 0, S, 0, 0);
    const k = both((t - slid) / 1150); if (k < 1 || t - moved < 700) busy = true; const at = (((turnFrom + (turn - turnFrom) * k) % 1) + 1) % 1 * TURN;
    if (air.dust > .01) { g.globalAlpha = air.dust * (.82 + .18 * Math.abs(2 * k - 1)); for (const x of [at, at - TURN]) if (x < AREA[0]) g.drawImage(dust, x, 0, TURN, AREA[1]); }
    if (air.stars > .01) { if (old && k < .7) sky(old.sky, t, old.dir * 460 * both(k / .9), air.stars * (1 - both(k / .62)), false); sky(now, t, old || k < 1 ? dir * -460 * (1 - ease((t - slid - 120) / 1030)) : 0, air.stars * (dir ? both((k - .16) / .5) : 1), true); } if (k >= 1) old = null;
    const lately = Math.max(0, ...born.values()); if (t < lately + 1000) busy = true; const n = falls.length; if (n) { falls = falls.filter((f) => fall(f, t)); busy = true; } if (!photo) thread(now.dark);
    if (hole) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(hole, 0, 0, canvas.width, canvas.height); }
    if (busy) until = Math.max(until, t + 60); first = false;
  }
  const can = () => !dead && visible && !document.hidden && (air.stars + goal.stars + air.dust + goal.dust > .01 || falls.length > 0 || first);
  function loop(): void { id = 0; if (!can()) { if (!dead) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); } return; } const t = performance.now(); draw(t); if (t < until) id = requestAnimationFrame(loop); else if (!calm) { clearTimeout(nap); nap = setTimeout(() => { nap = undefined; if (!id) id = requestAnimationFrame(loop); }, 84); } }
  function wake(ms: number): void { until = Math.max(until, performance.now() + ms); if (!id && !dead) { clearTimeout(nap); id = requestAnimationFrame(loop); } }
  size();

  return {
    async mask(style: StyleId, art: SceneArt): Promise<void> { const h = await holeOf(style, art); if (!dead && h) { hole = h; wake(80); } },
    /** What the sky holds now. `way` −1 or 1: the telescope has turned to another month. */
    set(m: Sky, way = 0): void {
      const t = performance.now(), p = now; now = m; const sweep = p && way && p.id !== m.id;
      if (sweep) { old = { sky: p, dir: -way }; dir = -way; slid = t; turnFrom = turn; let to = m.turn; while (to - turn > .5) to--; while (to - turn < -.5) to++; turn = to; born.clear(); hot.clear(); out.clear(); over = null; m.stars.forEach((s, i) => born.set(s.key, t + 260 + i * 16)); for (const w of m.wishes) born.set(`w${w.id}`, t + 700); }
      else if (!p || p.id !== m.id) { old = null; dir = 0; slid = -1e9; turn = turnFrom = m.turn; born.clear(); out.clear(); m.stars.forEach((s, i) => born.set(s.key, t + 350 + i * 34)); for (const w of m.wishes) born.set(`w${w.id}`, t + 900); }
      else {
        const had = new Map(p.stars.map((s) => [s.key, s])); let far = false; for (const s of m.stars) { const h = had.get(s.key); if (!h) born.set(s.key, t); else if (Math.abs(h.x - s.x) + Math.abs(h.y - s.y) > .5) far = true; }
        if (far) { const pos = p.stars.map((s): [string, P] => [s.key, place(s, t)]); was.clear(); for (const [k, v] of pos) was.set(k, v); moved = t; } const w0 = new Set(p.wishes.map((w) => w.id)), w1 = new Set(m.wishes.map((w) => w.id)); for (const w of m.wishes) if (!w0.has(w.id)) born.set(`w${w.id}`, t); for (const w of p.wishes) if (!w1.has(w.id) && w.id > 1) falls.push({ at: t, from: [w.x, w.y], to: [w.x - 190, w.y + 105], ms: 900 });
      }
      if (!p || p.dust !== m.dust) powder(); wake(200);
    },
    light(a: Air): void { if (a.stars === goal.stars && a.dust === goal.dust) return; goal = a; wake(200); },
    point(key: string | null): void { if (key === over) return; over = key; wake(200); },
    pulse(on: boolean): void { if (on === beats) return; beats = on; wake(200); },
    fall(f: Fall, ms: number): void { falls.push({ at: performance.now(), ...f, ms }); wake(ms * 2.2); },
    /** Ties a slip of paper to its star, or takes the thread away. */
    thread(from: P | null, to: P = [0, 0]): void { if (!from) { if (string) { string = null; wake(80); } return; } if (string && string.to[0] === to[0] && string.to[1] === to[1] && Math.hypot(string.from[0] - from[0], string.from[1] - from[1]) < .4) return; if (!string || string.to[0] !== to[0] || string.to[1] !== to[1]) pull = 0; string = { from, to }; wake(400); },
    /** The sky as it stands, without the thread, onto a photo. */
    photo(c: CanvasRenderingContext2D): void { draw(performance.now(), true); c.drawImage(canvas, 0, 0, AREA[0], AREA[1]); wake(80); },
    /** The falling star has been caught. */
    hold(): void { falls = falls.filter((f) => f.ms < 1000); wake(80); },
    stop(): void { dead = true; cancelAnimationFrame(id); clearTimeout(nap); clearTimeout(fit); for (const f of offs) f(); document.removeEventListener('visibilitychange', see); dust.width = dust.height = 1; },
  };
}
export type Painter = ReturnType<typeof createPainter>;
