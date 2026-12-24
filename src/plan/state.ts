// The sheet: keeps it, counts the rounds of focus that belong to an item, and says once when an hour has come.
import { createStore } from '../lib/store.ts';
import { persist } from '../lib/persist.ts';
import { on, toast } from '../lib/bus.ts';
import { bridge } from '../bridge/index.ts';
import { effect } from '../ambience/index.ts';
import { focus, startFocus } from '../focus/clock.ts';
import { RECORDED_FROM } from '../focus/machine.ts';
import { addDays, dayOf } from '../days/model.ts';
import { EMPTY, add, carry, change, dueBetween, isRound, leftovers, nextOf, nudge, ofDay, open, order, remove, restore, revive, type Fresh, type Item, type Plan } from './model.ts';
import { during, meant } from './offers.ts';
import { dayWord } from './read.ts';

export const plan = createStore<Plan>(EMPTY);
const items = () => plan.get().items, find = (id: string | null) => (id ? items().find((i) => i.id === id) ?? null : null);
export const today = (): string => dayOf(Date.now());

let begun = false, timer: ReturnType<typeof setTimeout> | undefined, seen = 0;
/** Safe to call more than once, but not before the saved documents are loaded (boot in lib/persist.ts). */
export function initPlan(): void {
  if (begun) return; begun = true; seen = Date.now();
  const mock = import.meta.env.DEV && new URLSearchParams(location.search).has('mock');
  if (mock) void import('./mock.ts').then((m) => plan.set({ items: m.pretend(new URLSearchParams(location.search).get('plan')) })); else persist(plan, 'plan', (s) => s, (d) => revive(d));
  plan.subscribe((s, p) => { if (s.items === p.items) return; seen = Date.now(); arm(); }); arm(); // an hour that has passed when it is written down is not news
  addEventListener('focus', arm); document.addEventListener('visibilitychange', arm);
}
// The room comes up after the documents are there. A session that ended while the app was closed is told even earlier.
on('room:lit', initPlan);

// ---- hours ---------------------------------------------------------------------------------------------------------
const LATE = 5 * 60_000;
/** Says what is due now and waits for the next. After sleep or a stopped timer an hour long past is left alone. */
function arm(): void {
  const now = Date.now(), { due, next } = dueBetween(items(), seen, now); seen = now; clearTimeout(timer);
  const say = due.filter((i) => dueBetween([i], now - LATE, now).due.length && runningItem()?.id !== i.id);
  if (say.length) { const { chime } = focus.get(); if (chime > 0) effect('chime', chime); bridge.app.notify(say.map((i) => i.title).join('、'), `${say[0].time} 了`); }
  if (next != null) timer = setTimeout(arm, Math.min(next - now + 20, 10 * 60_000));
}

// ---- focus ---------------------------------------------------------------------------------------------------------
let starting: string | null = null;
on('focus:start', (e) => { initPlan(); const id = starting ?? todayItems().find((i) => open(i) && i.title === e.note)?.id ?? null; starting = null; plan.set({ link: id }); }); // the same words at the desk mean the same thing
/** The session that has just ended: the thing it was for, its words and seconds, and whether it filled a round. `at` 0: too short to speak of. */
export const ended = createStore<{ id: string | null; note: string; sec: number; round: boolean; at: number }>({ id: null, note: '', sec: 0, round: false, at: 0 });
on('focus:end', (e) => {
  initPlan(); const x = meantBy(e.note), round = !!x && isRound(e.seconds, e.planned); plan.set({ link: null }); if (x && round) plan.set({ items: change(items(), x.id, { did: x.did + 1 }) });
  ended.set({ id: x?.id ?? null, note: e.note, sec: e.seconds, round, at: e.seconds >= RECORDED_FROM ? Date.now() : 0 }); if (focus.get().mode === 'idle' && (x || todayItems().some(open))) focus.set({ note: '' }); else wipe(); // put down: the line is for what comes next
});
/** Words of something that is ticked off do not wait at the timer. */
const wipe = () => { const f = focus.get(); if (f.mode !== 'focus' && f.note && !meant(items(), f.note, Date.now()) && todayItems().some((i) => i.title === f.note)) focus.set({ note: '' }); };
on('break:end', wipe);

// ---- for the other rooms -------------------------------------------------------------------------------------------
/** What stands on today's sheet, in its order. */
export const todayItems = (): Item[] => { initPlan(); return ofDay(items(), today()); };
/** What to do next today, null when nothing is left. */
export const nextItem = (): Item | null => { initPlan(); return nextOf(items(), Date.now(), putDown()); };
/** What was worked on last, for a few hours: whoever has just put it down is offered something else first. */
export const putDown = (): string | null => { const e = ended.get(); return Date.now() - e.at < 3 * 3600_000 ? e.id : null; };
const meantBy = (note: string): Item | null => { initPlan(); return during(items(), plan.get().link, note, Date.now()); };
/** The item the running session is for. */
export const runningItem = (): Item | null => { const f = focus.get(); return f.mode === 'focus' ? meantBy(f.note) : null; };
/** Starts the timer with the item's title. Every session that is nearly finished adds a round to it. */
export function startItem(id: string, min?: number): void { initPlan(); const x = find(id); if (!x) return; starting = id; startFocus({ note: x.title, minutes: min }); starting = null; }
/** What the line at the timer stands for: the thing one has written or picked there, or what comes next. */
export const lineItem = (): Item | null => { initPlan(); const f = focus.get(); if (f.mode !== 'focus') return meant(items(), f.note, Date.now(), putDown()); const x = runningItem(); return x?.title === f.note ? x : null; };
/** Starts what stands in that line. */
export function startLine(): void { startLineFor(); }
/** For so many minutes, instead of the usual time. */
export function startLineFor(min?: number): void { const x = lineItem(); if (x) startItem(x.id, min); else startFocus({ minutes: min }); }
/** The same as hooks: they draw again when the answer changes. */
export const useLineItem = (): Item | null => { focus.use((f) => ({ mode: f.mode, note: f.note })); ended.use((e) => e.id); return plan.use(() => lineItem()); };
export const useNextItem = (): Item | null => plan.use(() => nextItem());
export const useRunningItem = (): Item | null => { focus.use((f) => ({ mode: f.mode, note: f.note })); return plan.use(() => runningItem()); };

// ---- writing -------------------------------------------------------------------------------------------------------
const short = (t: string) => { const c = [...t]; return c.length > 14 ? `${c.slice(0, 13).join('')}…` : t; };
/** Does something that can be taken back for a few seconds. */
function undoable(text: string, ids: string[], next: Item[], more: Partial<Plan> = {}): void { const was = plan.get(); plan.set({ items: next, ...more }); toast(text, { label: '撤销', run: () => plan.set({ items: restore(items(), was.items, ids), ...('settled' in more ? { settled: was.settled } : {}) }) }); }

export function write(f: Fresh): Item { const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7); plan.set({ items: add(items(), id, f) }); return find(id)!; }
export function tick(id: string): void { const x = find(id); if (!x) return; plan.set({ items: change(items(), id, { doneAt: open(x) ? Date.now() : undefined }) }); wipe(); }
export function edit(id: string, p: Partial<Pick<Item, 'title' | 'day' | 'time' | 'want'>>): void {
  const x = find(id); if (!x) return; const next = change(items(), id, p), named = runningItem()?.id === id && focus.get().note.trim() === x.title; if (p.day && p.day !== x.day) undoable(`挪到${dayWord(p.day, today())}了`, [id], next); else plan.set({ items: next });
  if (p.title && named) focus.set({ note: find(id)!.title }); // the session goes on under the new words
}
export const move = (id: string, day: string): void => edit(id, { day });
export const later = (id: string): void => { const x = find(id); if (x) move(id, addDays(x.day < today() ? today() : x.day, 1)); };
export const place = (id: string, before: string | null): void => plan.set({ items: order(items(), id, before) });
export const step = (id: string, d: 1 | -1): void => plan.set({ items: nudge(items(), id, d) });
export function drop(id: string): void { const x = find(id); if (x) undoable(`删了「${short(x.title)}」`, [id], remove(items(), id)); }
/** The open ones of the days before come to today, or stay where they are and are not mentioned again. */
export function bring(yes: boolean): void { const t = today(), left = leftovers(items(), plan.get().settled, t); if (yes) undoable(`带过来 ${left.length} 件`, left.map((i) => i.id), carry(items(), left, t), { settled: t }); else plan.set({ settled: t }); }
