// 唱机: the record that is on, its words on the wall, its songs in the sleeve.
import { go } from '../../app/nav.ts';
import { current, player, toggle, useCurrent } from '../../player/index.ts';
import type { Room } from '../types.ts';
import { useEffect } from 'react';
import { Disc } from './Disc.tsx';
import { Moon } from './Moon.tsx';
import { Start } from './Start.tsx';
import { Wall, take, wall } from './Wall.tsx';
import { needle } from './arm.ts';
import { justShut } from './away.ts';
import { putSomethingOn } from './start.ts';
import './listen.css';

const only = { label: () => null, can: () => false };
function View() { const on = useCurrent(); useEffect(needle, []); return <><Wall />{on && <Disc />}<Start /><Moon /></>; }

export const listen: Room = {
  id: 'listen', name: '唱机', note: '歌词在墙上', View,
  things: {
    deck: { label: () => (player.get().playing ? '停' : '放歌'), run: () => { if (current()) toggle(); else void putSomethingOn(); } },
    // The sleeve brings the songs that are in it.
    cover: { label: () => (!current() ? '去唱片架' : wall.get().slip === 'songs' ? null : '这张里的歌'), run: () => { if (!current()) go('shop'); else if (!justShut(wall)) take('songs'); } },
    moon: only, window: only,
  },
};
