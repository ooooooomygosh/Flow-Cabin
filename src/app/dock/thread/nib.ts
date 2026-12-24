// The desk: one plain stroke of ink, never quite the same thickness, and a small golden nib at the end of it. While the music rests the pen lies down.
import { drift } from './cord.ts';
import { CREAM, ease, hold, mix, thread, type Hand, type Look } from './hand.ts';
import { Strip } from './strip.ts';

const pen = new Strip('pen.webp', .29, 63);
/** Half the thickness of the stroke at x: a hand that presses, and lets go. */
const thick = (l: Look, x: number): number => (.62 + .26 * drift((x - l.edge) * .05 + l.own(1) * 40, 2) + .13 * drift((x - l.edge) * .19, 5)) * hold((x - l.edge + 1.5) / 5, .5);
const lies = (l: Look, x: number): number => l.at(x) + drift((x - l.edge) * .024 + l.own(2) * 40, 3) * .5;
export const nib: Hand = {
  stuff: { pace: 2.6, rest: 6, bed: 200, round: .08 }, low: 4, lead: 1, body: [-3, 14, 0], aside: -15,
  still(l) {
    const { g, edge, p } = l; thread(l, p, l.x1, CREAM, .42, .9, .45); if (p - edge < .3) return;
    const band = (more: number, down: number) => { g.beginPath(); g.moveTo(edge, lies(l, edge) + down); for (let x = edge; x < p; x += 2) g.lineTo(x, lies(l, x) - thick(l, x) - more + down); g.lineTo(p, l.at(p) - .35 + down); g.lineTo(p, l.at(p) + .35 + down); for (let x = p - 1; x > edge; x -= 2) g.lineTo(x, lies(l, x) + thick(l, x) + more + down); g.closePath(); g.fill(); };
    g.fillStyle = 'rgba(22, 12, 5, .5)'; band(.25, .7); const wet = g.createLinearGradient(p - 60, 0, p, 0); wet.addColorStop(0, `rgba(${CREAM}, .86)`); wet.addColorStop(1, 'rgba(255, 248, 232, 1)'); g.fillStyle = wet; band(0, 0);
  },
  live(l) {
    const { g, p, d, k } = l, down = 1 - ease(l.go), y = l.at(p), lean = l.calm ? 0 : drift(l.t * .45, 3) * .045 * l.go - hold(l.speed * .0012, -.22, .22) - l.tilt(p) * .4;
    g.save(); g.translate(p + down * 1.5, y - down * 1.9); g.rotate(mix(-.98 + lean, -.13, down)); pen.draw(g, k, d, 0, 0, 63, 14, .7, 7.6); g.restore();
  },
  next: (l) => (l.go > 0 ? 90 : Infinity), glow: (l) => ({ k: .10 + .04 * l.go, rgb: [1, .82, .52], x: 4, y: -5 }), ready: (d, then) => pen.ready(d, then),
};
