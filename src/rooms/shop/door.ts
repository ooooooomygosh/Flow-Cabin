// The way into the shop from elsewhere: which crate stands open, what is looked for, and whether the pen is already in the hand. It knows nothing of the shop, so anybody may use it.
import { createStore } from '../../lib/store.ts';
import { go } from '../../app/nav.ts';

export type Crate = 'mine' | 'lists' | 'online';
export interface Ask { crate: Crate; q?: string; write: boolean }
export const door = createStore<{ ask: Ask | null }>({ ask: null });
/** Into the shop with the cursor in its slip. */
export function toFind(q?: string, crate: Crate = 'mine'): void { door.set({ ask: { crate, q, write: true } }); go('shop'); }
/** Into the shop with this crate open. */
export function toCrate(crate: Crate): void { door.set({ ask: { crate, q: '', write: false } }); go('shop'); }
