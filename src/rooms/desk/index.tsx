// The desk: one stretch of work at a time. The flip clock in the picture is the timer.
import { focus, pauseFocus, reading, resumeFocus } from '../../focus/index.tsx';
import { startLine } from '../../plan/index.ts';
import { flipCard } from '../../scene/flip.ts';
import { dayNow } from '../../days/index.tsx';
import { on } from '../../lib/bus.ts';
import { go } from '../../app/nav.ts';
import { minutes, mmss } from '../../lib/format.ts';
import type { SceneArt } from '../../stage/types.ts';
import type { Room } from '../types.ts';
import { QUAD, createWriting, filled } from './page.ts';
import { Slip } from './Slip.tsx';

const hours = flipCard('hours'), mins = flipCard('minutes'), two = (n: number) => String(n).padStart(2, '0'); let shownOn: object | null = null, book: ReturnType<typeof createWriting> | null = null, lines: number[] = [], counted = 0;
on('focus:end', () => { counted = 0; });
/** Her book: the lines of today, and the one she is at. */
function write(stage: { pen: { line: number; lines: number }; art: SceneArt | null; put(name: string, src: TexImageSource, o?: { quiet?: boolean }): void }, again: boolean): void {
  const page = stage.art?.spots.page, now = performance.now(); if (!page) return; if (page.quad !== QUAD) page.quad = QUAD; if (again) book = null; book ??= createWriting(); const f = focus.get(), r = f.mode === 'focus' ? reading() : null;
  if (!counted || now - counted > 20_000) { counted = now; const live = f.mode === 'focus' ? f.startedAt : 0; lines = filled(dayNow().focus.filter((s) => s.at !== live)); }
  const c = book.step(stage.pen, lines, r && (r.left == null ? Math.min(1, r.elapsed / 1500) : r.progress), now); if (c) stage.put('desk.page', c, { quiet: true });
}
/** What the clock says: the time of day, or the time of the stretch. */
export function face(now = new Date()): [string, string] {
  const f = focus.get(); if (f.mode === 'idle') return [two(now.getHours()), two(now.getMinutes())];
  const r = reading(), over = f.length != null && r.elapsed > f.length, s = Math.round(over ? r.elapsed - f.length! : r.left ?? r.elapsed), m = Math.floor(s / 60); return m < 100 ? [two(m), two(s % 60)] : [two(Math.floor(m / 60)), two(m % 60)];
}
export const desk: Room = {
  id: 'desk', name: '书桌', note: '专注一段时间', View: Slip,
  live(stage) { const fresh = shownOn !== stage; if (fresh) { shownOn = stage; hours.again(); mins.again(); } write(stage, fresh); const [h, m] = face(); hours.set(h); mins.set(m); },
  now() { const f = focus.get(); return f.mode === 'focus' && f.pausedAt == null ? `正在专注 ${mmss(reading().elapsed)}` : ''; },
  things: {
    clock: { label() { const f = focus.get(); return f.mode === 'focus' ? (f.pausedAt != null ? '继续' : '暂停') : f.countUp ? '开始专注' : `开始 ${minutes(f.focusMin)}`; }, run() { const f = focus.get(); if (f.mode === 'focus') (f.pausedAt != null ? resumeFocus : pauseFocus)(); else startLine(); } },
    book: { label: () => '看看今天要做的', run: () => go('plan') },
    shelf: { label: () => null },
  },
};
