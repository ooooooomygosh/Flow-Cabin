// Where the light of each room comes from, in pixels of the painted master: the lamp or the fire, and the window. The glass of the player catches both.
import type { Plate, SceneId } from '../../stage/types.ts';

type Lamp = { at: [x: number, y: number]; /** Its flame in ALIVE (src/stage/alive.ts): the light trembles with it. */ flame?: number; warm?: number };
export const LAMPS: Record<SceneId, { lamp: Lamp; window: [x: number, y: number] }> = {
  desk: { lamp: { at: [377, 285] }, window: [560, 180] }, plan: { lamp: { at: [60, -60] }, window: [1640, 300] }, shop: { lamp: { at: [575, 500] }, window: [1420, 260] },
  listen: { lamp: { at: [655, 440] }, window: [1400, 240] }, rest: { lamp: { at: [795, 540], flame: 0, warm: 1 }, window: [180, 240] }, brew: { lamp: { at: [1050, 120] }, window: [430, 200] },
  train: { lamp: { at: [305, 470] }, window: [650, 330] }, roof: { lamp: { at: [544, 825], flame: 0, warm: .6 }, window: [900, 120] }, days: { lamp: { at: [232, 205], flame: 0 }, window: [900, 210] },
  house: { lamp: { at: [826, 640], flame: 1 }, window: [300, 120] },
};
export type Rgb = [number, number, number];
/** How strong lamp and window are, and what colour the window has. */
export const GLOW: Record<Plate, { lamp: number; window: number; sky: Rgb }> = {
  day: { lamp: .10, window: .85, sky: [1, .96, .90] }, grey: { lamp: .06, window: .6, sky: [.86, .93, 1] }, dusk: { lamp: .8, window: .35, sky: [1, .78, .66] }, night: { lamp: 1, window: .16, sky: [.55, .68, 1] }, dim: { lamp: 0, window: .42, sky: [.50, .64, 1] },
};
export const LAMP: Rgb = [1, .80, .53], FIRE: Rgb = [1, .66, .34];
/** Rooms without a roof: what falls from the sky lies on the glass. */
export const OPEN_SKY: ReadonlySet<SceneId> = new Set(['roof', 'house']);
