// 唱片架: one's records on the wall, to look through and to put on. Sleeves on three ledges, crates below, and what she takes up is in her hands.
import type { Room, Thing } from '../types.ts';
import { counter, crates, inHand, openCrate, play, refresh, saysOf, type Crate } from './state.ts';
import { View } from './View.tsx';

/** What is in it is written on its label. The one that stands open is only a crate. */
const crate = (id: Crate, label: string): Thing => { const can = () => crates().includes(id) && counter.get().crate !== id; return { can, label: () => (can() ? label : null), run: () => { if (can()) openCrate(id); } }; };
export const shop: Room = {
  id: 'shop', name: '唱片架', note: '挑一张放上', View,
  live: refresh,
  things: {
    sleeve: { can: () => !!inHand(), label() { const i = inHand(); return i ? saysOf(i) : null; }, run() { const i = inHand(); if (i) play(i); } },
    crate1: crate('mine', '看我的唱片'), crate2: crate('lists', '看歌单'), crate3: crate('online', '看网上收藏的'),
    books: { label: () => null, can: () => false },
  },
};
