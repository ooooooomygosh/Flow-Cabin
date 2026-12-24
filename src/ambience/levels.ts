// Slider positions to gains, and the saved form of the room sounds.
import type { AmbienceState, SoundId } from './index.ts';

const unit = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback);
/** Squared, so the lower half of a slider is useful for sounds that should stay in the background. */
export const fromLevel = (v: number) => unit(v, 0) ** 2;
export const masterGain = (v: number) => unit(v, 0) ** 1.5;
export function revive(doc: unknown, ids: readonly SoundId[]): Partial<AmbienceState> {
  const d = (doc && typeof doc === 'object' ? doc : {}) as Partial<Record<keyof AmbienceState, unknown>>, l = (d.hand && typeof d.hand === 'object' ? d.hand : {}) as Record<string, unknown>; // `levels` of older versions was everything that sounded, weather and all: the places know that by themselves now
  const hand: AmbienceState['hand'] = {}; for (const id of ids) if (typeof l[id] === 'number' && Number.isFinite(l[id])) hand[id] = unit(l[id], 0);
  return { levels: {}, hand, master: unit(d.master, 0.7), muted: d.muted === true, effects: unit(d.effects, 0.6), vinyl: unit(d.vinyl, 0) };
}
