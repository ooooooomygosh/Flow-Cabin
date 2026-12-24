// Steam as numbers: a ribbon of warm air that leaves the rim narrow, sways once on its way up and thins out. Pure.
const PI = Math.PI, unit = (x: number) => Math.max(0, Math.min(1, x)), soft = (x: number) => { const k = unit(x); return k * k * (3 - 2 * k); };
/** How high it goes at full strength, how wide it is at the rim and at its tip, how far it sways. Picture pixels. */
export const HIGH = 150, FOOT = 8, TIP = 26, SWAY = 12, THICK = .34;

export interface Slice { /** Middle, from the point it rises from. */ x: number; w: number; /** 0…1. */ a: number; /** −1…1: which side is turned to us and catches the light. */ side: number }
/** The ribbon at height `h` (0 at the rim … 1 at the tip) and time `t`; `n` tells two ribbons of one vessel apart. */
export function slice(h: number, t: number, n = 0): Slice {
  const u = t * .14 * (n ? 1.13 : 1), p = n * 2.4, twist = PI * (h * 1.25 - u * 2.1) + p * 1.7, open = h * (2 - h);
  const x = SWAY * open * (Math.sin(2 * PI * (h * .72 - u) + p) * .8 + Math.sin(2 * PI * (h * 1.35 - u * 1.7) + p * 2) * .26);
  return { x, w: (FOOT + (TIP - FOOT) * h) * (.62 + .38 * Math.abs(Math.cos(twist))), a: THICK * (1 - soft(h)) * (.82 + .18 * Math.cos(twist * 2)), side: Math.sin(twist) };
}

export interface Puff { x: number; y: number; r: number; a: number }
/** Every so often the little engine lets one go. Seconds. */
export const EVERY = 2.4, LASTS = 1.9;
/** One cloud out of the chimney `age` seconds after it left: it bulges, drifts back and comes apart. */
export function puffs(age: number, seed: number): Puff[] {
  const k = age / LASTS; if (k < 0 || k >= 1) return []; const out = 1 - (1 - k) ** 2.2, a = Math.min(1, age / .08) * (1 - soft((k - .3) / .7));
  return [[0, 0, 1], [-.78, .16, .74], [.7, .24, .68], [-.2, -.62, .7], [.42, -.46, .56]].map(([dx, dy, s], i) => { const far = 1 + k * (1.1 + .25 * Math.sin(seed * 3 + i * 2)), r = 3 + 9 * out; return { x: dx * r * far - 15 * k * k - 4 * out, y: dy * r * far * .9 - 5 - 34 * out, r: r * s * (1 - k * .25), a }; });
}
