// Development only: a trunk that has seen some journeys.
import { LINES, TRIPS, lineOn } from './lines.ts';
import type { Ticket } from './tickets.ts';

const NOTES = ['写论文第三章', '', '改开题报告', '读完那本游记', '整理照片', '', '把方案从头到尾再写一遍，这次不改字体', '背单词', '给奶奶写信', '画插图', '', '复习线性代数'];
export function pretendTickets(now = Date.now()): Ticket[] {
  const n = 37, q = new URLSearchParams(location.search).get('tickets'), many = q == null ? n : +q; let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, out: Ticket[] = [];
  for (let i = 0; i < many; i++) { const from = now - (i * 1.4 + .3) * 864e5 - r() * 2e7, line = lineOn(from), early = r() < .2, [min, st] = TRIPS[Math.floor(r() ** .7 * 3)], k = early ? Math.max(1, st - 1) : st, m = early ? line.at[k] + 2 : min; out.push({ no: many - i, from, till: from + m * 6e4, line: line.id, to: line.stops[k], min: m, note: NOTES[i % NOTES.length], early }); }
  return LINES.length ? out : [];
}
