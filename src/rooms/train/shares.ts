// The station is painted once for every light, season and state of the lamp. While the stage goes from one to another several of those pictures lie on top of each other: how much of each. Pure.
import type { Light } from '../../stage/types.ts';

export type Lit = Exclude<Light, 'dim'>;
/** What the stage shows: between which two lights the land is and how far, the same for the season, and how dark it has become inside, 0…1. */
export interface Look { from: Lit; to: Lit; out: number; white: boolean; year: number; dark: number }
export interface Part { light: Lit; white: boolean; /** Made for a carriage with the lamp out. By day there is none. */ out: boolean; share: number }
const ease = (x: number) => x * x * (3 - 2 * x);
export function shares(l: Look): Part[] {
  const o = l.from === l.to ? 1 : ease(l.out), y = ease(Math.min(1, l.year)), all: Part[] = [];
  for (const [white, a] of [[l.white, 1 - y], [!l.white, y]] as const) for (const [light, b] of [[l.from, 1 - o], [l.to, o]] as const) for (const [out, c] of light === 'day' ? [[false, 1]] as const : [[false, 1 - l.dark], [true, l.dark]] as const) if (a * b * c > 0) all.push({ light, white, out, share: a * b * c });
  return all;
}
/** The stage darkens what lies on the painting when the lamp is out, but outside it does not get darker. The pictures for that are this many times too dim, and on the way there it takes just what the dark takes away. */
const DIM = 2.6;
export const gainAt = (dark: number): number => 1 / (1 - (1 - 1 / DIM) * dark) - 1;
