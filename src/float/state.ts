// How the windows on the desktop look, kept with everything else, and which of them are out. The main window's side.
import { createStore } from '../lib/store.ts';
import { persist } from '../lib/persist.ts';
import { bridge } from '../bridge/index.ts';
import { FLOATS, reviveFloats, type Floats, type Small } from './shape.ts';

export const floats = createStore<Floats>(FLOATS);
/** As far as the main window has heard. */
export const out = createStore<Record<Small, boolean>>({ player: false, words: false });
export const initFloats = (): void => { persist(floats, 'floats', (s) => s, reviveFloats); };
export const toggleFloat = (who: Small): void => bridge.window.float(who, !out.get()[who]);
