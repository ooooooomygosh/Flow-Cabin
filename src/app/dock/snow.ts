// Snow on the upper edge of the glass breaks into a few large pieces when the glass moves. Each slides outwards along the edge and is pushed together on the way, tips over its end and falls beside it, never
// over what stands on the glass. Everything is seen from the play button, `y` downwards from the upper edge. Pure sums, tested in node.
export interface Lump { /** Its middle now, and where it lay. */ x: number; y: number; from: number; /** Half its width, and what that was where it lay: it gets as much thicker as it gets shorter. */ half: number; was: number; turn: number; v: number; fall: number; wait: number; side: 1 | -1 }
/** A little powder where it breaks. */
export interface Grain { x: number; y: number; vx: number; vy: number; r: number; wait: number }
export const MOST = 5, GRAINS = 14;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** The ends of the glass as they are: how far to the left and to the right. */
export function crack(l: number, r: number, luck: () => number): { lumps: Lump[]; grains: Grain[] } {
  const a = -l + 7, b = r - 7, n = clamp(Math.round((b - a) / 98), 3, MOST), cuts = [a, ...Array.from({ length: n - 1 }, (_, i) => a + (b - a) * (i + 1 + (luck() - .5) * .44) / n), b], mid = (a + b) / 2;
  const lumps = cuts.slice(1).map((to, i): Lump => { const half = (to - cuts[i]) / 2, from = to - half, side = from < mid ? -1 : 1; return { x: from, y: 0, from, half: half - .8, was: half - .8, turn: 0, v: 0, fall: 0, wait: .02 + luck() * .05 + (1 - Math.abs(from - mid) / (b - mid)) * .15, side }; });
  const grains = Array.from({ length: GRAINS }, (_, i): Grain => { const x = cuts[i % cuts.length] + (luck() - .5) * 9, side = x < mid ? -1 : 1; return { x, y: -3 - luck() * 6, vx: side * (30 + luck() * 150), vy: -20 - luck() * 60, r: .7 + luck() * .9, wait: luck() * .16 }; });
  return { lumps, grains };
}
/** `l` and `r`: where the ends are now, `deep`: how far below the edge the window ends. True while there is something to see. */
export function slide(s: { lumps: Lump[]; grains: Grain[] }, dt: number, l: number, r: number, deep: number): boolean {
  let any = false;
  for (const p of s.lumps) {
    if (p.wait > 0) { p.wait -= dt; any = true; continue; } const over = p.x * p.side - ((p.side < 0 ? l : r) - 12);
    p.v = Math.min(720, p.v + 1700 * dt); p.half += (Math.max(11, p.was * .36) - p.half) * (1 - Math.exp(-dt * 9)); if (over <= 0 && !p.fall) p.x += p.side * p.v * dt;
    else { p.x += (((p.side < 0 ? l : r) + p.half * .8 + 2) * p.side - p.x) * (1 - Math.exp(-dt * 13)); p.fall += 2500 * dt; p.y += p.fall * dt; p.turn += p.side * dt * 1.7; } /* over the end it is only heavy: down, close beside the glass */ if (p.y < deep + 30) any = true;
  }
  for (const g of s.grains) { if (g.wait > 0) { g.wait -= dt; continue; } g.vy += 700 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.r = Math.max(0, g.r - dt * 1.1); }
  return any;
}
