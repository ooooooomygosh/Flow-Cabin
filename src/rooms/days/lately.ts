// Which days lie on the open pages of the album. No page, tested in node.
import { addDays, dayOf, isBlank, type Day } from '../../days/model.ts';
import { same } from '../../plan/model.ts';

const SMALL = 6, DONE = 3;
/** The last things of a day, the latest first, each once with all its time. `at`: when it was begun last. */
export function doneOf(day: Day, most = DONE): { note: string; sec: number; at: number }[] {
  const out: { note: string; sec: number; at: number }[] = []; for (const f of [...day.focus].sort((a, b) => b.at - a.at)) { if (!f.note) continue; const had = out.find((x) => same(x.note, f.note)); if (had) had.sec += f.sec; else out.push({ note: f.note, sec: f.sec, at: f.at }); } return out.slice(0, most);
}
/** The last days with something on them, today's first. */
export function lately(now: number, at: (k: string) => Day, first: string | null, today: Day): Day[] {
  const out = [today]; let k = dayOf(now); for (let i = 0; i < 90 && first && k > first && out.length <= SMALL; i++) { k = addDays(k, -1); const d = at(k); if (!isBlank(d)) out.push(d); } return out;
}
