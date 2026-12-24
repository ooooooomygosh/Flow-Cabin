// What it looks like outside and which hand has painted it. The weather panel writes here, the stage reads it.
import { createStore } from '../lib/store.ts';
import type { Light, StyleId } from '../stage/types.ts';

export interface SceneState {
  /** Two sets of paintings of the same rooms. */
  style: StyleId;
  /** null follows the real clock. */
  hour: number | null;
  /** 0…1 each. They move together with their sounds (src/outside links them). */
  rain: number; snow: number; wind: number;
  /** The lamp of the room one is in. */
  lamp: boolean;
  fps: 30 | 60;
  /** Render resolution. auto lowers itself when frames take too long. */
  quality: 'auto' | 'high' | 'low';
}
export const scene = createStore<SceneState>({ style: 'ink', hour: null, rain: 0, snow: .35, wind: .15, lamp: true, fps: 60, quality: 'auto' });
export const STYLES: { id: StyleId; name: string }[] = [{ id: 'ink', name: '线描' }, { id: 'soft', name: '柔彩' }];
export const hourNow = (h: number | null) => { if (h != null) return h; const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
/** Winter light: late mornings, early evenings. */
export const lightAt = (h: number): Light => (h >= 7.5 && h < 16.25 ? 'day' : (h >= 16.25 && h < 18.75) || (h >= 6.25 && h < 7.5) ? 'dusk' : 'night');
