// How far a stretch of work has come, for whatever in a painting tells the time: the jug, the fire, the windows, the stars.
import { focus, reading } from './clock.ts';
import { told } from './told.ts';

/** Without an end the painting is full after this long. Seconds. */
const LONG = 1500;
/** How far it was when the work ended. */
let had = 0;
const of = (length: number | null, sec: number): number => { const k = Math.max(0, Math.min(1, sec / (length ?? LONG))); return k > .998 ? 1 : k; };
focus.subscribe((s, p) => { if (p.mode === 'focus' && s.mode !== 'focus') had = of(p.length, ((p.pausedAt ?? Date.now()) - p.startedAt - p.held) / 1000); });
/** 0…1. In the break it goes back again, and after the end it stands there for as long as the row over the song speaks of it. null: nobody works, and the place is simply as it is. */
export function share(): number | null {
  const f = focus.get(); return f.mode === 'focus' ? of(f.length, reading().elapsed) : f.mode === 'break' ? had * (1 - Math.max(0, Math.min(1, reading().progress))) : told.get().what === 'done' ? had : null;
}
/** Something is going forward in the picture: not paused, not full. */
export const goesOn = (): boolean => { const f = focus.get(); return f.mode === 'focus' && f.pausedAt == null && share()! < 1; };
