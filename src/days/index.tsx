// Every day becomes a record: the ring is 24 hours, songs are painted in their cover colours, focus is cut in gold.
import { dayOf, type Day } from './model.ts';
import { drawDay, stage } from './paint.ts';
import { startRecording } from './state.ts';

export { dayOf, bounds, place, type Day, type FocusSpan, type Play } from './model.ts';
export { dayNow, useRev } from './state.ts';
/** The hand that draws records, for others who need one. */
export { drawBlank, drawGold, drawLight, stage } from './paint.ts';

export function initDays(): void {
  startRecording();
  if (import.meta.env.DEV) { const q = new URLSearchParams(location.search); if (q.has('mock')) void import('./mock.ts').then((m) => m.pretendYear(q.get('days'))); }
}
/** Paint the day's record. Used by the page, the shelf and the shared picture. Today is engraved up to this moment. */
export function paintDay(canvas: HTMLCanvasElement, day: Day, o: { size?: number; label?: boolean } = {}): void {
  const size = o.size ?? (canvas.clientWidth || 600), g = stage(canvas, size); if (!g) return;
  const now = Date.now(); drawDay(g, day, size / 2 - .5, { label: o.label, now: dayOf(now) === day.key ? now : null });
}
export { DaysPage } from './Page.tsx';
