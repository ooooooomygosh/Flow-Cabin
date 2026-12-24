// The station outside the window: a strip of snow with a fence, a lamp and a wooden sign, painted once for every light. It belongs to the land,
// so it slides in from the right as the train slows down and stands still when the train does.
import { focus } from '../../focus/index.tsx';
import { elapsedMs } from '../../focus/machine.ts';
import { shown, theStage, wake } from '../../scene/look.ts';
import { bridge } from '../../bridge/index.ts';
import { hourNow, lightAt, scene } from '../../scene/state.ts';
import { ART } from '../../stage/art.ts';
import { pictures } from '../../stage/pictures.ts';
import type { Light, StyleId } from '../../stage/types.ts';
import { speedAt, stopAt, whereAt } from './journey.ts';
import { lineOf, lineOn, type Line } from './lines.ts';
import { GLASS, SIGN, burning, drive, edge, inView, type Berth, type Sign } from './rails.ts';
import { cab, journeyNow } from './ride.ts';

const PLATES = import.meta.glob<string>('./art/platform-*.webp', { eager: true, import: 'default', query: '?url' });
/** The glass in the painting, one and a half pixels of the canvas for one of it. The pictures begin at its upper edge. */
const Y = 122, W = GLASS[1] - GLASS[0], H = 456, K = 1.5, AT = 'platform';
/** The stage darkens what lies on the painting when the lamp is out, but outside it does not get darker. Those pictures are made for that, and are this much too dim. */
const GAIN = 1.6;
const pic = pictures(3); // the stencil once, then the two of the hour
const panes = new Map<StyleId, { c: HTMLCanvasElement; k: number } | null>(), corner = (k: number) => [Math.floor(GLASS[0] * k) - 1, Math.floor(Y * k) - 1];
/** What of the window is glass, as a stencil with the pixels of the mask. */
function pane(style: StyleId): { c: HTMLCanvasElement; k: number } | null {
  const had = panes.get(style); if (had !== undefined) return had; const im = pic(`${ART}/${style}/train/mask.png`); if (!im) return null;
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!, k = im.width / 1672, [x, y] = corner(k); c.width = Math.ceil((GLASS[0] + W) * k) + 1 - x; c.height = Math.ceil((Y + H) * k) + 1 - y; g.drawImage(im, -x, -y);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data; for (let i = 0; i < p.length; i += 4) { p[i + 3] = p[i]; p[i] = p[i + 1] = p[i + 2] = 255; } g.putImageData(d, 0, 0); const made = { c, k }; panes.set(style, made); return made;
}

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
      seen = now; const run = st as unknown as { way: number; pace: number }, f = focus.get(), j = journeyNow(), sec = j ? elapsedMs(f, Date.now()) / 1000 : 0, w = j && whereAt(j, sec, f.stay), fresh = cab.get().fresh;
      const line = j ? j.line : fresh ? lineOf(fresh.line) : lineOn(), stand = w ? (w.there ? sign(line, w.from.i) : null) : sign(line, fresh ? Math.max(0, line.stops.indexOf(fresh.to)) : 0), held = f.pausedAt != null;
      const next = j && w && !w.there ? stopAt(j, w.n + 1) : null, plan = (t: number) => (j && !held ? speedAt(j, sec + t, f.stay) : 0);
      const r = drive(berths, { way: run.way, pace: run.pace, clock: now, stand, coming: next && !held ? { sign: sign(line, next.i), sec: next.at - sec, last: j!.length != null && !f.stay && w!.n + 1 === j!.to } : null, plan, jump: jump || (calm && !!stand && !berths.some((b) => b.name === stand.name)) });
      berths = r.berths; wish = st.wish.travel = r.wish; quick = Math.abs(run.pace) > .002 || Math.abs(wish) > .002 || berths.some((b) => b.waits && b.since != null && now - b.since < 900); if (quick && berths.length) wake(400); paint(run.way, now);
    }
    if (quick) raf = requestAnimationFrame(step); else timer = setTimeout(step, 160);
  };
  const paint = (way: number, now: number) => {
    const st = theStage()!, style = shown.get().style, s = scene.get(), light = lightAt(hourNow(s.hour)) as Lit, out = !s.lamp && light !== 'day' ? '-out' : '', list = berths.filter((b) => inView(b, way)), base = pic(PLATES[`./art/platform-${light}${out}.webp`]), lit = light === 'day' ? null : pic(PLATES[`./art/platform-${light}-lit${out}.webp`]), glass = pane(style);
    if (!list.length) { if (there) { there = false; drawn = ''; st.put(`train.${AT}`, null); } return; } if (!base || !glass || (light !== 'day' && !lit)) return;
    const key = `${style} ${light}${out} ${list.map((b) => `${b.name} ${edge(b, way).toFixed(1)} ${burning(b, now).toFixed(2)}`)}`; if (key === drawn) return; drawn = key;
    st.art!.spots[AT] ??= { quad: [[GLASS[0], Y], [GLASS[1], Y], [GLASS[1], Y + H], [GLASS[0], Y + H]], shade: 0 };
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
    for (const b of list) { const x = (edge(b, way) - GLASS[0]) * K, k = lit ? burning(b, now) : 0; if (k < 1) g.drawImage(base, x, 0); if (k > 0) { g.globalAlpha = k; g.drawImage(lit!, x, 0); g.globalAlpha = 1; } letter(g, b, x + SIGN * K, light, k, !!out); }
    g.globalCompositeOperation = 'destination-in'; { const { c: im, k } = glass, [x, y] = corner(k); g.drawImage(im, GLASS[0] * k - x, Y * k - y, W * k, H * k, 0, 0, c.width, c.height); } there = true; st.put(`train.${AT}`, c, { quiet: true, glow: out ? GAIN : 0 });
  };
  step(); const off = bridge.window.onVisible((on) => { if (on && !raf && !timer) step(); }); return () => { off(); cancelAnimationFrame(raf); clearTimeout(timer); theStage()?.put(`train.${AT}`, null); };
}
type RGB = [number, number, number]; type Lit = Exclude<Light, 'dim'>;
const INK: Record<Lit, RGB> = { day: [62, 44, 34], dusk: [60, 38, 44], night: [30, 26, 44] }, RED: Record<Lit, RGB> = { day: [156, 66, 46], dusk: [138, 58, 52], night: [96, 52, 62] }, WARM: RGB = [44, 28, 24], EMBER: RGB = [142, 60, 42];
/** Painted by hand like every sign of a small line: its name, and what lies on either side of it. */
function letter(g: CanvasRenderingContext2D, b: Berth, cx: number, light: Lit, k: number, out: boolean): void {
  const tone = (a: RGB, z: RGB) => { const m = a.map((v, i) => v + (z[i] - v) * k); return `rgb(${(out ? m.map((v) => v * .75) : m).map(Math.round).join(' ')})`; }, ink = tone(INK[light], WARM), y = (v: number) => (v - Y) * K, face = getComputedStyle(document.body).getPropertyValue('--serif') || 'serif';
  g.textBaseline = 'middle'; g.fillStyle = ink; g.font = `700 ${27 * K}px ${face}`; g.textAlign = 'center'; g.letterSpacing = `${3 * K}px`; g.fillText(b.name, cx + 1.5 * K, y(424)); g.letterSpacing = '0px';
  g.fillStyle = tone(RED[light], EMBER); g.fillRect(cx - 98 * K, y(444), 196 * K, 2.2 * K); g.beginPath(); g.arc(cx, y(445.1), 3.6 * K, 0, 7); g.fill();
  g.fillStyle = ink; g.globalAlpha = .82; g.font = `600 ${12 * K}px ${face}`; if (b.prev) { g.textAlign = 'left'; g.fillText(b.prev, cx - 98 * K, y(458)); } if (b.next) { g.textAlign = 'right'; g.fillText(b.next, cx + 98 * K, y(458)); } g.globalAlpha = 1;
}
