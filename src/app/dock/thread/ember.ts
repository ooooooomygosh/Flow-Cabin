// The fireside: a twisted cord that smoulders. The spark at its end burns with the fire in the hearth, behind it the ash cools.
import { drift } from './cord.ts';
import { Bits, TAU, hold, puff, run, type Hand, type Look } from './hand.ts';

const sparks = new Bits(14), warm = puff(255, 138, 52); let due = 0;
const heat = (l: Look): number => hold((l.calm ? .82 : .78 + l.flame * .17 + l.beat * .16) * (.34 + .66 * l.go), .1, 1.1);
export const ember: Hand = {
  stuff: { pace: 1.9, rest: 4.5, bed: 130, round: .05 }, low: 1, lead: 2, body: [-7, 6, 3],
  still(l) {
    const { g, x1, p, edge } = l;
    if (p < x1) { // the cord ahead: two strands, light on the upper side
      g.lineCap = 'round'; const f = g.createLinearGradient(x1 - 40, 0, x1, 0); f.addColorStop(0, 'rgba(178, 137, 88, 1)'); f.addColorStop(1, 'rgba(178, 137, 88, .75)'); g.strokeStyle = 'rgba(26, 13, 5, .55)'; g.lineWidth = 3.4; g.beginPath(); run(l, p, x1, .5); g.stroke(); g.strokeStyle = f; g.lineWidth = 2.3; g.beginPath(); run(l, p, x1); g.stroke();
      g.lineCap = 'butt'; g.strokeStyle = 'rgba(250, 220, 166, .85)'; g.lineWidth = .75; g.beginPath(); for (let x = Math.ceil(p / 3) * 3 + 1; x < x1 - 1; x += 3) { const y = l.at(x); g.moveTo(x, y + .9); g.lineTo(x + 1.8, y - 1); } g.stroke();
    }
    // the ash keeps the form of the cord, twist and all, and falls into pieces
    const ash = (x: number) => l.at(x) + drift((x - edge) * .16, 6) * .45; g.lineCap = 'round'; for (let x = edge + .5, i = 0; x < p - 1; i++) {
      const b = Math.min(p, x + 7 + l.own(i * 2) * 20), w = 1.35 + l.own(i + 90) * .55; for (const [tone, wide, down] of [['rgba(22, 12, 6, .5)', w + .7, .6], [`rgba(214, 203, 190, ${.74 + l.own(i * 2 + 1) * .2})`, w, 0]] as const) { g.strokeStyle = tone; g.lineWidth = wide; g.beginPath(); g.moveTo(x, ash(x) + down); for (let q = x + 2; q < b; q += 2) g.lineTo(q, ash(q) + down); g.lineTo(b, ash(b) + down); g.stroke(); }
      g.strokeStyle = 'rgba(96, 80, 70, .5)'; g.lineWidth = .5; g.beginPath(); for (let q = x + 1.5; q < b - 1; q += 3) { g.moveTo(q, ash(q) + .7); g.lineTo(q + 1.2, ash(q + 1.2) - .7); } g.stroke(); x = b + 1.5 + l.own(i + 50) * 1.2;
    }
  },
  live(l) {
    const { g, p, edge, dt, k } = l, y = l.at(p), h = heat(l), back = (20 + 14 * h) * k; g.lineCap = 'round';
    for (let q = 0; q < back; q += 3) { const x = p - q; if (x < edge) break; const f = 1 - q / back, a = f * f * (.66 + .34 * drift(x * .3 + l.t * .8, 8)) * h; g.strokeStyle = `rgba(255, ${Math.round(74 + 116 * f * f)}, ${Math.round(26 + 58 * f ** 4)}, ${hold(a * 1.2)})`; g.lineWidth = 1.2 + f * 1.1; g.beginPath(); g.moveTo(x, l.at(x)); g.lineTo(x - 2.6, l.at(x - 2.6)); g.stroke(); } // what has just burnt still glows, in patches
    if (!l.calm) { due -= dt * l.go * (.5 + l.loud * 2.4 + (Math.abs(l.speed) > 40 ? 16 : 0)); while (due < 0) { due += .5 + Math.random(); sparks.add(p, y - 1, (Math.random() - .55) * 12 - Math.sign(l.speed) * Math.min(20, Math.abs(l.speed) * .06), -11 - Math.random() * 13, .5 + Math.random() * .7, .45 + Math.random() * .3); } }
    sparks.move(dt, 9, 1.8); sparks.each((b, f) => { b.vx += drift(l.t * 2 + b.seed * 90, 3) * 26 * dt; g.strokeStyle = `rgba(255, ${Math.round(206 - 120 * f)}, ${Math.round(126 - 96 * f)}, ${1 - f})`; g.lineWidth = b.size * 1.5; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx * .04, b.y - b.vy * .04); g.stroke(); });
    warm(g, p, y, (8 + 4 * h) * k, .5 * h); warm(g, p, y, 4.2 * k, .7 * h); const w = hold(h * 1.4 - .4); g.fillStyle = `rgb(${Math.round(168 + 87 * w)}, ${Math.round(60 + 126 * w)}, ${Math.round(28 + 56 * w)})`; g.beginPath(); g.ellipse(p, y, 2.3 * k, 1.9 * k, 0, 0, TAU); g.fill(); g.fillStyle = `rgba(255, 246, 214, ${hold(h * 1.3 - .3)})`; g.beginPath(); g.ellipse(p + .3, y - .25, 1.45 * k, 1.1 * k, 0, 0, TAU); g.fill();
  },
  hears: true, next: (l) => (l.go > .03 || sparks.some ? 50 : Infinity), glow: (l) => ({ k: .85 * heat(l), rgb: [1, .56, .24] }), carry: (was, p) => sparks.shift(p - was), anew: () => sparks.clear(),
};
