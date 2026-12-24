// The kitchen follows the breaks of the timer, wherever they were started.
import { createStore } from '../../lib/store.ts';
import { persist } from '../../lib/persist.ts';
import { focus, reading, startBreak, startFocus, type FocusState } from '../../focus/index.tsx';
import { read } from '../../focus/machine.ts';
import { startLine } from '../../plan/state.ts';
import { COLD, SIP, cupsOn, fillOf, kindOf, longer, pourInto, putDown, restWords, reviveCups, reviveRest, stillWaiting, type Cup, type KindId, type Rest } from './pot.ts';

export interface Kitchen {
  kind: KindId;
  /** In the jug already when this stretch of the break began. */ from: number;
  /** When the coffee was done, epoch ms. null: nothing is standing there. */ ready: number | null;
  cups: Cup[];
  breathing: boolean; /** The lid of the little box is up. */ box: boolean; /** Asked for a cup in the middle of a session, or for another one. */ asked: boolean; say: string | null;
  /** What the cup interrupted. It waits here until it is taken up again or something else is begun. */ rest: Rest | null;
  /** Counts the clicks on the empty jug: the cups on the menu answer. */ nudge: number;
}
export const kitchen = createStore<Kitchen>({ kind: 'pour', from: 0, ready: null, cups: [], breathing: false, box: false, asked: false, say: null, rest: null, nudge: 0 });
let begun = false, adding = false, /** Seconds of this break before the last five minutes were added. */ had = 0;
export function open(): void { if (begun) return; begun = true; persist(kitchen, 'brew', (s) => ({ cups: s.cups, rest: s.rest }), (d) => ({ cups: reviveCups(d.cups), rest: reviveRest(d.rest) })); }

export const standing = (now = Date.now()): boolean => { const r = kitchen.get().ready; return r != null && now - r < COLD; };
export const level = (): number => (focus.get().mode === 'break' ? fillOf(kitchen.get().from, reading().progress) : standing() ? 1 : 0);
export const today = (): Cup[] => { open(); return cupsOn(kitchen.get().cups, Date.now()); };
/** The work that lies there half done, if any. */
export const waiting = (): Rest | null => stillWaiting(kitchen.get().rest, Date.now());
/** Back to it for exactly what was left. */
export function takeUp(r: Rest): void { startFocus({ minutes: r.min, note: r.note }); }
/** The way out of a break: to what lies there half done, else to the next line of the sheet. */
export function onward(): { text: string; run: () => void } { open(); const r = waiting(), note = focus.get().note.trim(); return r && (!note || note === r.note) ? { text: restWords(r), run: () => takeUp(r) } : { text: '接着做', run: startLine }; }
export const pour = (minutes: number): void => { startBreak(minutes); };
/** Five more minutes. The timer knows only a new break for that; the jug goes on from where it is. */
export function more(): void { const from = level(), left = reading().left ?? 0; adding = true; startBreak(longer(left)); adding = false; kitchen.set({ from }); }

/** The break is over, one way or the other. */
function poured(p: FocusState, rests: boolean): void {
  const now = Date.now(), due = p.startedAt + (p.length ?? 0) * 1000, end = Math.min(now, due), sec = had + (end - p.startedAt) / 1000; had = 0; open();
  kitchen.set((k) => ({ ready: rests && now >= due - 900 ? due : null, from: 0, asked: false, ...(sec >= SIP && { cups: pourInto(k.cups, { at: end - sec * 1000, kind: k.kind, min: Math.round(sec / 60) }) }) }));
}
focus.subscribe((s, p) => {
  if (p.mode === 'break') {
    // The same break, looked at again or moved with the clock, is no new one.
    if (s.mode === 'break' && (s.startedAt !== s.seenAt || s.startedAt <= p.startedAt)) return;
    // More time for the same cup: it keeps its name.
    if (s.mode === 'break' && adding) { had += (s.startedAt - p.startedAt) / 1000; return; }
    poured(p, s.mode === 'idle');
  }
  // A cup in the middle of a session: the rest of it is kept, with its name.
  if (s.mode === 'break' && p.mode === 'focus') { open(); kitchen.set({ rest: p.rangAt != null ? null : putDown(read(p, Date.now()).left, p.note, Date.now()) }); }
  else if (s.mode === 'focus' && p.mode !== 'focus' && kitchen.get().rest) kitchen.set({ rest: null });
  if (s.mode === 'break') { had = 0; kitchen.set({ kind: kindOf((s.length ?? 300) / 60).id, from: 0, ready: null, asked: false }); }
  else if (s.mode === 'focus' && p.mode !== 'focus') kitchen.set({ ready: null, asked: false });
});
if (import.meta.env.DEV && typeof window !== 'undefined') Object.assign(window, { brew: { kitchen, more } });
