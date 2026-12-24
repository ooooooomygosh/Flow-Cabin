// Where nobody travels: a bead of brass on a fine golden thread, with one point of light.
import { CREAM, CUT, GOLD, TAU, hold, thread, type Hand } from './hand.ts';

export const bead: Hand = {
  stuff: { pace: 3, rest: 5.5, bed: 120, round: .04 }, low: 0, lead: 3, body: [-7, 7, 5],
  still(l) { thread(l, l.p, l.x1, CREAM, .5, 1, .45); thread(l, l.edge, l.p, GOLD, .96, 1.4); },
  live(l) {
    const { g, p } = l, y = l.at(p), r = 3.2 * l.k * (1 + .14 * l.held), f = g.createRadialGradient(p - r * .34, y - r * .42, 0, p, y, r);
    g.fillStyle = 'rgba(22, 12, 5, .38)'; g.beginPath(); g.ellipse(p + .4, y + r * .62, r * .95, r * .72, 0, 0, TAU); g.fill();
    f.addColorStop(0, '#fff1cd'); f.addColorStop(.38, '#efc67f'); f.addColorStop(.8, '#b98543'); f.addColorStop(1, '#8a5a28'); g.fillStyle = f; g.beginPath(); g.arc(p, y, r, 0, TAU); g.fill(); g.strokeStyle = CUT; g.lineWidth = .5; g.stroke();
    g.fillStyle = 'rgba(255, 253, 244, .95)'; g.beginPath(); g.arc(p - r * .32, y - r * .38, Math.max(.55, r * .2), 0, TAU); g.fill();
  },
  next: () => Infinity, glow: (l) => ({ k: .16 + .06 * hold(l.go), rgb: [1, .82, .52] }),
};
