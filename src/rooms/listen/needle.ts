// The tone arm: where it stands for a place in the song, and what it looks like there. Pure sums, tested in node. Picture pixels.
// It turns round the bearing over the record, which is seen from the front and lies flat: what is one pixel wide is .225 high.
import { RECORD } from './turn.ts';

type Way = readonly [x: number, y: number];
/** The bearing on the painting, and how far below it the grooves lie. */
export const BEARING: Way = [977, 572.5], FLAT = RECORD.ry / RECORD.rx, DOWN = 19;
/** Along the arm: where the bar goes into the head, the front of the head, the needle. Across: half the head. */
const BACK = 118, FRONT = 174.5, NEEDLE = 170, HALF = 7.6;
/** Upper and lower edge of the head, seen from the bearing. */
const TOP = -4.3, LOW = -17.8;
const deg = Math.PI / 180;
/** Beside the record, where it waits. From there it turns to the left, over the record. */
export const REST = 2.5 * deg;
/** The first and the last groove, as shares of the record. */
const OUTER = .93, INNER = .42;
/** The angle at which the needle stands in the groove that is played at this place of the song. */
export function angleAt(f: number): number {
  const r = (OUTER + (INNER - OUTER) * Math.max(0, Math.min(1, f))) * RECORD.rx, dx = BEARING[0] - RECORD.x, dy = (RECORD.y - BEARING[1] - DOWN) / FLAT, far = Math.hypot(dx, dy);
  return Math.atan2(dx, dy) - Math.acos((NEEDLE ** 2 + far ** 2 - r ** 2) / (2 * NEEDLE * far));
}
/** A point of the arm on the painting: `a` along it, `r` to its right, `z` up. */
export function point(angle: number, a: number, r: number, z: number): Way { const s = Math.sin(angle), c = Math.cos(angle); return [BEARING[0] - a * s + r * c, BEARING[1] + FLAT * (a * c + r * s) - z]; }
export const needleAt = (angle: number): Way => point(angle, NEEDLE, 0, -DOWN);

/** Three corners of a flat piece: the fourth follows from them. */
export type Corners = readonly [Way, Way, Way];
/** The bar, and the three sides of the head one can see, with `up` pixels of air under the needle. */
export function pieces(angle: number, up: number): { bar: Corners; side: Corners; front: Corners; top: Corners } {
  const from = point(angle, -4, 0, .4), to = point(angle, BACK, 0, -11 + up), l = Math.hypot(to[0] - from[0], to[1] - from[1]), n: Way = [(from[1] - to[1]) / l * BAR, (to[0] - from[0]) / l * BAR], t = TOP + up, b = LOW + up;
  const fl = point(angle, FRONT, -HALF, t), fr = point(angle, FRONT, HALF, t), br = point(angle, BACK, HALF, t);
  return { bar: [[from[0] + n[0], from[1] + n[1]], [to[0] + n[0], to[1] + n[1]], [from[0] - n[0], from[1] - n[1]]], side: [fr, br, point(angle, FRONT, HALF, b)], front: [fl, fr, point(angle, FRONT, -HALF, b)], top: [fl, fr, point(angle, BACK, -HALF, t)] };
}
/** Half the bar with its outline. */
const BAR = 5.4;
/** The same pieces where the painter put them, one arm in each style. */
export const PAINTED: Record<'ink' | 'soft', ReturnType<typeof pieces>> = {
  ink: { bar: bar([979.6, 571.2], [918.5, 602.2]), side: [[887, 610.7], [918.4, 599.4], [887, 624.4]], front: [[874.2, 608.2], [887, 610.7], [874.2, 621.9]], top: [[874.2, 608.2], [887, 610.7], [905.4, 597]] },
  soft: { bar: bar([979.6, 571.8], [917.5, 603]), side: [[886.6, 612], [918.6, 600.6], [886.4, 626]], front: [[873.8, 609], [886.6, 612], [873.6, 623]], top: [[873.8, 609], [886.6, 612], [905.8, 597.6]] },
};
function bar(from: Way, to: Way): Corners { const l = Math.hypot(to[0] - from[0], to[1] - from[1]), x = (from[1] - to[1]) / l * BAR, y = (to[0] - from[0]) / l * BAR; return [[from[0] + x, from[1] + y], [to[0] + x, to[1] + y], [from[0] - x, from[1] - y]]; }
/** What takes three corners to three others, as a canvas wants it. */
export function laid([a, b, c]: Corners, [p, q, r]: Corners): [number, number, number, number, number, number] {
  const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - a[0], vy = c[1] - a[1], d = ux * vy - vx * uy, Ux = q[0] - p[0], Uy = q[1] - p[1], Vx = r[0] - p[0], Vy = r[1] - p[1];
  const A = (Ux * vy - Vx * uy) / d, B = (Uy * vy - Vy * uy) / d, C = (Vx * ux - Ux * vx) / d, D = (Vy * ux - Uy * vx) / d; return [A, B, C, D, p[0] - A * a[0] - C * a[1], p[1] - B * a[0] - D * a[1]];
}

/** How it moves: it is lifted, swings across and is let down. `up` is 0…1. */
export interface Arm { angle: number; speed: number; up: number }
/** Follows the song without being lifted as long as it is this near, in radians. */
const NEAR = .012;
export function step(m: Arm, to: number, dt: number): Arm {
  const off = to - m.angle, far = Math.abs(off) > NEAR; if (!far && m.up <= 0) return { angle: to, speed: 0, up: 0 };
  const up = Math.max(0, Math.min(1, m.up + (far ? dt / .16 : -dt / .24))); if (far && up < .7) return { ...m, up };
  // a hand that takes its time: quick in the middle, slow at both ends
  const pull = 46, speed = m.speed + (off * pull - m.speed * 2 * Math.sqrt(pull)) * dt, angle = m.angle + speed * dt; return Math.abs(to - angle) < .0008 && Math.abs(speed) < .01 ? { angle: to, speed: 0, up } : { angle, speed, up };
}
