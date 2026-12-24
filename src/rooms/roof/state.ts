// What goes on on the roof: which month the telescope looks at, the evening one did not want to wait for, falling stars and wishes.
import { createStore } from '../../lib/store.ts';
import { persist } from '../../lib/persist.ts';
import { on, toast } from '../../lib/bus.ts';
import { addMonths, dayOf, monthOf } from '../../days/model.ts';
import { firstMonth } from '../../days/state.ts';
import { effect } from '../../ambience/index.ts';
import { isScene, nav } from '../../app/nav.ts';
import { hourNow, lightAt, scene } from '../../scene/state.ts';
import { isRound } from '../../plan/model.ts';
import { reviveKept, type Kept, type P, type Wish } from './sky.ts';

export interface Roof {
  /** The month overhead. null is this one. */
  month: string | null;
  /** The way the telescope turned last. */
  way: -1 | 0 | 1;
  /** A falling star that can still be caught, in pixels of the painting. */
  fall: { id: number; from: P; to: P } | null;
  /** Where one was caught; the slip there is waiting for words. */
  ask: P | null;
  /** The one that is falling, or has been caught, is one of those owed for a session. */
  due: boolean;
  /** How often the branches have been shaken. */
  shaken: number;
}
export const roof = createStore<Roof>({ month: null, way: 0, fall: null, ask: null, due: false, shaken: 0 });
export const wishes = createStore<Kept>({ list: [], owed: 0 });

export const today = (): string => dayOf(Date.now());
export const month = (): string => roof.get().month ?? monthOf(today());

let begun = false;
/** Saved documents are only there once the app has started, so this is called by whoever comes first. */
export function begin(): void { if (begun) return; begun = true; persist(wishes, 'wishes', (s) => s, reviveKept); }
// A session one has stayed for is followed by a falling star, as soon as somebody looks at a dark sky.
on('focus:end', (e) => { if (!e.finished || !isRound(e.seconds, e.planned)) return; begin(); wishes.set((s) => ({ owed: Math.min(3, s.owed + 1) })); });
// In another room the telescope turns back to tonight. On a page that lies over the roof it stays where it was.
nav.subscribe((s, p) => { if (s.view !== p.view && isScene(s.view) && s.view !== 'roof') roof.set({ month: null, way: 0, fall: null, ask: null }); });

export const canStep = (n: -1 | 1): boolean => { const m = addMonths(month(), n); return n > 0 ? m <= monthOf(today()) : m >= firstMonth(); };
export function step(n: -1 | 1): void { if (canStep(n)) turnTo(addMonths(month(), n)); }
export function turnTo(m: string): void { const was = month(); if (m === was) return; roof.set({ month: m === monthOf(today()) ? null : m, way: m < was ? -1 : 1, ask: null, fall: null }); effect('page', .4); }

// ---- waiting for the dark ------------------------------------------------------------------------------------------
const DARK = 21;
/** Somebody did not want to wait, and the scene still stands at that hour. */
export const waited = (): boolean => wishes.get().waited !== undefined && scene.get().hour === DARK;
export function waitForDark(): void { wishes.set({ waited: scene.get().hour }); scene.set({ hour: DARK }); }
export function backToNow(): void { const h = wishes.get().waited; wishes.set({ waited: undefined }); if (h !== undefined) scene.set({ hour: h }); }
/** Once it is dark outside anyway the clock is given back without a word. */
export function letClockGo(): void { const h = wishes.get().waited; if (h === undefined) return; if (scene.get().hour !== DARK) wishes.set({ waited: undefined }); else if (h === null && lightAt(hourNow(null)) === 'night') backToNow(); }

// ---- wishes --------------------------------------------------------------------------------------------------------
/** It has flown by, or been answered. Only now it is no longer owed: whoever leaves in between will see it another evening. */
export function flown(): void { if (roof.get().due) wishes.set((s) => ({ owed: Math.max(0, s.owed - 1) })); roof.set({ fall: null, ask: null, due: false }); }
export function make(text: string, at: P): Wish { const w: Wish = { id: Date.now(), day: today(), text: text.trim(), at }; wishes.set((s) => ({ list: [...s.list, w] })); return w; }
export function letGo(w: Wish): void { wishes.set((s) => ({ list: s.list.filter((x) => x.id !== w.id) })); toast('放它走了', { label: '留下', run: () => wishes.set((s) => (s.list.some((x) => x.id === w.id) ? {} : { list: [...s.list, w].sort((a, b) => a.id - b.id) })) }); }
