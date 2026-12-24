// Imports nothing but the store helper: the player reads these values while it is still loading, so this file has to be finished first.
import { createStore } from '../lib/store.ts';
import type { Quality } from '../shared/types.ts';

export interface SettingsState { quality: Quality; /** Crossfade between tracks of different albums, seconds. Albums always play gapless. */ crossfade: number; /** Even out loudness. */ level: boolean; /** Play the record change when an album is put on. */ ritual: boolean; /** The line being sung, at the foot of the room. */ subtitle: boolean; /** A song comes up when a stretch of work begins and none is playing. */ song: boolean; keepAwake: boolean; closeToTray: boolean }
export const settings = createStore<SettingsState>({ quality: 'high', crossfade: 4, level: true, ritual: true, subtitle: true, song: true, keepAwake: false, closeToTray: true });
export const FADE_MOST = 12;

const flag = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
export function revive(d: Partial<SettingsState>): Partial<SettingsState> {
  const s = settings.get();
  return { quality: d.quality === 'standard' || d.quality === 'high' || d.quality === 'lossless' ? d.quality : s.quality, crossfade: typeof d.crossfade === 'number' && d.crossfade >= 0 ? Math.min(FADE_MOST, d.crossfade) : s.crossfade, level: flag(d.level, s.level), ritual: flag(d.ritual, s.ritual), subtitle: flag(d.subtitle, s.subtitle), song: flag(d.song, s.song), keepAwake: flag(d.keepAwake, s.keepAwake), closeToTray: flag(d.closeToTray, s.closeToTray) };
}
