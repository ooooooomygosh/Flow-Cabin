// One entry point for everything that can be built, usable in a worker, on the page and in tests.
import { ground, seeded, type Stereo } from './dsp.ts';
import { SHOTS, SOUND_LAYERS, SURFACE } from './synth.ts';
import type { EffectId, SoundId } from './index.ts';

export type Recipe = SoundId | EffectId | 'surface';
/** Nothing here reaches above 12 kHz, so a lower rate saves a third of the memory. */
export const RATE = 32_000;
const isShot = (id: Recipe): id is EffectId => id in SHOTS;
export const layerCount = (id: Recipe): number => (isShot(id) ? 1 : id === 'surface' ? SURFACE.length : SOUND_LAYERS[id].length);
export function build(id: Recipe, layer: number, seed: number, rate = RATE): Stereo {
  if (isShot(id)) { const s = SHOTS[id]; return s.make(Math.round(s.sec * rate), rate, seeded(seed)); }
  const l = (id === 'surface' ? SURFACE : SOUND_LAYERS[id])[layer];
  return ground(l.make(Math.round(l.sec * rate), rate, seeded(seed + layer * 7919)), 160, rate);
}
/** How far each sound may be opened, in dB on top of the built loudness: at full level they sit at a similar distance from the ear. */
export const OPEN: Record<SoundId, number> = { rain: 8, storm: 6, wind: 5, waves: 4, fire: 7, crickets: 14, birds: 10, cafe: 6, train: 5 };
