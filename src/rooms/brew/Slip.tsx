// On the free part of the counter: what to drink, how long it still takes, and the way back.
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { effect } from '../../ambience/index.ts';
import { go } from '../../app/nav.ts';
import { focus, useReading } from '../../focus/index.tsx';
import { minutes } from '../../lib/format.ts';
import { Card } from '../../scene/pin.tsx';
import { riding } from '../train/index.tsx';
import { Cup } from './Cup.tsx';
import { COLD, MENU, kindBy, readyWords, restWords } from './pot.ts';
import { kitchen, more, pour, takeUp, waiting } from './state.ts';

/** Back to the desk: to the work that was put down for the cup, or only to the desk. */
function Back() { kitchen.use((s) => s.rest); const r = waiting(); return <button type="button" className="do" onClick={() => { if (r) takeUp(r); go('desk'); }}>{r ? restWords(r) : '回书桌'}</button>; }
export function Slip() {
  const f = focus.use((s) => ({ mode: s.mode, planned: s.length != null, over: s.rangAt != null })), k = kitchen.use((s) => ({ kind: s.kind, ready: s.ready, asked: s.asked })), r = useReading(), kind = kindBy(k.kind), stood = k.ready == null ? Infinity : Date.now() - k.ready;
  const state = f.mode === 'break' ? 'brewing' : k.asked ? 'menu' : f.mode === 'focus' && !f.over ? 'busy' : f.mode === 'idle' && stood < COLD ? 'ready' : 'menu', left = Math.max(1, Math.ceil((r.left ?? 0) / 60));
  return (
    <Card key={state === 'menu' ? 'menu' : 'words'} at={[1210, 848]} side="right" gap={0} quiet className={`slip kitchen-slip ${state === 'menu' ? 'offer' : state}`}>
      {state === 'menu' && <Menu />}
      {state === 'brewing' && <><Cup kind={kind.id} steam /><p><b>{kind.name}</b><span className="num">还有 {minutes(left)}</span></p><button type="button" className="say" onClick={more}>再歇 5 分钟</button><Back /></>}
      {state === 'ready' && <><Cup kind={kind.id} steam /><p><b>{readyWords(kind, stood)}</b></p><button type="button" className="say" onClick={() => kitchen.set({ asked: true })}>再煮一杯</button><Back /></>}
      {state === 'busy' && <><p><b>{f.planned ? `手上这段还有 ${minutes(left)}` : `已经做了 ${minutes(Math.max(1, r.elapsed / 60))}`}</b></p><button type="button" className="say" onClick={() => kitchen.set({ asked: true })}>先歇一会儿</button><button type="button" className="do" onClick={() => go(riding() ? 'train' : 'desk')}>{riding() ? '回车上' : '回书桌'}</button></>}
    </Card>
  );
}
function Menu() {
  const row = useRef<HTMLDivElement>(null), nudge = kitchen.use((s) => s.nudge), seen = useRef(nudge);
  // The jug is empty and has been touched: the cups lift one after another, here is the choice.
  useEffect(() => { if (seen.current === nudge) return; seen.current = nudge; row.current!.querySelectorAll('.cup').forEach((c, i) => c.animate([{ translate: '0 0' }, { translate: '0 -3px', offset: .4 }, { translate: '0 0' }], { duration: 340, delay: i * 60, easing: 'cubic-bezier(.3, .1, .3, 1)' })); }, [nudge]);
  const key = (e: KeyboardEvent) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); const all = [...e.currentTarget.children] as HTMLElement[], i = all.indexOf(document.activeElement as HTMLElement); all[(i + d + all.length) % all.length].focus(); };
  return <div ref={row} className="menu-row" role="group" aria-label="喝哪一杯" onKeyDown={key}>{MENU.map((m) => <button key={m.id} type="button" aria-label={`${m.name}，歇 ${m.min} 分钟`} onClick={() => { effect('cup', .8); pour(m.min); }}><Cup kind={m.id} /><span className="what"><b>{m.name}</b><span className="num">{m.min} 分钟</span></span></button>)}</div>;
}
