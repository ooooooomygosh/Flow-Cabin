// The attic: the room of what stays. A drawer for each of the 24 solar terms, an album, and the camera that fills it.
import { effect } from '../../ambience/index.ts';
import { go } from '../../app/nav.ts';
import { book, inside, openAlbum, takePhoto } from '../../album/index.tsx';
import type { Room } from '../types.ts';
import { dayOf } from '../../days/model.ts';
import { attic, drawers } from './state.ts';
import { TERMS, termOn } from './terms.ts';
import { layTable } from './table.ts';
import { spin } from './globe.ts';
import { View } from './View.tsx';

/** The leaf she holds marks no page in particular: some photo, or some card out of the drawers. */
function anything(): void {
  const prints = inside(), full = drawers().flatMap((s, i) => (s.length ? [i + 1] : [])), n = Math.floor(Math.random() * (prints.length + full.length)); effect('page', .6);
  if (n < prints.length) openAlbum(prints[n].id); else attic.set({ card: full[n - prints.length], back: false, year: null, came: 'drawer' });
}
export const days: Room = {
  id: 'days', name: '阁楼', note: '相册和二十四节气', View, live: layTable,
  now: () => { const today = dayOf(Date.now()), s = termOn(today); return s.from === today ? `今天${TERMS[s.no - 1].name}` : today.endsWith('-01-01') ? '新的一年，新的一本' : ''; },
  things: {
    album: { label: () => (book.get().open ? null : '翻开相册'), run: () => { effect('page', .8); openAlbum(); } },
    camera: { label: () => '拍一张', run: () => void takePhoto() },
    leaf: { label: () => '随手翻一张', run: anything },
    globe: { label: () => '唱片日记', run: () => { effect('page', .5); void spin().then(() => go('journal')); } },
  },
};
