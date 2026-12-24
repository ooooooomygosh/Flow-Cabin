// 开始. One press begins the stretch, and with it everything that makes it one: the needle goes down and the song comes up, the sound of the place under it, the picture comes a hand's
// breadth nearer (src/scene/SceneView.tsx, as long as somebody works) and the controls leave. Whoever starts it, the slip, the sheet or the cat on the desktop: it is the same beginning.
import { effect } from '../ambience/index.ts';
import { calm } from '../app/idle.ts';
import { isPlace, nav } from '../app/nav.ts';
import { on } from '../lib/bus.ts';
import { ended, nextItem, plan, startItem, startLine, startNamed } from '../plan/index.ts';
import { open } from '../plan/model.ts';
import { player, playSoftly } from '../player/index.ts';
import { settings } from '../settings/store.ts';
import { focus, startFocus } from './clock.ts';

/** How long the song takes to come up, seconds, and how long the controls still stand there after the press. */
const UP = 3, STAND = 900;
/** `id`: a thing on the sheet. `again`: what was worked on last, once more, or the next thing when that one is ticked off. Without either what stands in the line, or what comes next. */
export function begin(o: { id?: string; again?: boolean } = {}): void {
  if (o.id) startItem(o.id); else if (o.again) once(); else startLine();
  if (!isPlace(nav.get().view)) return; calm.until = performance.now() + STAND + 1600; // a hand that moves brings them back, as always
  setTimeout(() => { if (focus.get().mode === 'focus' && isPlace(nav.get().view)) nav.set({ idle: true }); }, STAND);
}
function once(): void {
  const f = focus.get(), e = ended.get(), running = f.mode === 'focus', id = running ? plan.get().link : e.id, x = plan.get().items.find((i) => i.id === id);
  if (!x) startNamed(running ? f.note : e.note); else if (open(x)) startItem(x.id); else { const n = nextItem(); if (n) startItem(n.id); else startFocus({ note: '' }); }
}
on('focus:start', () => { if (settings.get().song && !player.get().playing) { effect('needle', .8); playSoftly(UP); } }); // the sound of the place starts by the same word (src/outside/store.ts)
