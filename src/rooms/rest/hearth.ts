// The fire in the picture. The painting has one that always burns alike; here it burns low by itself, higher the louder one hears it,
// fuller for a while after a log, down to a few flames by the end of a stretch of work, and to embers when somebody has fallen asleep. It is painted into two places of the scene: a shade over the whole fireplace, and the flames with the wall behind them.
import { pictures } from '../../stage/pictures.ts';
import type { Light, StyleId } from '../../stage/types.ts';
import type { Stage } from '../../stage/stage.ts';
import { heard } from '../../outside/index.tsx';
import { hourNow, roomLight, scene } from '../../scene/state.ts';
import { shown, theStage, wake } from '../../scene/look.ts';
import { every } from '../../scene/beat.ts';
import { FALL, burst, caught, fuller, height, lay, type Log } from './embers.ts';
import { on } from '../../lib/bus.ts';
import { isOut, kept, lightIt } from './state.ts';
import flamesUrl from './art/flames.webp';
import logsUrl from './art/logs.webp';
import logUrl from './art/log.webp';

const PLATES = import.meta.glob<string>('./art/hearth-*.webp', { eager: true, import: 'default', query: '?url' });
/** Cells of the sheet, and the canvas: 86 px more above them for high flames. 286 px are 186 of the picture. */
const FW = 286, FH = 198, PH = 234, TOP = 86, W = FW, H = PH + TOP, RAIL = TOP + FH, FPS = 15;
/** The last frames of the sheet sink very low: the size does that here. The fire never runs on to them, it melts into another moment, so that it never repeats. */
const END = 33.5, MELT = .42;
const SPOT = [696, 436 - TOP * 186 / FW, 186, H * 186 / FW] as const, SHADE = [539, 327, 500, 370] as const;
const DEEP: Record<Light, number> = { day: .34, dusk: .46, night: .46, dim: .62 }, NIGHT = '9, 6, 12';
const quad = ([x, y, w, h]: readonly number[]) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] as [number, number][];

const pic = pictures(6); // the flames, what lies in front of them, a log, and two lights of the wall
const plate = (s: StyleId, l: Light) => pic(PLATES[`./art/hearth-${s}-${l}.webp`]);
const sheet = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d')!; };

let logs: Log[] = [], size = 0, sparks: { x: number; y: number; vx: number; vy: number; age: number; life: number; r: number }[] = [];
export const lightNow = (): Light => roomLight(hourNow(scene.get().hour));
/** One more log. Embers fly when it lands. */
function addLog(): void {
  const now = performance.now(); logs = lay(logs, now); wake(6000);
  setTimeout(() => { for (let i = 0; i < 34; i++) sparks.push({ x: 143 + (Math.random() - .5) * 120, y: RAIL - 26 - Math.random() * 14, vx: (Math.random() - .5) * 46, vy: -60 - Math.random() * 130, age: -Math.random() * .25, life: .7 + Math.random() * 1.3, r: .8 + Math.random() * 1.3 }); }, FALL);
}
/** Whoever begins here lays wood on the fire, and once more when it is time to sit back. */
const feed = (): void => { if (shown.get().at === 'rest') { lightIt(); addLog(); setTimeout(addLog, 700); } }; on('focus:start', feed); on('break:start', feed);
/** For the stage: sparks and flicker, a little above the level right after a log. A quiet fire throws a third of them. */
export const glow = (): number => { const now = performance.now(), on = heard('fire'), k = kept(); return (on > 0 ? height(on, k) + fuller(logs, now) : .14 + .22 * k) + burst(logs, now) * 1.8; };

/** Make the two places in the scene. They live in its description, which is read anew whenever the scene is. */
export function prepare(st: Stage): void {
  const a = st.art; if (!a || a.spots.flame) return; a.spots.shade = { quad: quad(SHADE), shade: 0 }; a.spots.flame = { quad: quad(SPOT), shade: 0 };
  pic(flamesUrl); pic(logsUrl); pic(logUrl); plate(shown.get().style, lightNow());
}

/** Paint for as long as the room is on screen. */
export function burn(): () => void {
  const g = sheet(W, H), f = sheet(FW, H), soft = sheet(W, PH), dark = sheet(125, 92), look = { style: '' as StyleId | '', from: 'night' as Light, to: 'night' as Light, k: 1 }; const heads: { p: number; /** How much of it is there already. */ w: number }[] = [{ p: Math.random() * 20, w: 1 }]; let last = performance.now(), turn = 1.5, told = -1; const came = last; size = 0;
  { const s = soft; s.fillStyle = '#000'; s.fillRect(0, 0, W, PH); s.globalCompositeOperation = 'destination-in'; for (const [x, y, x2, y2, a, b] of [[0, 0, W, 0, 22 / W, 22 / W], [0, 0, 0, PH, 16 / PH, 18 / PH]]) { const q = s.createLinearGradient(x, y, x2, y2); q.addColorStop(0, 'transparent'); q.addColorStop(a, '#000'); q.addColorStop(1 - b, '#000'); q.addColorStop(1, 'transparent'); s.fillStyle = q; s.fillRect(0, 0, W, PH); } }
  const step = () => {
    const st = theStage(), now = performance.now(), dt = Math.min(.1, (now - last) / 1000); last = now; if (!st || st.scene !== 'rest' || !st.art?.spots.flame) return;
    const style = shown.get().style, light = lightNow(); if (look.style !== style) { look.style = style; look.from = look.to = light; look.k = 1; } if (look.k >= 1 && look.to !== light && plate(style, light)) { look.from = look.to; look.to = light; look.k = 0; } if (look.k < 1) look.k = Math.min(1, look.k + dt / (look.from === 'dim' || look.to === 'dim' ? .55 : 3.2));
    const a = plate(style, look.from), b = plate(style, look.to), fl = pic(flamesUrl), occ = pic(logsUrl), wood = pic(logUrl); if (!b || !fl || !occ) return;
    const k0 = caught(now - came), ash = isOut(); if (ash) logs = logs.filter((l) => now - l.at < 3000); const want = height(heard('fire'), kept()) + (ash ? 0 : fuller(logs, now)); if (k0 < 1) size = want * k0; size += (want * k0 - size) * Math.min(1, dt * (want > size ? 1.5 : .9)); if (Math.abs(want - size) < .002) size = want;
    const e = look.k * look.k * (3 - 2 * look.k), out = Math.max(0, 1 - size / .5), deep = out * (DEEP[look.from] * (1 - e) + DEEP[look.to] * e), breath = .5 + .5 * Math.sin(now * .0011) * Math.sin(now * .00037 + 1);
    // the fireplace without light of its own
    if (Math.abs(deep - told) > .012 || (deep === 0 && told !== 0)) { told = deep; const d = dark; d.clearRect(0, 0, 125, 92); if (deep > 0) { d.save(); d.scale(125, 92); const q = d.createRadialGradient(.5, .5, .29, .5, .5, .5); for (let i = 0; i <= 6; i++) { const x = i / 6; q.addColorStop(x, `rgba(${NIGHT}, ${deep * (1 - x * x * (3 - 2 * x))})`); } d.fillStyle = q; d.fillRect(0, 0, 1, 1); d.restore(); } st.put('rest.shade', d.canvas, { quiet: true }); }
    // the wall behind, in the light of the hour
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, W, H); g.drawImage(look.k < 1 && a ? a : b, 0, TOP); if (look.k < 1) { g.globalAlpha = e; g.drawImage(b, 0, TOP); g.globalAlpha = 1; }
    if (deep > 0) { g.fillStyle = `rgba(${NIGHT}, ${deep})`; g.fillRect(0, TOP, W, PH); }
    // what glows by itself keeps glowing: the bed under the logs, slowly, never quite the same
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = .10 + .22 * out * (.35 + .65 * breath) + .05 * size; g.drawImage(b, 30, FH + 14, 226, 20, 30, RAIL + 14, 226, 20); g.globalAlpha = .16 * out * breath; g.drawImage(b, 108, 166, 72, 31, 108, TOP + 166, 72, 31);
    g.globalCompositeOperation = 'destination-in'; g.globalAlpha = 1; g.drawImage(soft.canvas, 0, 0, W, PH, 0, TOP, W, PH); g.globalCompositeOperation = 'source-over';
    for (const l of logs) if (wood && l.place < 1) drop(g, wood, l, now); // the first lies behind the flames, the others among them
    if (size > .01) {
      const sx = Math.min(1.14, .70 + .30 * size), sy = Math.min(1.5, size), dw = FW * sx, dh = FH * sy, dx = 143 - 143 * sx, dy = RAIL - dh, step = dt * FPS * (.8 + size * .25);
      heads[0].p += step; if (heads[1]) { heads[1].p += step; heads[1].w += dt / MELT; if (heads[1].w >= 1) heads.shift(); } if (!heads[1] && ((turn -= dt) < 0 || heads[0].p > END - MELT * FPS * 1.3)) { heads.push({ p: ((heads[0].p + 6 + Math.random() * 14) % 26), w: 0 }); turn = 1 + Math.random() * 1.6; }
      f.globalCompositeOperation = 'source-over'; f.globalAlpha = 1; f.clearRect(0, 0, FW, H); f.globalCompositeOperation = 'lighter'; const k = heads[1] ? heads[1].w : 0; // the first five lines of a cell carry a trace of the one above it
      heads.forEach((h, j) => { const p = Math.min(h.p, 34.99), i = Math.floor(p), m = p - i, w = j ? k : 1 - k; for (const [n, a] of [[i, w * (1 - m)], [i + 1, w * m]]) if (a > .004) { f.globalAlpha = a; f.drawImage(fl, (n % 8) * FW, Math.floor(n / 8) * FH + 5, FW, FH - 5, dx, dy + 5 * sy, dw, dh - 5 * sy); } });
      f.globalAlpha = 1; f.globalCompositeOperation = 'destination-out'; f.drawImage(occ, 0, TOP);
      g.globalAlpha = Math.min(1, size / .3); g.drawImage(f.canvas, 0, 0); g.globalAlpha = 1;
    }
    for (const l of logs) if (wood && l.place > 0) drop(g, wood, l, now);
    sparks = sparks.filter((s) => (s.age += dt) < s.life); for (const s of sparks) { if (s.age < 0) continue; s.vy += 34 * dt; s.vx += (Math.random() - .5) * 90 * dt; s.x += s.vx * dt; s.y += s.vy * dt; const k = 1 - s.age / s.life; g.fillStyle = `rgba(255, ${120 + 110 * k | 0}, ${50 + 70 * k | 0}, ${Math.min(1, k * 1.6)})`; g.beginPath(); g.arc(s.x, s.y, s.r * (.5 + .5 * k), 0, 7); g.fill(); }
    st.put('rest.flame', g.canvas, { quiet: true });
  };
  step(); const off = every(50, step); return () => { off(); const st = theStage(); if (st) st.wish.fire = 1; };
}
/** Where a fresh log comes to lie: middle, turn, and whether it is turned round. */
const PILE = [[141, 176, -.10, 1], [120, 172, .16, -1], [164, 168, -.24, 1]] as const;
function drop(g: CanvasRenderingContext2D, wood: ImageBitmap, l: Log, now: number): void {
  const [x, y, turn, way] = PILE[l.place], t = now - l.at, k = Math.min(1, t / FALL), after = Math.max(0, t - FALL), left = Math.min(1, (48_000 + FALL - t) / 6000), up = (1 - k * k) * 74 - (after < 260 ? Math.sin(after / 260 * Math.PI) * 5 : 0); if (left <= 0) return;
  g.save(); g.globalAlpha = Math.min(1, t / 160) * left; g.translate(x, TOP + y - up); g.rotate(turn + (1 - k) * -.5 * way); g.scale(way * .86, .86); g.drawImage(wood, -64, -23); g.restore();
}
