// What the cat feels like doing, from what goes on around it. Pure, so that it can be tested by the hour.
import type { ActId, Pose } from './acts.ts';

export interface Around {
  held: boolean;
  /** Something is finished and it has brought the note about it. */ letter: boolean;
  focus: 'none' | 'focus' | 'held' | 'break';
  playing: boolean;
  /** Milliseconds since somebody touched it, or came close. */ alone: number;
  /** Milliseconds of music without a pause. */ music: number;
  /** Hour of the day, 0…24. */ hour: number;
}
const MIN = 60_000;
export const late = (hour: number): boolean => hour >= 23 || hour < 5.5;

export function wants(a: Around): Pose {
  if (a.held) return 'held';
  if (a.letter) return 'letter';
  if (a.focus === 'focus') return 'read'; // it works when you work
  const sleepy = late(a.hour) ? 2.5 * MIN : 9 * MIN;
  if (a.playing) return a.alone > sleepy * 2.4 ? 'curl' : a.music > 3 * MIN && a.alone > MIN ? 'loafphones' : 'phones';
  if (a.focus === 'held') return 'loaf';
  if (a.alone > sleepy) return 'curl';
  return a.alone > 1.5 * MIN ? 'loaf' : 'sit';
}

export type Whim = ActId | 'knead' | 'page' | 'peek' | 'blink' | 'drowse' | 'smile' | 'ear' | 'look';
/** A small thing done of its own accord, and how long until the next. `r` are two numbers 0…1. */
export function whim(p: Pose, a: Around, r: [number, number]): { do: Whim; next: number } {
  const [x, y] = r, pick = (o: [Whim, number][]): Whim => { let s = x * o.reduce((n, [, w]) => n + w, 0); for (const [k, w] of o) if ((s -= w) <= 0) return k; return o[0][0]; }, tired = late(a.hour) || a.alone > 4 * MIN;
  if (p === 'read') return { do: pick([['blink', 6], ['page', 2.2], ['ear', 1.4]]), next: 3200 + y * 6500 }; // beside someone who works it keeps still
  if (p === 'curl') return { do: pick([['ear', 5], ['peek', 1]]), next: 9000 + y * 22_000 };
  if (p === 'held') return { do: 'ear', next: 700 + y * 900 };
  if (p === 'letter') return { do: pick([['blink', 5], ['ear', 1], ['smile', 1]]), next: 2200 + y * 3200 };
  if (p === 'phones' || p === 'loafphones') return { do: pick([['blink', 7], ['smile', 1.6], ['drowse', tired ? 3 : 1], ['ear', 1]]), next: 2600 + y * 4600 };
  if (p === 'loaf') return { do: pick([['blink', 7], ['drowse', 2], ['ear', 2], ['look', 1.5], ['knead', a.focus === 'break' ? 1.4 : .5]]), next: 2600 + y * 5200 };
  return { do: pick([['blink', 9], ['ear', 2], ['look', 2.4], ['wash', 1], ['yawn', tired ? 1.6 : .4], ['bow', .4], ...(a.focus === 'break' ? [['eat', 1.2], ['hunt', .8]] as [Whim, number][] : [])]), next: 2300 + y * 4600 };
}

/** A hand that goes back and forth over the fur. Give it every place of the pointer; it answers whether that is stroking. */
export function createStroke() {
  let last: { x: number; y: number; t: number } | null = null, way = 0, turns = 0, dir = 0, on = 0;
  return {
    move(x: number, y: number, t: number, over: boolean): boolean {
      const l = last; last = { x, y, t }; if (!over) { way *= .5; if (t - on > 240) { way = turns = 0; } return t - on < 240 && on > 0; }
      if (!l || t - l.t > 260) { way = turns = 0; dir = 0; return false; }
      const dx = x - l.x, step = Math.hypot(dx, y - l.y); if (step > 160) return false; way = way * Math.exp(-(t - l.t) / 900) + step;
      if (Math.abs(dx) > 1.5) { const d = Math.sign(dx); if (dir && d !== dir) turns++; dir = d; }
      if (way > 54 && turns >= 1 || on && t - on < 500 && way > 12) { on = t; return true; } return false;
    },
    /** Still being stroked, although the hand rests for a moment. */
    lasts: (t: number) => on > 0 && t - on < 900,
    end() { on = 0; way = turns = 0; last = null; },
  };
}
/** Something quick runs about in front of its paws. */
export function createTease() {
  let last: { x: number; t: number } | null = null, dir = 0, turns: number[] = [];
  return (x: number, t: number, near: boolean): boolean => {
    const l = last; last = { x, t }; if (!near || !l || t - l.t > 200) { if (!near) turns = []; return false; }
    const v = (x - l.x) / Math.max(1, t - l.t); if (Math.abs(v) < .45) return false; const d = Math.sign(v); if (dir && d !== dir) turns = [...turns.filter((k) => t - k < 1300), t]; dir = d;
    if (turns.length < 4) return false; turns = []; return true;
  };
}
