// What the sheet shows right now. Not saved: whoever comes in finds today.
import { createStore } from '../../lib/store.ts';
import { addDays } from '../../days/model.ts';
import { weekOf } from '../../plan/model.ts';
import { today } from '../../plan/state.ts';

export interface SheetState { today: string; /** The day on the sheet. */ day: string; /** Monday of the week in the strip. */ week: string; edit: string | null; count: string | null; /** Just written: it runs onto the paper. */ fresh: string | null }
const fresh = (): SheetState => { const t = today(); return { today: t, day: t, week: weekOf(t)[0], edit: null, count: null, fresh: null }; };
export const sheet = createStore<SheetState>(fresh());
export const reset = (): void => sheet.set(fresh());
export const show = (day: string): void => sheet.set({ day, week: weekOf(day)[0], edit: null, count: null, fresh: null });
/** The next or the last week, opened at its Monday; this week at today. */
export function turn(d: 1 | -1): void { const s = sheet.get(), week = addDays(s.week, d * 7), here = weekOf(s.today)[0]; show(week === here ? s.today : week); }
/** Only the strip, while something is carried over it. */
export const leaf = (d: 1 | -1): void => sheet.set((s) => ({ week: addDays(s.week, d * 7) }));
/** Called four times a second: at four in the morning a sheet that shows today goes on to the new day. */
export function dawn(): void { const t = today(), s = sheet.get(); if (t === s.today) return; if (s.day === s.today) show(t); sheet.set({ today: t }); }

/** The writing line puts itself here, so that the blank paper can lead to it. `left`: what stood on it when somebody went away without saying it. */
export const pen: { line: HTMLInputElement | null; left: string } = { line: null, left: '' };
export const writeHere = (): void => pen.line?.focus({ preventScroll: true });
