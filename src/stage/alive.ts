// What else is alive in each painting, for both styles: things that sway in the draught, open flames whose light plays on the room, the record.
// Everything is in pixels of the painted master and happens in the shaders, so none of it needs a picture of its own.
import type { Light, SceneId } from './types.ts';

/** A branch, a curtain, a tassel: the ellipse it moves in, the point it hangs from or grows out of, how far its loose end goes and how fast. */
export interface Sway { at: [x: number, y: number]; r: [rx: number, ry: number]; from: [x: number, y: number]; far: number; pace: number; /** Behind the window panes: the frame in front of it stands still. */ out?: boolean }
/** An open flame, or a face and a floor that one shines on (`with`: the flame they follow). */
export interface Flame { at: [x: number, y: number]; r: number; amp: number; pace?: number; with?: number; /** It is the lamp of the room and goes out with it. */ lamp?: boolean }
export interface Alive { sway?: Sway[]; flames?: Flame[]; disc?: { at: [x: number, y: number]; r: [rx: number, ry: number] }; smoke?: [x: number, y: number, size: number][]; /** Lights outside that pass through the carriage. */ passing?: boolean }

const branch = (x: number, y: number, rx: number, ry: number, fx: number, fy: number, far = 2.6, pace = 1): Sway => ({ at: [x, y], r: [rx, ry], from: [fx, fy], far, pace }), outside = (...a: Parameters<typeof branch>): Sway => ({ ...branch(...a), out: true });
export const ALIVE: Record<SceneId, Alive> = {
  desk: { sway: [branch(152, 380, 108, 118, 70, 500, 3)], flames: [{ at: [1583, 178], r: 120, amp: .30, pace: 1.1 }], disc: { at: [210, 656], r: [186, 35] }, smoke: [[745, 402, 8], [560, 428, 7]] },
  rest: {
    sway: [branch(80, 385, 105, 90, 55, 470, 2.2), outside(150, 90, 260, 140, 60, -60, 4, .8), outside(215, 465, 130, 70, 200, 540, 2.2, .9)],
    flames: [{ at: [795, 530], r: 430, amp: .24 }, { at: [1275, 420], r: 300, amp: .13, with: 0 }, { at: [560, 860], r: 420, amp: .15, with: 0 }, { at: [1050, 720], r: 330, amp: .14, with: 0 }, { at: [943, 170], r: 95, amp: .20, pace: 1.2 }, { at: [140, 555], r: 120, amp: .30, pace: .9 }],
  },
  listen: { sway: [branch(1048, 210, 84, 325, 1048, -120, 5, .55)], disc: { at: [833, 603], r: [148, 34] } },
  shop: { sway: [branch(1565, 570, 80, 62, 1575, 625, 1.8)] },
  brew: { sway: [branch(85, 285, 100, 90, 90, 360, 2.4), branch(235, 320, 90, 85, 225, 390, 2.8, 1.2), outside(280, 100, 330, 150, 60, 260, 3, .6), outside(640, 100, 250, 150, 700, 280, 2.6, .7), branch(1630, 610, 60, 90, 1630, 520, 1.6, .7)] },
  train: { sway: [branch(28, 400, 80, 480, 28, -60, 3.4, 1.6), branch(58, 500, 34, 75, 55, 400, 4.5, 2.1), branch(1600, 120, 85, 60, 1610, 40, 1.6, 1.9)], passing: true },
  roof: { sway: [branch(190, 740, 210, 130, 60, 830, 3, 1.1)], flames: [{ at: [544, 825], r: 260, amp: .20, lamp: true }, { at: [900, 840], r: 260, amp: .08, with: 0 }] },
  days: { sway: [branch(405, 115, 120, 95, 405, 200, 2.4)], flames: [{ at: [232, 205], r: 340, amp: .10, pace: .7, lamp: true }] },
  plan: { sway: [branch(1032, 500, 74, 120, 940, 690, 2.4), branch(1512, 470, 62, 560, 1512, -60, 4.5, .5), outside(1620, 300, 90, 320, 1640, 640, 2.4, .7)] },
  house: { sway: [branch(150, 170, 330, 230, 40, 420, 2.6, .7), branch(430, 335, 60, 45, 415, 385, 1), branch(812, 135, 50, 42, 810, 175, 1)], flames: [{ at: [1052, 565], r: 150, amp: .30 }, { at: [735, 678], r: 60, amp: .22, pace: 1.2 }, { at: [916, 678], r: 60, amp: .22, pace: 1.1 }, { at: [783, 178], r: 40, amp: .25 }, { at: [1300, 98], r: 90, amp: .10, pace: .7 }], smoke: [[413, 24, 34], [978, 10, 30]] },
};

/** Smooth noise along one line, 0…1. */
export function hum(x: number, seed = 0): number { const i = Math.floor(x), f = x - i, h = (n: number) => { const s = Math.sin((n + seed * 57.3) * 127.1) * 43758.5453; return s - Math.floor(s); }, k = f * f * (3 - 2 * f); return h(i) * (1 - k) + h(i + 1) * k; }
/** How much a flame is brighter (or darker) than its mean at this moment, about −1…1: a slow breath, a quick tremble, now and then a gust that presses it down. */
export function flame(t: number, seed: number, pace = 1): number { const u = t * pace, gust = Math.max(0, hum(u * .31, seed + 9) - .72) * 3.2; return (hum(u * 1.7, seed) - .5) * .8 + (hum(u * 5.6, seed + 3) - .5) * .8 + (hum(u * 12.5, seed + 6) - .5) * .45 - gust * .5; }
/** Flames count less when the sun is in the room. */
export const inLight = (l: Light): number => l === 'day' ? .3 : l === 'dusk' ? .8 : l === 'dim' ? 1.25 : 1;
