// The sheet on the wall: what there is to do, day by day.
import { nextOf, open } from '../../plan/model.ts';
import { plan as saved, runningItem, todayItems } from '../../plan/state.ts';
import { theStage } from '../../scene/look.ts';
import type { Room } from '../types.ts';
import { Sheet } from './Sheet.tsx';
import { dawn, sheet, show, writeHere } from './sheet.ts';

const todo = () => todayItems().filter(open);
/** Cannot decide? The vase draws one of today's, never the same twice in a row. */
function draw(): void {
  const s = sheet.get(), all = todo(), pool = all.filter((i) => i.id !== s.pick), x = pool[Math.floor(Math.random() * pool.length)]; if (!x) return; if (s.day !== s.today) show(s.today); sheet.set({ pick: x.id }); theStage()?.greet(2);
}
export const plan: Room = {
  id: 'plan', name: '日程', note: '写下要做的事', View: Sheet, live: dawn,
  now() { const run = runningItem(), n = todo().length; return run ? `在做「${run.title}」` : n ? `今天还有 ${n} 件` : ''; },
  things: {
    pens: { label: () => '写一件', run: writeHere },
    vase: { label: () => (todo().length > 1 ? '替我挑一件' : null), run: draw },
    sheet: { label: () => null, run: writeHere },
  },
};
if (import.meta.env.DEV) Object.assign(window, { plan: { saved, sheet, nextOf } });
