// Coming home. The first time one stands before the house, its windows light up one after another, and then one goes in through the one of the study to where one sits. Once a day there is a
// short word of it, otherwise the app opens right at the place. Any key and any click ends it. Never while somebody works, and not with anything in the address: tests and pictures want what they ask for.
import { theStage, wake } from '../scene/look.ts';
import { scene } from '../scene/state.ts';
import { dayOf } from '../days/model.ts';
import { focus } from '../focus/clock.ts';
import { on } from '../lib/bus.ts';
import { coming, house } from '../rooms/house/index.tsx';
import { been, nav } from './nav.ts';

/** Milliseconds: the windows, the moment before the door opens, and how long after that the controls come. */
const LONG = { lights: 1500, stand: 350, then: 1000 }, SHORT = { lights: 260, stand: 80, then: 900 };
/** Whoever has not seen the house by then goes straight in. */
const PATIENCE = 6000;
const ease = (x: number) => x * x * (3 - 2 * x);

export function arrive(): void {
  const q = new URLSearchParams(location.search), asked = q.get('arrive'), { came, place } = been.get(), today = dayOf(Date.now()), first = asked == null ? !came : asked !== 'short', t = first ? LONG : SHORT;
  if (asked == null && ([...q.keys()].length > 0 || came === today || focus.get().mode !== 'idle' || matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  let done = false, clock: ReturnType<typeof setInterval> | undefined, late: ReturnType<typeof setTimeout> | undefined; const from = first ? 0 : .45; coming.k = from; nav.set({ view: 'house', past: [], arriving: true });
  const sit = (soon: number) => { if (done) return; done = true; clearInterval(clock); clearTimeout(late); lit(); nav.set({ view: place }); setTimeout(() => { coming.k = null; nav.set({ arriving: false }); for (const k of KINDS) removeEventListener(k, stop, true); }, soon); };
  const begin = (): void => { // not for a window that nobody looks at: it was opened behind others, or by the system in the morning
    if (done) return; if (asked == null && !document.hasFocus()) { sit(0); return; } been.set({ came: today }); void theStage()?.warm(place, scene.get().style); const start = performance.now();
    clock = setInterval(() => { const x = (performance.now() - start) / t.lights; coming.k = from + (1 - from) * ease(Math.min(1, x)); const st = theStage(); if (st && st.scene === 'house') house.live!(st); wake(400); if (x * t.lights > t.lights + t.stand) sit(t.then); }, 40);
  };
  const lit = on('room:lit', begin); late = setTimeout(() => sit(0), PATIENCE);
  const stop = (e: Event): void => { if (e instanceof KeyboardEvent && (e.metaKey || e.ctrlKey)) return; e.stopPropagation(); if (e.type !== 'pointerdown') e.preventDefault(); sit(200); }; // it only ends this, and does nothing else
  for (const k of KINDS) addEventListener(k, stop, { capture: true, passive: false });
}
const KINDS = ['keydown', 'pointerdown', 'click', 'wheel'] as const;
