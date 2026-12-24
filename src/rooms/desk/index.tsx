// The desk: one stretch of work at a time. The flip clock in the picture is the timer, and she writes the lines of the day into her book. Both are pictures, not buttons.
import { focus, reading } from '../../focus/index.tsx';
import { flipCard } from '../../scene/flip.ts';
import { dayNow } from '../../days/index.tsx';
import { on } from '../../lib/bus.ts';
import type { SceneArt } from '../../stage/types.ts';
import type { Room } from '../types.ts';
import { QUAD, createWriting, filled } from './page.ts';

const hours = flipCard('hours'), mins = flipCard('minutes'), two = (n: number) => String(n).padStart(2, '0'); let shownOn: object | null = null, book: ReturnType<typeof createWriting> | null = null, lines: number[] = [], counted = 0;
on('focus:end', () => { counted = 0; });
/** Her book: a line for every session of today, on the page before the one she writes on. */
function write(stage: { art: SceneArt | null; put(name: string, src: TexImageSource, o?: { quiet?: boolean }): void }, again: boolean): void {
  const page = stage.art?.spots.page, now = performance.now(); if (!page) return; if (page.quad !== QUAD) page.quad = QUAD; if (again) book = null; book ??= createWriting(); const f = focus.get();
  if (!counted || now - counted > 20_000) { counted = now; const live = f.mode === 'focus' ? f.startedAt : 0; lines = filled(dayNow().focus.filter((s) => s.at !== live)); }
  const c = book.step(lines); if (c) stage.put('desk.page', c, { quiet: true });
}
/** What the clock says: the time of day, or the time of the stretch. It stands at nought until somebody answers the bell. */
export function face(now = new Date()): [string, string] {
  const f = focus.get(); if (f.mode === 'idle') return [two(now.getHours()), two(now.getMinutes())];
  const r = reading(), over = f.length != null && r.elapsed > f.length, s = Math.floor(over ? (f.stay ? r.elapsed - f.length! : 0) : r.left ?? r.elapsed), m = Math.floor(s / 60); return m < 100 ? [two(m), two(s % 60)] : [two(Math.floor(m / 60)), two(m % 60)];
}
export const desk: Room = {
  id: 'desk', name: '书桌', note: '翻页钟，和她写着的一页',
  live(stage) { const fresh = shownOn !== stage; if (fresh) { shownOn = stage; hours.again(); mins.again(); } write(stage, fresh); const [h, m] = face(); hours.set(h); mins.set(m); },
};
