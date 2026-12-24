// The front of the house: it has snowed, and the cat goes for a walk. What it does and when is in walk.ts, the drawings are paintings (cat.webp).
import { drift } from './cord.ts';
import { TAU, hold, snap, type Hand } from './hand.ts';
import { Strip } from './strip.ts';
import { lies, snow } from './train.ts';
import { STEP, Walker } from './walk.ts';

const strip = new Strip('cat.webp', .277, 112), who = new Walker(), GROUND = 1; let seen = -1;
export const cat: Hand = {
  stuff: { pace: 3.2, rest: 8, bed: 900, round: .7 }, low: 7, lead: 21, body: [-22, 5, 17],
  still(l) {
    const { g, edge, x1, p } = l, trod = p - 21 * l.k; snow(l, edge, x1, (x) => (x < trod ? 2.2 + drift(x * .2, 3) * .25 : 1.2 + lies(x) * hold((x - trod) / 8, .5)) * hold((x1 + 3 - x) / 24, .3) * hold((x - edge + 2) / 8, .4), 2.4, .95, .4);
    const half = STEP * l.k / 2; for (let i = Math.floor(trod / half); ; i--) { const x = i * half; if (x < edge + 3) break; const y = l.at(x) + (i & 1 ? .4 : 1.35); g.fillStyle = 'rgba(70, 84, 134, .9)'; g.beginPath(); g.ellipse(x, y, 1.25, .75, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255, 255, 255, .9)'; g.fillRect(x - 1.1, y + .7, 2.3, .4); } // its prints, one foot beside the other
  },
  live(l) {
    const { g, d, k } = l; if (l.calm) { who.reset(); who.step(0, l.p, l.go > .5, false, k); } else if (l.dt) who.step(l.dt, l.p, l.go > .35, l.held > .3, k); const x = snap(who.x, d), y = snap(l.at(who.x) + GROUND, d); seen = who.x;
    g.fillStyle = 'rgba(38, 48, 88, .5)'; g.beginPath(); g.ellipse(x - (who.pose < 14 ? 9 : 5) * k * who.way, y + .1, (who.pose < 14 ? 9.5 : 6.5) * k, 1, 0, 0, TAU); g.fill();
    g.save(); g.translate(x - (who.way < 0 ? 17 * k : 0), y); if (who.way < 0) g.scale(-1, 1); strip.draw(g, k, d, who.pose * 112, 0, 112, 68, 86, 65); g.restore();
  },
  next: () => (who.walking ? 33 : hold(who.next * 1000, 40, 20_000)), glow: () => ({ k: .1, rgb: [1, .84, .62], x: seen < 0 ? 0 : -8, y: -7 }), ready: (d, then) => strip.ready(d, then), carry: (was, p, k) => who.carry(was, p, k), anew: () => who.reset(),
};
