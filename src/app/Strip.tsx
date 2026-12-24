// The strip at the top: the house, its nine rooms, search and settings. A room shows itself before one goes there.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { IconButton, cx } from '../ui/index.tsx';
import { bridge } from '../bridge/index.ts';
import { ROOMS } from '../rooms/index.ts';
import { hover } from '../rooms/house/index.tsx';
import { scene } from '../scene/state.ts';
import { pane, theStage } from '../scene/look.ts';
import type { SceneId } from '../stage/types.ts';
import { SCENES, back, been, go, home, isScene, nav } from './nav.ts';
import { takePhoto } from '../album/index.tsx';
import { toFind } from '../rooms/shop/door.ts';
import { Thumb } from './Thumb.tsx';
import { dock, hold } from './dock/body.ts';

const PEEK = 236, names = hold('names');
export function Strip() {
  const view = nav.use((s) => s.view), room = been.use((b) => b.room), on = isScene(view), outside = view === 'house', beside = nav.use((s) => s.panel != null), drawn = pane.use((p) => p.drawn); // the records lie in the shop, the days in the attic
  const star = nav.use((s) => s.view === 'journal' && s.past.at(-1)?.view === 'roof'); // a day opened from its star still belongs to the roof
  const at: SceneId | null = on ? view : view === 'journal' ? (star ? 'roof' : 'days') : view === 'settings' ? null : 'shop', tab = at && at !== 'house' ? at : SCENES[0];
  const [peek, setPeek] = useState<{ id: SceneId; x: number } | null>(null), wait = useRef<ReturnType<typeof setTimeout>>(undefined); useEffect(() => () => clearTimeout(wait.current), []);
  // The drop of glass lies under the room one is in and goes ahead to the one that is pointed at.
  const row = useRef<HTMLElement>(null), lie = (id: SceneId | null) => { const el = id && (row.current?.children[SCENES.indexOf(id)] as HTMLElement | undefined); if (!el) { dock.tab(null); return; } const w = el.offsetWidth / 2; dock.tab({ x: row.current!.offsetLeft + el.offsetLeft + w, w: w + 11 }); };
  useLayoutEffect(() => { const put = () => lie(outside ? null : at); put(); void document.fonts.ready.then(put); addEventListener('resize', put); return () => removeEventListener('resize', put); }, [at, outside, beside]); // eslint-disable-line
  // The names stand over the middle of what a panel leaves of the picture, and go there with it.
  const stood = useRef<number>(undefined); useLayoutEffect(() => { const el = row.current!, x = el.offsetLeft, from = stood.current; stood.current = x; if (from != null && from !== x && !matchMedia('(prefers-reduced-motion: reduce)').matches) el.animate([{ transform: `translateX(${from - x}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22, .8, .24, 1)' }); }, [beside]);
  useEffect(() => { const see = () => { stood.current = row.current?.offsetLeft; }; addEventListener('resize', see); return () => removeEventListener('resize', see); }, []);
  const over = (id: SceneId, el: HTMLElement) => {
    lie(id);
    clearTimeout(wait.current); if (outside) { hover(id); return; } // the house shows the room itself
    void theStage()?.warm(id, scene.get().style); if (id === at) { setPeek(null); return; }
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2; wait.current = setTimeout(() => setPeek({ id, x }), peek ? 0 : 180);
  };
  const leave = () => { lie(outside ? null : at); clearTimeout(wait.current); hover(null); wait.current = setTimeout(() => setPeek(null), 80); };
  const to = (id: SceneId) => { clearTimeout(wait.current); setPeek(null); go(id); };
  const key = (e: KeyboardEvent<HTMLElement>) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d || e.metaKey || e.ctrlKey) return; e.preventDefault(); const all = [...e.currentTarget.children] as HTMLElement[]; all[(all.indexOf(e.target as HTMLElement) + d + all.length) % all.length]?.focus(); };
  return (
    <header className={cx('strip', on && 'over', drawn && 'drawn')} ref={names} onDoubleClick={(e) => { if (e.target === e.currentTarget) bridge.window.maximize(); }}>
      <div className="l"><IconButton icon="house" label={outside ? `回到${ROOMS[room].name}` : '小屋'} size={18} on={outside} onClick={home} />{!on && <IconButton icon="back" label="返回" size={18} onClick={back} />}</div>
      <i className="dk-tab" ref={hold('tab')} /><nav aria-label="房间" ref={row} onPointerLeave={leave} onBlur={leave} onKeyDown={key}>{SCENES.map((id) => <button key={id} type="button" tabIndex={id === tab ? 0 : -1} className={cx(at === id && 'on')} aria-current={at === id ? 'page' : undefined} onPointerEnter={(e) => over(id, e.currentTarget)} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) over(id, e.currentTarget); }} onClick={() => to(id)}>{ROOMS[id].name}</button>)}</nav>
      <div className="r">{on && <IconButton icon="camera" label="拍一张" size={18} onClick={() => void takePhoto()} />}<IconButton icon="search" label="找歌" size={18} onClick={() => toFind()} /><IconButton icon="settings" label="设置" size={18} on={view === 'settings'} onClick={() => go('settings')} /></div>
      {peek && <Peek id={peek.id} x={peek.x} />}
    </header>
  );
}
function Peek({ id, x }: { id: SceneId; x: number }) {
  const room = ROOMS[id]; return <figure className="peek" style={{ left: Math.max(12, Math.min(innerWidth - PEEK - 22, x - PEEK / 2 - 5)) }}><Thumb id={id} width={PEEK} /><figcaption className="clip num">{room.now?.() || room.note}</figcaption></figure>;
}
