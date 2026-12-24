// Room sounds and small one-shot effects. Independent of the music volume.
import { createStore } from '../lib/store.ts';
import { persist } from '../lib/persist.ts';
import type { IconName } from '../ui/icons.tsx';
import { revive } from './levels.ts';
import { apply, fire, prepare } from './mixer.ts';
/** The shared audio context and the vinyl stage, for the player. */
export { audio, awake, checkClock, hold, latency, letGo, output } from './context.ts';
export { Fader } from './fader.ts';
export { createVinyl, type Vinyl } from './vinyl.ts';

export type SoundId = 'rain' | 'storm' | 'wind' | 'waves' | 'fire' | 'crickets' | 'birds' | 'cafe' | 'train';
export type EffectId = 'needle' | 'lift' | 'switch' | 'chime' | 'purr' | 'page' | 'cup';
export const SOUNDS: { id: SoundId; name: string; icon: IconName }[] = [
  { id: 'rain', name: '窗上的雨', icon: 'rain' }, { id: 'storm', name: '大雨', icon: 'cloud' }, { id: 'wind', name: '风', icon: 'wind' }, { id: 'waves', name: '海浪', icon: 'wave' }, { id: 'fire', name: '炉火', icon: 'fire' },
  { id: 'crickets', name: '夜虫', icon: 'cricket' }, { id: 'birds', name: '清晨的鸟', icon: 'bird' }, { id: 'cafe', name: '咖啡馆', icon: 'cup' }, { id: 'train', name: '列车', icon: 'train' },
];
export interface AmbienceState { levels: Partial<Record<SoundId, number>>; master: number; muted: boolean; /** Volume of the small effects. They answer to this alone, so a muted room still rings at the end of a session. */ effects: number; /** Vinyl character on the music: 0 clean … 1 worn record. */ vinyl: number }
export const ambience = createStore<AmbienceState>({ levels: {}, master: .7, muted: false, effects: .6, vinyl: 0 });
const EFFECTS: EffectId[] = ['switch', 'needle', 'lift', 'page', 'cup', 'chime', 'purr'];

/** From here on the store is the control desk: whoever writes to it is heard. */
export function initAmbience(): void {
  persist(ambience, 'ambience', (s) => ({ levels: s.levels, master: s.master, muted: s.muted, effects: s.effects, vinyl: s.vinyl }), (doc) => revive(doc, SOUNDS.map((x) => x.id)));
  apply(ambience.get(), null);
  ambience.subscribe((s, prev) => { if (s.levels !== prev.levels || s.master !== prev.master || s.muted !== prev.muted) apply(s, prev); });
  // The first touch wakes the sound card anyway; the small sounds are built right after it, away from the page.
  const warm = () => { for (const k of ['pointerdown', 'keydown'] as const) removeEventListener(k, warm, true); setTimeout(() => prepare(EFFECTS), 600); };
  for (const k of ['pointerdown', 'keydown'] as const) addEventListener(k, warm, true);
}
/** 0…1. Fades over 600 ms. */
export function setSound(id: SoundId, v: number): void {
  const n = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
  ambience.set((s) => { if ((s.levels[id] ?? 0) === n) return {}; const levels = { ...s.levels }; if (n > 0) levels[id] = n; else delete levels[id]; return { levels }; });
}
/** Play a small sound once. `gain` 0…1 scales it below the effects volume. */
export function effect(id: EffectId, gain = 1): void { fire(id, gain * ambience.get().effects ** 1.5 * 2); }
