// The record shop: choosing what to play. Sleeves on three ledges, three crates below, and what she takes up is in her hands.
import { go } from '../../app/nav.ts';
import type { Room, Thing } from '../types.ts';
import { counter, inHand, isOn, lastPut, openCrate, play, refresh, rummage, type Crate } from './state.ts';
import { View } from './View.tsx';

/** The name is written on the crate. One that is open already can be rummaged in. */
const crate = (id: Crate): Thing => ({ label: () => (counter.get().crate === id ? '随手抽一张' : null), run: () => { if (counter.get().crate === id) rummage(); else openCrate(id); } });
export const shop: Room = {
  id: 'shop', name: '唱片店', note: '挑一张唱片', View,
  live: refresh,
  now: () => (lastPut() ? `刚挑了《${lastPut()}》` : ''),
  things: {
    sleeve: { label() { const i = inHand(); return i ? (isOn(i) ? '去唱机' : '放上唱机') : null; }, run() { const i = inHand(); if (i) void play(i); else go('listen'); } },
    crate1: crate('mine'), crate2: crate('lists'), crate3: crate('online'),
    books: { label: () => null },
  },
};
