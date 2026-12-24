// Two small things a new playlist needs: its name is asked for when it opens, and songs can be picked for it from everything on the shelf.
import { createStore } from '../lib/store.ts';
import { back, go, nav } from '../app/nav.ts';
import { toPlaylist } from './actions.ts';
import { createPlaylist, onOpenList } from './store.ts';

let naming: string | null = null;
/** Is this the list that was just made? Its page opens with the cursor in the name. */
export const unnamed = (id: string): boolean => naming === id;
export const named = (): void => { naming = null; };
export function nameIt(id: string): void { naming = id; toPlaylist(id); }
onOpenList(nameIt);
export const newList = (): void => nameIt(createPlaylist().id);

/** `list`: the playlist songs are being picked for. `q`: what is typed into the field over the songs. */
export const picking = createStore<{ list: string | null; q: string }>({ list: null, q: '' });
export function pickFor(id: string): void { go('library', { tab: 'tracks', q: '' }); picking.set({ list: id, q: '' }); }
export function picked(): void { const id = picking.get().list, from = nav.get().past.at(-1); if (from?.view === 'playlist' && from.id === id) back(); else if (id) toPlaylist(id); }
// Whichever way one leaves the songs, the picking is over.
nav.subscribe((s) => { if (picking.get().list && (s.view !== 'library' || s.tab !== 'tracks')) picking.set({ list: null, q: '' }); });
