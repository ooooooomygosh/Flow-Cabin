// The ride: any stretch of work, whoever began it and wherever, is also a journey on the line of its day. While nobody works the train stands at the platform it has come to.
import { on } from '../../lib/bus.ts';
import { focus } from '../../focus/index.tsx';
import { journey, stopAt, whereAt, type Journey } from './journey.ts';
import { lineOn, type Line } from './lines.ts';

export function journeyNow(): Journey | null { const f = focus.get(); return f.mode === 'focus' ? journey(lineOn(f.startedAt), f.length) : null; }
let end: { line: Line; to: number; day: string } | null = null; const day = () => new Date().toDateString();
/** Where the train stands: at the last station it has reached today, else at the little platform of the cabin. */
export const standing = (): { line: Line; i: number } => (end?.day === day() ? { line: end.line, i: end.to } : { line: lineOn(), i: 0 });
on('focus:end', (e) => { const j = journey(lineOn(e.startedAt), e.planned), w = whereAt(j, e.seconds, e.planned != null && e.seconds > e.planned); end = w.n ? { line: j.line, to: stopAt(j, w.n).i, day: day() } : null; });
