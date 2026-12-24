// The night train: a stretch of work as a journey. The train stands at the platform, pulls out when one begins, passes its stations and arrives when the time is up.
import { useEffect } from 'react';
import { shown } from '../../scene/look.ts';
import { steam } from '../brew/steam.ts';
import type { Room } from '../types.ts';
import { Board } from './Board.tsx';
import { platforms, travel } from './platform.ts';
import './train.css';

function View() {
  const there = shown.use((s) => s.at === 'train' && !!s.art);
  useEffect(() => (there ? steam('train', [{ name: 'tea', at: [473, 590], size: .8, power: () => .8 }]) : undefined), [there]);
  useEffect(() => (there ? platforms() : undefined), [there]);
  return <Board />;
}
export const train: Room = { id: 'train', name: '列车', note: '一站一站往前开，到站就是到点', View, live(stage) { stage.wish.travel = travel(); } };
