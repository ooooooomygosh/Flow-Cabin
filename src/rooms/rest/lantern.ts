// The lantern on the shelf. The painting has it burning; unlit it is another picture, grey paper and a black wick, that lies over the painted one.
// Lit, the wick catches first, small and blue, and then the paper warms from the foot upwards. Put out, a thread of smoke leaves through the lid.
import { pictures } from '../../stage/pictures.ts';
import type { Stage } from '../../stage/stage.ts';
import { heard } from '../../outside/index.tsx';
import { shown, theStage, wake } from '../../scene/look.ts';
import { every } from '../../scene/beat.ts';
import { slice } from '../brew/ribbon.ts';
import { lightNow } from './hearth.ts';
import { CATCHES, settled, wick } from './wick.ts';
import wallInk from './art/wall-ink.webp';
import wallSoft from './art/wall-soft.webp';

const PLATES = import.meta.glob<string>('./art/lantern-*.webp', { eager: true, import: 'default', query: '?url' });
/** The canvas has two pixels for one of the picture and room for the smoke over the lantern. */
const K = 2, OVER = 46, AT = 'off.lantern';
/** Tip of the wick inside the toy's box, as a share of it, and the mouth of the lid. */
const WICK = [.496, .712] as const, LID = .285;
/** With the lamp off its light is painted on the wall behind it. This is the same wall without it. */
const WALL = [720, 0, 460, 218] as const;
const pic = pictures(4);

let lit: boolean | null = null, since = -1e6;
const burning = (): boolean => heard('crickets') > 0;
/** The lantern itself comes forward only when its paper is warm; until then the unlit picture lies on it and both have to stand still. */
export const lanternUp = (): boolean => lit === true && settled(true, performance.now() - since);

/** Paint for as long as the room is on screen. */
export function lantern(): () => void {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, cover = document.createElement('canvas'), q = cover.getContext('2d')!; let drawn = '', there = false, shaded = '';
  if (lit !== burning()) { lit = burning(); since = -1e6; }
  const step = () => {
    const st = theStage(), box = st?.art?.toys?.lantern?.box; if (!st || !box || st.scene !== 'rest') return;
    const now = performance.now(), on = burning(), style = shown.get().style, light = lightNow(), im = pic(PLATES[`./art/lantern-${style}-${light}.webp`]); if (on !== lit) { lit = on; since = now; wake(1200); }
    const ms = now - since, still = settled(on, ms); if (!im) return;
    const [x0, y0, x1, y1] = WALL; st.art!.spots['off.halo'] ??= { quad: [[x0, y0], [x0 + x1, y0], [x0 + x1, y0 + y1], [x0, y0 + y1]], shade: 0 };
    const wall = light === 'dim' ? pic(style === 'ink' ? wallInk : wallSoft) : null, bare = wall && !(on && ms > CATCHES) ? style : ''; if (bare !== shaded) { shaded = bare; st.put('rest.off.halo', bare ? wall : null); }
    follow(st, box); if (still && on) { if (there) { there = false; drawn = ''; st.put(`rest.${AT}`, null); } return; }
    const key = still ? `${style} ${light}` : ''; if (key && key === drawn && there) return; drawn = key;
    const [, , w, h] = box, W = Math.round(w * K), H = Math.round(h * K), T = OVER * K, k = wick(on, ms), wx = W * WICK[0], wy = H * WICK[1]; for (const x of [c, cover]) if (x.width !== W || x.height !== H + T) { x.width = W; x.height = H + T; }
    q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, W, H + T); q.drawImage(im, 0, T, W, H);
    if (k.warm > 0) { // where the paper is warm already the painted lantern shows through
      q.globalCompositeOperation = 'destination-out'; const edge = T + H * (1.02 - k.warm * 1.28), r = q.createLinearGradient(0, edge, 0, edge + H * .3); r.addColorStop(0, 'transparent'); r.addColorStop(1, '#000'); q.fillStyle = r; q.fillRect(0, 0, W, H + T);
      const s = q.createRadialGradient(wx, T + wy, 0, wx, T + wy, H * .5 * k.warm + 1); s.addColorStop(0, `rgba(0, 0, 0, ${Math.min(1, k.warm * 1.6)})`); s.addColorStop(1, 'transparent'); q.fillStyle = s; q.fillRect(0, 0, W, H + T);
    }
    g.clearRect(0, 0, W, H + T); g.drawImage(cover, 0, 0);
    if (k.flame > .01 && k.warm < 1) { g.globalAlpha = 1 - k.warm; flame(g, wx, T + wy, k.flame, k.blue, now); g.globalAlpha = 1; }
    if (k.smoke != null) thread(g, W / 2, T + H * LID, k.smoke, now / 1000);
    there = true; st.put(`rest.${AT}`, c, { quiet: true });
  };
  step(); return every(40, step);
}
/** The painted toy lifts a little under the pointer and hops when it is touched; its cover does the same (src/stage: thing). */
function follow(st: Stage, [x, y, w, h]: readonly number[]): void {
  const t = st.toys.get('lantern'), over = t?.over ?? 0, hop = t ? Math.sin((1 - t.hop) * Math.PI) * t.hop : 0, grow = 1 + over * .012 + (t?.level ?? 0) * .035, [px, py] = st.art!.toys!.lantern.pivot, dy = -hop * 9 - over * 1.6;
  const at = (X: number, Y: number): [number, number] => [px + (X - px) * grow, py + (Y - py) * grow + dy]; st.art!.spots[AT] = { quad: [at(x, y - OVER), at(x + w, y - OVER), at(x + w, y + h), at(x, y + h)], shade: 0 };
}
function flame(g: CanvasRenderingContext2D, x: number, y: number, k: number, blue: number, now: number): void {
  const h = 34 * k * (1 + .05 * Math.sin(now * .031)), w = 7.5 * k, lean = Math.sin(now * .017) * 1.2 * k, drop = (a: number, b: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(x + lean, y - b); g.bezierCurveTo(x + a * .5, y - b * .55, x + a, y - b * .3, x, y + 2); g.bezierCurveTo(x - a, y - b * .3, x - a * .5, y - b * .55, x + lean, y - b); g.fill(); };
  drop(w, h, `rgb(${255 - 150 * blue | 0} ${206 - 50 * blue | 0} ${112 + 120 * blue | 0} / .95)`); drop(w * .5, h * .6, `rgb(255 ${246 - 30 * blue | 0} ${214 + 30 * blue | 0} / ${1 - .6 * blue})`);
}
function thread(g: CanvasRenderingContext2D, x: number, y: number, k: number, t: number): void {
  const up = OVER * K * 1.25 * Math.min(1, .3 + k), a = Math.min(1, k * 6) * (1 - k) ** 1.2 * .5; g.strokeStyle = 'rgb(226 216 208)'; g.lineCap = 'round';
  for (let i = 0; i < 22; i++) { const h = i / 22, h2 = (i + 1) / 22, p = slice(h, t * 2.4), q = slice(h2, t * 2.4); g.globalAlpha = a * (1 - h); g.lineWidth = 2 + 6 * h; g.beginPath(); g.moveTo(x + p.x * .8, y - h * up); g.lineTo(x + q.x * .8, y - h2 * up); g.stroke(); } g.globalAlpha = 1;
}
