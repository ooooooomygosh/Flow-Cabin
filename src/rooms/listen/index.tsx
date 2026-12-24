// The listening room: the words on the wall, the song in the record, the lamp and the moon.
import { go } from '../../app/nav.ts';
import { effect } from '../../ambience/index.ts';
import { current, player, toggle, useCurrent } from '../../player/index.ts';
import { hourNow, lightAt, scene } from '../../scene/state.ts';
import type { Room } from '../types.ts';
import { Disc } from './Disc.tsx';
import { Empty } from './Empty.tsx';
import { Moon } from './Moon.tsx';
import { Wall, take, wall } from './Wall.tsx';
import { justShut } from './away.ts';
import './listen.css';

const light = () => lightAt(hourNow(scene.get().hour));
function View() { const on = useCurrent(); return <><Wall />{on ? <Disc /> : <Empty />}<Moon /></>; }

export const listen: Room = {
  id: 'listen', name: '听歌', note: '歌词在墙上', View,
  now: () => (player.get().playing ? `在放 ${current()?.title ?? ''}` : ''),
  things: {
    deck: { label: () => (!current() ? '挑一张放上去' : player.get().playing ? '停一下' : '放'), run: () => { if (current()) toggle(); else go('shop'); } },
    // By day the lamp is off and there is nothing to darken.
    lamp: { label: () => (light() === 'day' ? null : scene.get().lamp ? '关灯听' : '开灯'), get run() { return light() === 'day' ? undefined : () => { effect('switch'); scene.set((s) => ({ lamp: !s.lamp })); }; } },
    // The sleeve brings the songs that are in it; the moon has its own pane (Moon.tsx), and the window leads nowhere: one listens here.
    cover: { label: () => (wall.get().slip === 'songs' ? null : current()?.album ?? current()?.title ?? '还没放唱片'), run: () => { if (!current()) go('shop'); else if (!justShut(wall)) take('songs'); } },
    moon: { label: () => null }, window: { label: () => null },
  },
};
