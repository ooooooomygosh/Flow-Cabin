// Hair as chains of small weights. A chain hangs from the head; every weight wants to go where head and breath carry it, comes there late, swings past and settles, and pulls the next one with it.
import { drift, pull, spring, type Spring } from './solve.ts';

export interface Node { /** Where it lies in the painting. */ x: number; y: number; /** How much of the way of the head it goes along; the rest lies on the chest and goes with that. */ head: number; /** Stiffness in radians a second, and damping. */ w: number; z: number; /** How far a draught takes it. */ air: number }
export interface Chain { name: string; nodes: Node[] }
const N = (x: number, y: number, head: number, w: number, z: number, air: number): Node => ({ x, y, head, w, z, air });
export const CHAINS: Chain[] = [
  { name: 'lock', nodes: [N(1085, 345, .97, 15, .6, 0), N(1095, 430, .80, 10, .44, .4), N(1105, 520, .62, 8.2, .38, 1.5), N(1110, 610, .48, 7, .34, 2.7), N(1115, 705, .40, 6.2, .32, 4)] },
  { name: 'outer', nodes: [N(985, 205, .98, 13, .5, .5), N(965, 295, .92, 9.5, .36, 2.4), N(975, 385, .84, 7.6, .3, 4.4)] },
  { name: 'right', nodes: [N(1345, 285, .98, 15, .55, .2), N(1365, 335, .90, 11, .4, 1.3), N(1400, 385, .80, 8.8, .34, 3.2)] },
  { name: 'near', nodes: [N(1140, 235, 1, 21, .5, .3), N(1140, 305, .95, 12.5, .3, 2.8)] },
  { name: 'far', nodes: [N(1200, 235, 1, 20, .5, .2), N(1238, 290, .96, 13.5, .34, 2.2)] },
  { name: 'left', nodes: [N(1098, 230, 1, 20, .5, .2), N(1106, 292, .95, 12, .32, 2.5)] },
];
export const COUNT = CHAINS.reduce((a, c) => a + c.nodes.length, 0);

/** The air in the room: a slow breath of it from one side that swells and dies down. It takes the hair at the top first and runs down it, so a lock swings like a ribbon and not like a board. */
export function createDraught(t = 0) {
  let turn = t % 1 * TAU, swell = 0;
  return {
    step(dt: number): void { t += dt; turn += (dt * TAU) / 5.6 * (1 + .28 * drift(t * .11, 61)); swell = .92 + .24 * drift(t * .083, 60); },
    /** How hard it blows on a node, about −.5…1.4 (to the right). */
    at: (c: number, k: number): number => swell * (.38 + .8 * Math.sin(turn - k * .85 - LATE[c])) + drift(t * .7 - k * .3, 50 + c) * .14,
  };
}
const TAU = Math.PI * 2, /** Which lock it reaches when. */ LATE = [.5, 0, 1.3, .7, 1, .4];
/** `head` and `body` write how far a point of the painting is carried by either into `to` at `at`. Returns the way of every node beyond the head's own, x and y in turn. */
export function createHair() {
  const s: Spring[] = Array.from({ length: COUNT * 2 }, () => spring()), out = new Float32Array(COUNT * 2), H = [0, 0], B = [0, 0]; let first = true;
  return {
    way: out,
    step(dt: number, head: (x: number, y: number, to: number[]) => void, body: (x: number, y: number, to: number[]) => void, air: (chain: number, node: number) => number): Float32Array {
      let i = 0; for (let c = 0; c < CHAINS.length; c++) { let px = 0, py = 0; const nodes = CHAINS[c].nodes; for (let k = 0; k < nodes.length; k++, i++) {
        const n = nodes[k]; head(n.x, n.y, H); body(n.x, n.y, B); const a = s[i * 2], b = s[i * 2 + 1], blow = air(c, k) * n.air, gx = H[0] * n.head + B[0] * (1 - n.head) + px * .55 + blow, gy = H[1] * n.head + B[1] * (1 - n.head) + py * .4 - Math.abs(blow) * .12;
        if (first) { a.x = gx; b.x = gy; a.v = b.v = 0; } else { pull(a, gx, n.w, n.z, dt); pull(b, gy, n.w * 1.5, Math.min(1, n.z * 1.7), dt); } px = a.x - gx + px * .4; py = b.x - gy + py * .3; out[i * 2] = a.x - H[0]; out[i * 2 + 1] = b.x - H[1];
      } } first = false; return out;
    },
  };
}
/** How much a point at `at` along a chain (in nodes, −1 its root) follows each node: a smooth curve through them. */
export function hang(at: number, nodes: number, out: number[]): number[] {
  for (let i = 0; i < nodes; i++) out[i] = 0; const t = Math.max(-1, Math.min(nodes - 1, at)), i = Math.min(nodes - 2, Math.floor(t)), f = t - i, f2 = f * f, f3 = f2 * f, w = [(-f3 + 2 * f2 - f) / 2, (3 * f3 - 5 * f2 + 2) / 2, (-3 * f3 + 4 * f2 + f) / 2, (f3 - f2) / 2];
  for (let k = 0; k < 4; k++) { const j = i - 1 + k; if (j >= 0) out[Math.min(nodes - 1, j)] += w[k]; } return out;
}
