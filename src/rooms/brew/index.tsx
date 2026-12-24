// The kitchen: a break is a cup of coffee. The jug fills while one rests, and when it is full the bell has rung.
import { useEffect, useRef, type CSSProperties } from 'react';
import { effect } from '../../ambience/index.ts';
import { focus, reading, useReading } from '../../focus/index.tsx';
import { shown, theStage } from '../../scene/look.ts';
import { hourNow, lightAt, scene } from '../../scene/state.ts';
import { Card, Pin } from '../../scene/pin.tsx';
import type { Room } from '../types.ts';
import { COMMON } from '../common.ts';
import { Whisper } from '../train/Whisper.tsx';
import { Breath, breath } from './Breath.tsx';
import { place, steam } from './steam.ts';
import { lever } from './switch.ts';
import { Cup } from './Cup.tsx';
import { Slip } from './Slip.tsx';
import { cupsOn } from './pot.ts';
import { kitchen, level, open, standing, today } from './state.ts';
import './brew.css';

let steamy = 0, bite = 0; const puff = (ms = 4500) => { steamy = Date.now() + ms; };
/** The mug steams a little by itself, more while coffee is made or stands there, and with the breath while one breathes. */
const warmth = (): number => (kitchen.get().breathing ? breath.k : Date.now() < steamy ? 1.7 : focus.get().mode === 'break' ? 1.15 : standing() ? 1.3 : .8);
/** The middle of its rim. */
const MUG: [number, number] = [887, 671];
const CAKES = ['刚出炉，小心烫', '蘸一点咖啡更好吃', '这块给你留的'];

function View() {
  const k = kitchen.use((s) => ({ breathing: s.breathing, box: s.box, say: s.say })), resting = focus.use((f) => f.mode === 'break'), there = shown.use((s) => s.at === 'brew' && !!s.art);
  useEffect(() => () => { steamy = 0; kitchen.set({ breathing: false, box: false, say: null, asked: false }); }, []);
  const air = useRef<HTMLCanvasElement>(null), mist = <Pin box={place(MUG)} className="still mist"><canvas ref={air} /></Pin>;
  useEffect(() => (there ? steam('brew', [{ name: 'mug', at: MUG, on: () => air.current, power: warmth }], (y) => { breath.tip = y; }) : undefined), [there]);
  useEffect(() => (there ? lever() : undefined), [there]);
  if (k.breathing) return <>{mist}{resting && <Drip />}<Breath onEnd={() => kitchen.set({ breathing: false })} /></>;
  return <>{mist}{resting && <Drip />}<Slip />{k.box && <Cups />}{k.say && <Whisper at={[395, 742]} text={k.say} onGone={() => kitchen.set({ say: null })} />}</>;
}
/** Drops fall from the filter to where the coffee stands now. */
function Drip() { useReading(); const fall = 805 - 242 * level() - 586; return fall < 16 ? null : <Pin box={[614, 578, 34, 230]} className="drip still"><i style={{ '--fall': `${fall.toFixed(0)}px` } as CSSProperties} /><s style={{ top: fall + 5 }} /></Pin>; }
/** The cups of the day, on a card out of the little box. */
function Cups() {
  const all = cupsOn(kitchen.use((s) => s.cups), Date.now()), two = (n: number) => String(n).padStart(2, '0');
  useEffect(() => { const shut = () => kitchen.set({ box: false }), down = (e: PointerEvent) => { const t = e.target; if ((t instanceof Element && t.closest('.cups')) || (t instanceof HTMLCanvasElement && theStage()?.pick(e.clientX, e.clientY) === 'box')) return; shut(); }, key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } }; addEventListener('pointerdown', down, true); addEventListener('keydown', key, true); return () => { removeEventListener('pointerdown', down, true); removeEventListener('keydown', key, true); }; }, []);
  return <Card at={[112, 700]} side="above" quiet className="slip cups"><h2>今天喝了 {all.length} 杯</h2><ul>{all.slice(-8).map((c) => { const d = new Date(c.at); return <li key={c.at}><Cup kind={c.kind} /><span className="num">{two(d.getHours())}:{two(d.getMinutes())}</span></li>; })}</ul></Card>;
}

/** By day there is nothing to switch. */
const byDay = () => lightAt(hourNow(scene.get().hour)) === 'day';
const left = () => Math.max(1, Math.ceil((reading().left ?? 0) / 60));
export const brew: Room = {
  id: 'brew', name: '厨房', note: '煮一壶咖啡，歇一会儿', View,
  live(stage) { open(); stage.wish.fill = level(); },
  now: () => (focus.get().mode === 'break' ? `还歇 ${left()} 分钟` : standing() ? '咖啡好了' : ''),
  things: {
    jug: {
      label: () => { const m = focus.get().mode; return m === 'break' ? `还有 ${left()} 分钟` : m === 'idle' && standing() ? '倒一杯' : null; },
      run: () => { const m = focus.get().mode; if (m !== 'idle') return; effect('cup'); if (standing()) { kitchen.set({ ready: null }); puff(9000); } else kitchen.set((k) => ({ nudge: k.nudge + 1 })); },
    },
    bell: { label: () => '敲一下', run: () => { effect('chime', .6); theStage()?.strokeCat(); } },
    kettle: { label: () => '跟着热气喘口气', run: () => kitchen.set({ breathing: true, box: false, say: null }) },
    mug: { label: () => '喝口热的', run: () => { effect('cup'); puff(); } },
    cakes: { label: () => '玛德琳', run: () => { effect('cup', .4); kitchen.set({ say: CAKES[bite++ % CAKES.length] }); } },
    pans: { label: () => null, run: () => effect('cup', .5) },
    box: { label: () => { const n = today().length; return kitchen.get().box ? null : n ? `今天喝了 ${n} 杯` : '今天还没喝'; }, run: () => { if (today().length) { effect('page', .5); kitchen.set((s) => ({ box: !s.box })); } } },
    flowers: { label: () => null },
    switch: { label: () => (byDay() ? null : COMMON.lamp.label()), get run() { return byDay() ? undefined : COMMON.lamp.run; } },
  },
};
