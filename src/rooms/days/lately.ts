// Which days lie on the open pages of the album. No page, tested in node.
import { addDays, dayOf, isBlank, type Day } from '../../days/model.ts';

const SMALL = 6;
/** The last days with something on them, today's first. */
export function lately(now: number, at: (k: string) => Day, first: string | null, today: Day): Day[] {
  const out = [today]; let k = dayOf(now); for (let i = 0; i < 90 && first && k > first && out.length <= SMALL; i++) { k = addDays(k, -1); const d = at(k); if (!isBlank(d)) out.push(d); } return out;
}
