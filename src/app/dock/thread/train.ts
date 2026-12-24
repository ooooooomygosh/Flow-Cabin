// The night train: rails and sleepers, and behind the small train they shine. In winter the way ahead lies under snow, and it clears it.
import { drift, marks } from './cord.ts';
import { Bits, CREAM, TAU, hold, mix, puff, run, snap, thread, type Hand, type Look } from './hand.ts';
import { Strip } from './strip.ts';

const cars = new Strip('train.webp', .232, 298), bare = new Strip('train-bare.webp', .232, 298) /* no snow on the roofs */, steam = new Bits(16), cloud = puff(242, 234, 224); let next = 0, turn = 0;
/** Height of the snow. */
export const lies = (x: number): number => 2.5 + drift(x * .05, 1) * .9 + drift(x * .19, 2) * .45;
/** The snow from a to b: white where the light falls, blue in its own shade. `high` over the line, `foot` under it. */
export function snow(l: Look, a: number, b: number, high: (x: number) => number, foot: number, alpha: number, out = .5): void {
  if (b - a < .5) return; const { g } = l, tone = (c: string, k: number) => { const f = g.createLinearGradient(a, 0, b, 0); f.addColorStop(0, `rgba(${c}, ${k})`); f.addColorStop(Math.max(0, 1 - 40 / Math.max(41, b - a)), `rgba(${c}, ${k})`); f.addColorStop(1, `rgba(${c}, ${k * (1 - out)})`); return f; };
  const heap = (sink: number, under: number) => { g.beginPath(); g.moveTo(a, l.at(a) + under); for (let x = a; x < b; x += 2) g.lineTo(x, Math.min(l.at(x) + under, l.at(x) + foot - high(x) + sink)); g.lineTo(b, l.at(b) + under); g.closePath(); g.fill(); };
  g.fillStyle = tone('20, 16, 26', alpha * .45); heap(.2, foot + .7); g.fillStyle = tone('244, 243, 244', alpha); heap(0, foot); g.fillStyle = tone('128, 142, 186', alpha * .62); heap(1.9, foot);
}

export const train: Hand = {
  stuff: { pace: 3.4, rest: 9, bed: 1500, round: 1 }, low: 6.5, lead: 23, body: [-60, 3, 14], air: 13,
  still(l) {
    const { g, edge, x1, p, d } = l, gap = Math.round(4.5 * d) / d, w = Math.max(1, Math.round(1.2 * d)) / d, tall = Math.round(1.9 * d) / d; g.lineCap = 'butt';
    for (const [a, b, k] of [[edge, p, .62], [p, x1, mix(.4, .26, l.white)]] as const) { g.fillStyle = `rgba(${CREAM}, ${k})`; for (let x = edge + Math.ceil((a - edge) / gap) * gap; x < b; x += gap) g.fillRect(snap(x, d), snap(l.at(x) + 1.3, d), w, tall); } // sleepers, pixel on pixel
    thread({ ...l, at: (x) => l.at(x) + (d === 1 ? 0 : .6) }, edge, p, '252, 232, 200', .95, 1.1); g.strokeStyle = `rgba(${CREAM}, ${mix(.62, .35, l.white)})`; g.lineWidth = 1; g.beginPath(); run(l, p, x1, .6); g.stroke();
    if (l.white > .01) snow(l, p - 1, x1, (x) => l.white * lies(x) * hold((x - p + 2) / 7) * hold((x1 + 3 - x) / 24, .2), 1.3, .96 * hold(l.white * 1.8)); // it sinks, and at last it is gone
    if (l.light !== 'day' && p < x1 - 2) { const e = Math.min(x1, p + 26 * l.k), f = g.createLinearGradient(p, 0, e, 0); f.addColorStop(0, 'rgba(255, 206, 122, .85)'); f.addColorStop(1, 'rgba(255, 206, 122, 0)'); g.fillStyle = g.strokeStyle = f; g.beginPath(); g.moveTo(p, l.at(p) + 1.3); for (let x = p; x < e; x += 2) g.lineTo(x, l.at(x) + 1.3 - l.white * lies(x) * hold((x - p + 2) / 7)); g.lineTo(e, l.at(e) + 1.3); g.fill();
      if (l.white < 1) { const all = g.globalAlpha; g.globalAlpha = all * (1 - l.white); g.lineWidth = 1.2; g.beginPath(); run(l, p, e, .5); g.stroke(); g.globalAlpha *= .4; g.lineWidth = tall; g.beginPath(); run(l, p, e, 1.3 + tall / 2); g.stroke(); g.globalAlpha = all; } } // its lamp, on the snow or on the rails
    if (l.wide > .3) for (const s of marks(l.len)) { const x = snap(l.x0 + (x1 - l.x0) * s / l.len, l.d), y = l.at(x), done = x < p - 3; g.globalAlpha = hold((l.wide - .3) / .5); g.fillStyle = 'rgba(24, 14, 8, .6)'; g.fillRect(x - .9, y - 8.4, 1.8, 9); g.fillStyle = `rgba(${CREAM}, ${done ? .85 : .6})`; g.fillRect(x - .4, y - 7.2, .8, 8); g.fillStyle = 'rgba(24, 14, 8, .6)'; g.beginPath(); g.arc(x, y - 8.6, 2.1, 0, TAU); g.fill(); g.fillStyle = done ? '#ffd486' : 'rgba(176, 182, 200, .95)'; g.beginPath(); g.arc(x, y - 8.6, 1.45, 0, TAU); g.fill(); g.globalAlpha = 1; } // signals at easy numbers of seconds, lit once it has passed
  },
  live(l) {
    const { g, dt, k, d, edge } = l, u = .232 * k, p = snap(l.p, d), y = snap(l.at(l.p) + 1, d), funnel = p - 23.5 * u;
    if (!l.calm && l.go > .3) { next -= dt * (1 + Math.min(3, Math.abs(l.speed) * .02)); if (next <= 0 || (l.beat > .9 && next < .28)) { next = .62 + Math.random() * .3; steam.add(funnel, y - 57 * u, -1 - Math.random() * 2, -4.5 - l.loud * 5 - Math.random() * 2, 1.7 + Math.random() * .8, 1.1 + l.loud * 1.4 + Math.random() * .4); } } // steam: a puff to every beat, or by the clock when the music has none
    steam.move(dt, 0, .9); steam.each((b, f) => { b.vx -= (3 + 6 * l.go + l.wind * 6) * dt; cloud(g, b.x + Math.sin(f * 5 + b.seed * 6) * .8 * f, b.y, b.size + 1 + f * 4.4 * k, .78 * (1 - f) ** 1.5 * hold(f * 10)); });
    turn += (l.go * 2.2 * dt + l.speed * dt / 2.3) % TAU; g.save(); if (p - 256 * u /* all of it, with the last carriage */ < edge) { g.beginPath(); g.rect(edge - 2, y - 60, 4000, 90); g.clip(); } // it comes out from behind the end of the glass
    const paint = (...at: [number, number, number, number, number, number]) => { if (l.white < 1) bare.draw(g, k, d, ...at); if (l.white > 0) { const all = g.globalAlpha; g.globalAlpha = all * l.white; cars.draw(g, k, d, ...at); g.globalAlpha = all; } };
    const piece = (sx: number, w: number, ax: number, at: number) => { const x = snap(at, d), dy = l.at(at) - l.at(l.p); g.save(); g.translate(x, snap(y + dy, d)); paint(sx, 0, w, 61, ax, 58); g.restore(); };
    piece(104, 79, 79, p - (98 + 79 - 4) * u); piece(187, 83, 83, p - 95 * u); g.save(); g.translate(p, y); cars.draw(g, k, d, 0, 0, 100, 61, 98, 58);
    for (const x of [28.1, 50.9]) { g.save(); g.translate((x - 98) * u, (47.4 - 58) * u); g.rotate(turn); cars.draw(g, k, d, 274, 0, 20, 20, 10, 10); g.restore(); }
    const cx = Math.cos(turn) * 4.6 * u, cy = Math.sin(turn) * 4.6 * u; g.strokeStyle = '#f2c878'; g.lineWidth = .75 * k; g.lineCap = 'round'; g.beginPath(); g.moveTo((28.1 - 98) * u + cx, (47.4 - 58) * u + cy); g.lineTo((50.9 - 98) * u + cx, (47.4 - 58) * u + cy); g.stroke(); g.restore(); g.restore();
  },
  hears: true, winter: true, next: (l) => (l.go > .02 || steam.some ? 42 : Infinity), glow: (l) => ({ k: mix(.4, .5, l.go), rgb: [1, .78, .42], x: -26 * l.k, y: -8 * l.k }), ready: (d, then) => { cars.ready(d, then); bare.ready(d, then); }, carry: (was, p) => steam.shift(p - was), anew: () => steam.clear(),
};
