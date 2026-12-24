// Whether the search stands open, and the words in it. Alone in this file so that every part of the house can open it without pulling in what it shows.
import { createStore } from '../lib/store.ts';

export interface Find { open: boolean; q: string; /** Goes up with every call: the field takes the cursor again and its words are marked. */ asked: number }
export const find = createStore<Find>({ open: false, q: '', asked: 0 });
/** Open the search over whatever is there. Nobody is taken anywhere until something is chosen. Called once more it keeps the words. */
export function openFind(q?: string): void { find.set((s) => ({ open: true, q: q ?? (s.open ? s.q : ''), asked: s.asked + 1 })); }
export const closeFind = (): void => find.set({ open: false });
export const write = (q: string): void => find.set({ q });
