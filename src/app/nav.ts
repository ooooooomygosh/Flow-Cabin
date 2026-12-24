// Where we are: a painted scene, or a page that lies over it.
import { createStore } from '../lib/store.ts';
import { isFirstStart, persist } from '../lib/persist.ts';
import type { SceneId } from '../stage/types.ts';
import { PANEL, WIDE } from '../scene/area.ts';
import { sayer } from '../focus/index.tsx';
import { FRESH, reviveBeen, type Been } from './places.ts';
import { WORDS, isPlace } from './places.ts';
export { SCENES, isPlace } from './places.ts';

export type Page = 'library' | 'album' | 'playlist' | 'journal' | 'settings';
export type View = SceneId | Page;
export type LibraryTab = 'shelf' | 'tracks' | 'artists' | 'lists';
export interface Place { view: View; id?: string; tab?: string; q?: string }
export interface NavState {
  view: View; id?: string; tab?: string; q?: string;
  past: Place[];
  /** Panels that open beside the scene without leaving it. */
  panel: 'queue' | 'outside' | null;
  /** Nothing has moved for a while in a scene: controls fade away. */
  idle: boolean;
  /** Somebody is just coming home (./arrive.ts): the controls are not there yet, and the house one sees is no place one sat down at. */
  arriving?: boolean;
}
const PAGES: Page[] = ['library', 'album', 'playlist', 'journal', 'settings'];
export const nav = createStore<NavState>({ view: FRESH.place, past: [], panel: null, idle: false });
export const isScene = (v: View): v is SceneId => !PAGES.includes(v as Page);
export const been = createStore<Been>(FRESH);
/** Two pages do not take the room away: a day is a sheet of paper in it, and the settings open beside it. */
export const seen = (v: View): boolean => isScene(v) || v === 'journal' || v === 'settings';
/** The room on the stage. Days are read in the attic, one that was opened from its star under the sky. */
export const roomOf = (v: View): SceneId => { const { last } = been.get(); return isScene(v) ? v : v === 'journal' && last !== 'roof' ? 'days' : last; };
/** So much of the window is taken by what is open at its right. */
export const sideNow = (s = nav.get()): number => (s.view === 'settings' ? WIDE : s.panel ? PANEL : 0);

export function go(view: View, p: Omit<Place, 'view'> = {}): void {
  const s = nav.get();
  if (s.view === view && s.id === p.id && s.tab === (p.tab ?? s.tab) && s.q === (p.q ?? s.q)) return;
  const here: Place = { view: s.view, id: s.id, tab: s.tab, q: s.q };
  const same = s.view === view && s.id === p.id; // switching a tab is not a step
  nav.set({ view, id: p.id, tab: p.tab ?? (same ? s.tab : undefined), q: p.q ?? (same ? s.q : undefined), past: same ? s.past : [...s.past, here].slice(-30), idle: false, panel: isScene(view) ? s.panel : null });
}
export function back(): void { const s = nav.get(); const p = s.past.at(-1) ?? { view: been.get().last }; nav.set({ view: p.view, id: p.id, tab: p.tab, q: p.q, past: s.past.slice(0, -1), idle: false }); }
export function togglePanel(p: 'queue' | 'outside'): void { nav.set((s) => ({ panel: s.panel === p ? null : p })); }

/** Back to where one sat last. */
export const sit = (): void => { if (!isPlace(nav.get().view)) go(been.get().place); };
/** One of the four words of the strip. */
export const word = (n: number): void => { if (n) go(WORDS[n].rooms[0]); else sit(); };

export function initNav(): void {
  persist(been, 'been', (s) => s, reviveBeen);
  nav.subscribe((s, p) => { if (s.view !== p.view && isScene(s.view) && !s.arriving) been.set({ last: s.view, ...(isPlace(s.view) && { place: s.view }) }); });
  if (!isFirstStart()) nav.set({ view: been.get().place });
  sayer.on.push(() => document.hasFocus()); // the row over the song and the time at the top say themselves that time is up
}
