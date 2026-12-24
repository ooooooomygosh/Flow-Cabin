// Where we are: a painted scene, or a page that lies over it.
import { createStore } from '../lib/store.ts';
import { isFirstStart, persist } from '../lib/persist.ts';
import type { SceneId } from '../stage/types.ts';
import { sayer } from '../focus/index.tsx';
import { FRESH, reviveBeen, type Been } from './places.ts';
export { SCENES } from './places.ts';

export type Page = 'library' | 'album' | 'playlist' | 'journal' | 'settings';
export type View = SceneId | Page;
export type LibraryTab = 'shelf' | 'tracks' | 'artists';
export interface Place { view: View; id?: string; tab?: string; q?: string }
export interface NavState {
  view: View; id?: string; tab?: string; q?: string;
  past: Place[];
  /** Panels that open beside the scene without leaving it. */
  panel: 'focus' | 'queue' | null;
  /** Nothing has moved for a while in a scene: controls fade away. */
  idle: boolean;
}
const PAGES: Page[] = ['library', 'album', 'playlist', 'journal', 'settings'];
export const nav = createStore<NavState>({ view: 'house', past: [], panel: null, idle: false });
export const isScene = (v: View): v is SceneId => !PAGES.includes(v as Page);
export const been = createStore<Been>(FRESH);

export function go(view: View, p: Omit<Place, 'view'> = {}): void {
  const s = nav.get();
  if (s.view === view && s.id === p.id && s.tab === (p.tab ?? s.tab) && s.q === (p.q ?? s.q)) return;
  const here: Place = { view: s.view, id: s.id, tab: s.tab, q: s.q };
  const same = s.view === view && s.id === p.id; // switching a tab is not a step
  nav.set({ view, id: p.id, tab: p.tab ?? (same ? s.tab : undefined), q: p.q ?? (same ? s.q : undefined), past: same ? s.past : [...s.past, here].slice(-30), idle: false, panel: isScene(view) ? s.panel : null });
}
export function back(): void { const s = nav.get(); const p = s.past.at(-1) ?? { view: been.get().last }; nav.set({ view: p.view, id: p.id, tab: p.tab, q: p.q, past: s.past.slice(0, -1), idle: false }); }
export function togglePanel(p: 'focus' | 'queue'): void { nav.set((s) => ({ panel: s.panel === p ? null : p })); }

/** From the house to the room one came from, from anywhere else to the house. */
export const home = (): void => go(nav.get().view === 'house' ? been.get().room : 'house');

export function initNav(): void {
  persist(been, 'been', (s) => s, reviveBeen);
  nav.subscribe((s, p) => { if (s.view !== p.view && isScene(s.view)) been.set({ last: s.view, ...(s.view !== 'house' && { room: s.view }) }); });
  if (!isFirstStart()) nav.set({ view: been.get().last });
  sayer.on.push(() => document.hasFocus() && ['desk', 'brew', 'train'].includes(nav.get().view)); // these rooms say themselves that time is up
}
