// The attic: the room of what stays. The open book on the table has today on its left page and the photos on its right, the camera fills it, and there is a drawer for each of the 24 solar terms.
import { effect } from '../../ambience/index.ts';
import { go } from '../../app/nav.ts';
import { dayOf, monthOf } from '../../days/model.ts';
import { book, openAlbum, takePhoto } from '../../album/index.tsx';
import { mapNow } from '../../scene/look.ts';
import type { Room } from '../types.ts';
import { layTable } from './table.ts';
import { View } from './View.tsx';

/** Today on a sheet of its own, or the page of the calendar with all the days of this month. */
export const toDay = (): void => { effect('page', .5); go('journal', { tab: dayOf(Date.now()) }); };
export const toDays = (): void => { effect('page', .5); go('journal', { tab: monthOf(dayOf(Date.now())) }); };
export const toAlbum = (): void => { if (book.get().open) return; effect('page', .8); openAlbum(); };
/** The middle of the open book on the painting. */
const FOLD = 893;
export const days: Room = {
  id: 'days', name: '记录', note: '听过的歌、做完的事、拍下的照片', View, live: layTable,
  things: { // what the pages of the book are is written on them (View.tsx)
    album: { label: () => null, run: ({ x }) => (x < mapNow().ox + FOLD * mapNow().k ? toDay() : toAlbum()) },
    camera: { label: () => '拍一张，随时按 P', run: () => void takePhoto() },
  },
};
