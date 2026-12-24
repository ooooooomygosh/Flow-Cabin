// The kitchen: the jug tells the time. It fills drop by drop while one works, the last drop falls when the bell rings, and in the break the coffee is drunk.
import { useEffect, useRef, type CSSProperties } from 'react';
import { focus, useReading } from '../../focus/index.tsx';
import { goesOn, share } from '../../focus/share.ts';
import { shown } from '../../scene/look.ts';
import { Pin } from '../../scene/pin.tsx';
import type { Room } from '../types.ts';
import { COMMON } from '../common.ts';
import { place, steam } from './steam.ts';
import { lever } from './switch.ts';
import './brew.css';

const level = (): number => share() ?? 0;
/** The middle of the rim of her mug. */
const MUG: [number, number] = [887, 671];

function View() {
  const there = shown.use((s) => s.at === 'brew' && !!s.art), air = useRef<HTMLCanvasElement>(null); useReading();
  useEffect(() => (there ? steam('brew', [{ name: 'mug', at: MUG, on: () => air.current, power: () => (focus.get().mode === 'break' ? 1.3 : .8) }]) : undefined), [there]);
  useEffect(() => (there ? lever() : undefined), [there]);
  return <><Pin box={place(MUG)} className="still mist"><canvas ref={air} /></Pin>{goesOn() && <Drip />}</>;
}
/** Drops fall from the filter to where the coffee stands now. */
function Drip() { const fall = 805 - 242 * level() - 586; return fall < 16 ? null : <Pin box={[614, 578, 34, 230]} className="drip still"><i style={{ '--fall': `${fall.toFixed(0)}px` } as CSSProperties} /><s style={{ top: fall + 5 }} /></Pin>; }

export const brew: Room = { id: 'brew', name: '厨房', note: '咖啡一滴一滴，满一壶就是到点', View, live(stage) { stage.wish.fill = level(); }, things: { switch: COMMON.lamp } };
