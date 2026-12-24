// The station outside the window: a platform with a fence, two lamps and a wooden sign, painted once for every light, and all of that once under snow
// and once without (art/green). It belongs to the land: it slides in from the right as the train slows down, stands still when the train does,
// and its light and its snow come and go together with those behind it.
import { focus } from '../../focus/index.tsx';
import { elapsedMs } from '../../focus/machine.ts';
import { shown, theStage, wake } from '../../scene/look.ts';
import { bridge } from '../../bridge/index.ts';
import { scene } from '../../scene/state.ts';
import { ART } from '../../stage/art.ts';
import { pictures } from '../../stage/pictures.ts';
import type { StyleId } from '../../stage/types.ts';
import { speedAt, stopAt, whereAt } from './journey.ts';
import type { Line } from './lines.ts';
import { GLASS, SIGN, burning, drive, edge, inView, type Berth, type Sign } from './rails.ts';
import { journeyNow, standing } from './ride.ts';
import { gainAt, shares, type Lit, type Look, type Part } from './shares.ts';

const PLATES = import.meta.glob<string>(['./art/platform-*.webp', './art/green/platform-*.webp'], { eager: true, import: 'default', query: '?url' });
/** The glass in the painting, one and a half pixels of the canvas for one of it. The pictures begin at its upper edge. */
const Y = 122, W = GLASS[1] - GLASS[0], H = 460, K = 1.5, AT = 'platform';
const pic = pictures(12); // the stencil once, then the two of the hour, and those of the other light, of the other season, or for the dark while it changes
const panes = new Map<StyleId, { c: HTMLCanvasElement; k: number } | null>(), corner = (k: number) => [Math.floor(GLASS[0] * k) - 1, Math.floor(Y * k) - 1];
/** What of the window is glass, as a stencil with the pixels of the mask. */
function pane(style: StyleId): { c: HTMLCanvasElement; k: number } | null {
  const had = panes.get(style); if (had !== undefined) return had; const im = pic(`${ART}/${style}/train/mask.png`); if (!im) return null;
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!, k = im.width / 1672, [x, y] = corner(k); c.width = Math.ceil((GLASS[0] + W) * k) + 1 - x; c.height = Math.ceil((Y + H) * k) + 1 - y; g.drawImage(im, -x, -y);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data; for (let i = 0; i < p.length; i += 4) { p[i + 3] = p[i]; p[i] = p[i + 1] = p[i + 2] = 255; } g.putImageData(d, 0, 0); const made = { c, k }; panes.set(style, made); return made;
}

/** What the stage shows. `turns`: that is changing, or going to. */
const lookOf = (st: unknown): Look & { turns: boolean } => { const { cur: c, dark, wish: w } = st as { cur: Look & { turns: boolean }; dark: number; wish: { white: boolean; dark: number } }; return { from: c.from, to: c.to, out: c.out, white: c.white, year: c.year, dark, turns: c.turns || c.year > 0 || c.white !== w.white || Math.abs(w.dark - dark) > .001 }; };

const sign = (line: Line, i: number): Sign => ({ line: line.id, name: line.stops[i], prev: line.stops[i - 1], next: line.stops[i + 1] });
let wish = 0;
/** How fast the land is to go: the timetable, and the brakes for the platform. */
export const travel = (): number => wish;

/** Runs for as long as the carriage is on screen. */
export function platforms(): () => void {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = W * K; c.height = H * K; let berths: Berth[] = [], seen = -1e9, drawn = '', there = false, raf = 0, timer: ReturnType<typeof setTimeout> | undefined;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const step = () => {
    raf = 0; timer = undefined; if (document.hidden) return; // onVisible goes on from here
    const st = theStage(), now = performance.now(), jump = now - seen > 1500; let quick = true;
    if (st?.scene === 'train') {
      seen = now; const run = st as unknown as { way: number; pace: number }, f = focus.get(), j = journeyNow(), sec = j ? elapsedMs(f, Date.now()) / 1000 : 0, w = j && whereAt(j, sec, f.stay), here = standing();
      const line = j ? j.line : here.line, stand = w ? (w.there ? sign(line, w.from.i) : null) : sign(line, here.i), held = f.pausedAt != null;
      const next = j && w && !w.there ? stopAt(j, w.n + 1) : null, plan = (t: number) => (j && !held ? speedAt(j, sec + t, f.stay) : 0);
      const r = drive(berths, { way: run.way, pace: run.pace, clock: now, stand, coming: next && !held ? { sign: sign(line, next.i), sec: next.at - sec, last: j!.length != null && !f.stay && w!.n + 1 === j!.to } : null, plan, jump: jump || (calm && !!stand && !berths.some((b) => b.name === stand.name)) });
      berths = r.berths; wish = st.wish.travel = r.wish; quick = Math.abs(run.pace) > .002 || Math.abs(wish) > .002 || berths.some((b) => b.waits && b.since != null && now - b.since < 900); if (quick && berths.length) wake(400); const look = lookOf(st); quick ||= look.turns && berths.length > 0; paint(run.way, now, look);
    }
    if (quick) raf = requestAnimationFrame(step); else timer = setTimeout(step, 160);
  };
  const paint = (way: number, now: number, look: Look) => {
    const st = theStage()!, style = shown.get().style, list = berths.filter((b) => inView(b, way)), glass = pane(style);
    if (!list.length) { if (there) { there = false; drawn = ''; st.put(`train.${AT}`, null); } return; }
    const two = ({ light, white, out }: Part) => { const at = `./art/${white ? '' : 'green/'}platform-${light}`, end = out ? '-out.webp' : '.webp', base = pic(PLATES[at + end]), lit = light === 'day' ? null : pic(PLATES[`${at}-lit${end}`]); return base && (lit || light === 'day') ? { base, lit } : null; };
    const is = shares(look).flatMap((p) => { const im = two(p); return im ? [{ ...p, ...im }] : []; }), all = is.reduce((a, p) => a + p.share, 0); if (!is.length || !glass) return; for (const p of is) p.share /= all; // one that is still on its way is made up for by the others
    const key = `${style} ${look.dark.toFixed(3)} ${is.map((p) => `${p.light}${p.white}${p.out} ${p.share.toFixed(3)}`)} ${list.map((b) => `${b.name} ${edge(b, way).toFixed(1)} ${burning(b, now).toFixed(2)}`)}`; if (key === drawn) return; drawn = key;
    st.art!.spots[AT] ??= { quad: [[GLASS[0], Y], [GLASS[1], Y], [GLASS[1], Y + H], [GLASS[0], Y + H]], shade: 0 };
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
    for (const b of list) {
      const x = (edge(b, way) - GLASS[0]) * K, k = burning(b, now), lay = (p: ImageBitmap | null, a: number) => { if (p && a > 0) { g.globalAlpha = a; g.drawImage(p, x, 0); } };
      g.globalCompositeOperation = 'lighter'; for (const p of is) { const on = p.lit ? k : 0; lay(p.base, p.share * (1 - on)); lay(p.lit, p.share * on); } /* shares of one picture: they add up to 1 */ g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; letter(g, b, x + SIGN * K, is, k);
    }
    g.globalCompositeOperation = 'destination-in'; { const { c: im, k } = glass, [x, y] = corner(k); g.drawImage(im, GLASS[0] * k - x, Y * k - y, W * k, H * k, 0, 0, c.width, c.height); } there = true; st.put(`train.${AT}`, c, { quiet: true, glow: gainAt });
  };
  const offs = [bridge.window.onVisible((on) => { if (on && !raf && !timer) step(); }), scene.subscribe((s, p) => { if (s.lamp !== p.lamp && timer) { clearTimeout(timer); timer = undefined; raf = requestAnimationFrame(step); } })]; // the lamp is faster than the nap between two steps
  step(); return () => { for (const f of offs) f(); cancelAnimationFrame(raf); clearTimeout(timer); theStage()?.put(`train.${AT}`, null); };
}
type RGB = [number, number, number];
const INK: Record<Lit, RGB> = { day: [62, 44, 34], dusk: [60, 38, 44], night: [30, 26, 44] }, RED: Record<Lit, RGB> = { day: [156, 66, 46], dusk: [138, 58, 52], night: [96, 52, 62] }, WARM: RGB = [44, 28, 24], EMBER: RGB = [142, 60, 42];
/** Painted by hand like every sign of a small line: its name, and what lies on either side of it. */
function letter(g: CanvasRenderingContext2D, b: Berth, cx: number, is: readonly Part[], k: number): void {
  const tone = (of: Record<Lit, RGB>, z: RGB) => { const m = [0, 0, 0]; for (const p of is) of[p.light].forEach((v, i) => { m[i] += (v + (z[i] - v) * (p.light === 'day' ? 0 : k)) * (p.out ? .75 : 1) * p.share; }); return `rgb(${m.map(Math.round).join(' ')})`; }, ink = tone(INK, WARM), y = (v: number) => (v - Y) * K, face = getComputedStyle(document.body).getPropertyValue('--serif') || 'serif';
  g.textBaseline = 'middle'; g.fillStyle = ink; g.font = `700 ${27 * K}px ${face}`; g.textAlign = 'center'; g.letterSpacing = `${3 * K}px`; g.fillText(b.name, cx + 1.5 * K, y(424)); g.letterSpacing = '0px';
  g.fillStyle = tone(RED, EMBER); g.fillRect(cx - 98 * K, y(444), 196 * K, 2.2 * K); g.beginPath(); g.arc(cx, y(445.1), 3.6 * K, 0, 7); g.fill();
  g.fillStyle = ink; g.globalAlpha = .82; g.font = `600 ${12 * K}px ${face}`; if (b.prev) { g.textAlign = 'left'; g.fillText(b.prev, cx - 98 * K, y(458)); } if (b.next) { g.textAlign = 'right'; g.fillText(b.next, cx + 98 * K, y(458)); } g.globalAlpha = 1;
}
