// The strip at the top: four words for the four things one can do here, and under the one that is on the rooms where one does it. Weather, the desktop, search and settings on the right.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { IconButton, cx, menuUnder } from '../ui/index.tsx';
import { bridge } from '../bridge/index.ts';
import { ROOMS } from '../rooms/index.ts';
import { scene } from '../scene/state.ts';
import { pane, theStage } from '../scene/look.ts';
import type { SceneId } from '../stage/types.ts';
import { back, go, isPlace, isScene, nav, roomOf, seen, sideNow, word } from './nav.ts';
import { NAMES, WORDS } from './places.ts';
import { openFind } from '../find/open.ts';
import { focus } from '../focus/clock.ts';
import { Sign } from '../outside/index.tsx';
import { out, toggleFloat } from '../float/state.ts';
import { NAME, outside, pets } from '../mini/pets.ts';
import { Thumb } from './Thumb.tsx';
import { dock, hold } from './dock/body.ts';

const PEEK = 208, names = hold('names');
export function Strip() {
  const view = nav.use((s) => s.view), on = isScene(view), room = seen(view), beside = nav.use(sideNow), drawn = pane.use((p) => p.drawn), stands = roomOf(view);
  const at = room ? WORDS.findIndex((w) => w.rooms.includes(stands)) : 1; // the records belong to the shelf, a day to the room it lies in
  // The drop of glass lies under the word one is at and goes ahead to the one that is pointed at.
  const row = useRef<HTMLElement>(null), middle = () => row.current!.parentElement!.offsetLeft, lie = (i: number) => { const el = row.current?.children[i] as HTMLElement | undefined; if (!el) { dock.tab(null); return; } const w = el.offsetWidth / 2; dock.tab({ x: middle() + el.offsetLeft + w, w: w + 11 }); };
  useLayoutEffect(() => { const put = () => lie(at); put(); void document.fonts.ready.then(put); addEventListener('resize', put); return () => removeEventListener('resize', put); }, [at, beside]); // eslint-disable-line
  // The words stand over the middle of what a panel leaves of the picture, and go there with it.
  const stood = useRef<number>(undefined); useLayoutEffect(() => { const el = row.current!, x = middle(), from = stood.current; stood.current = x; if (from != null && from !== x && !matchMedia('(prefers-reduced-motion: reduce)').matches) el.parentElement!.animate([{ transform: `translateX(${from - x}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.22, .8, .24, 1)' }); }, [beside]);
  useEffect(() => { const see = () => { stood.current = middle(); }; addEventListener('resize', see); return () => removeEventListener('resize', see); }, []);
  return (
    <header className={cx('strip', room && 'over', drawn && 'drawn')} ref={names} onDoubleClick={(e) => { if (e.target === e.currentTarget) bridge.window.maximize(); }}>
      <div className="l">{!room && <IconButton icon="back" label="返回" size={18} onClick={back} />}</div>
      <i className="dk-tab" ref={hold('tab')} />
      <div className="m"><nav aria-label="做什么" ref={row} onPointerLeave={() => lie(at)} onBlur={() => lie(at)} onKeyDown={along}>{WORDS.map((w, i) => <button key={w.name} type="button" tabIndex={i === Math.max(0, at) ? 0 : -1} className={cx(at === i && 'on')} aria-current={at === i ? 'page' : undefined} onPointerEnter={() => lie(i)} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) lie(i); }} onClick={() => word(i)}>{w.name}</button>)}</nav>
        {on && at >= 0 && WORDS[at].rooms.length > 1 && <Rooms key={at} at={view} rooms={WORDS[at].rooms} word={at} />}</div>
      <div className="r"><Hour /><Sign /><Desktop /><IconButton icon="search" label="搜索" size={18} onClick={() => openFind()} /><IconButton icon="settings" label="设置" size={18} on={view === 'settings'} onClick={() => go('settings')} /></div>
    </header>
  );
}
/** What can lie on the desktop while one works in other windows: the player, the words of the song, the animals. */
function Desktop() {
  const { player, words } = out.use(), animals = outside.use((o) => o.on);
  return <IconButton icon="mini" label="放到桌面上" size={18} on={player || words || animals} onClick={(e) => menuUnder(e, [{ label: '播放器', checked: player, run: () => toggleFloat('player') }, { label: '歌词', checked: words, run: () => toggleFloat('words') }, { label: NAME[pets.get().who], checked: animals, run: () => bridge.window.mini(!animals) }])} />;
}
/** How late it is, while the clock on the desk counts something else. */
function Hour() {
  const counts = focus.use((f) => f.mode !== 'idle'), [, tick] = useState(0); useEffect(() => { if (!counts) return; const t = setInterval(() => tick((n) => n + 1), 5000); return () => clearInterval(t); }, [counts]);
  if (!counts) return null; const d = new Date(), at = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; return <time className="hour num" aria-label={`现在 ${at}`}>{at}</time>;
}
/** Left and right along a row of words. */
const along = (e: KeyboardEvent<HTMLElement>) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d || e.metaKey || e.ctrlKey) return; e.preventDefault(); const all = [...e.currentTarget.querySelectorAll('button')]; all[(all.indexOf(e.target as HTMLButtonElement) + d + all.length) % all.length]?.focus(); };
/** Its middle stands under the word it belongs to. A place shows itself before one goes there, with a word on how it tells the time. */
function Rooms({ at, rooms, word }: { at: SceneId; rooms: SceneId[]; word: number }) {
  const ref = useRef<HTMLDivElement>(null), wait = useRef<ReturnType<typeof setTimeout>>(undefined), [peek, setPeek] = useState<{ id: SceneId; x: number } | null>(null); useEffect(() => () => clearTimeout(wait.current), []);
  useLayoutEffect(() => { let on = true; const put = () => { const el = ref.current; if (!on || !el) return; /* the fonts may be ready only when one has gone on to a word without rooms */ const w = el.previousElementSibling!.children[word] as HTMLElement; el.style.left = `${w.offsetLeft + w.offsetWidth / 2}px`; }; put(); void document.fonts.ready.then(put); addEventListener('resize', put); return () => { on = false; removeEventListener('resize', put); }; }, [word]);
  const over = (id: SceneId, el: HTMLElement) => { clearTimeout(wait.current); void theStage()?.warm(id, scene.get().style); if (id === at || !isPlace(id)) { setPeek(null); return; } const x = el.offsetLeft + el.offsetWidth / 2; wait.current = setTimeout(() => setPeek({ id, x }), peek ? 0 : 260); };
  const leave = () => { clearTimeout(wait.current); wait.current = setTimeout(() => setPeek(null), 80); };
  return (
    <div className="rooms" role="group" aria-label="在哪儿" ref={ref} onPointerLeave={leave} onBlur={leave} onKeyDown={along}>
      {rooms.map((id) => <button key={id} type="button" tabIndex={id === at ? 0 : -1} className={cx(id === at && 'on')} aria-current={id === at ? 'true' : undefined} onPointerEnter={(e) => over(id, e.currentTarget)} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) over(id, e.currentTarget); }} onClick={() => { clearTimeout(wait.current); setPeek(null); go(id); }}>{NAMES[id]}</button>)}
      {peek && <figure className="peek" style={{ left: peek.x - PEEK / 2 - 5 }}><Thumb id={peek.id} width={PEEK} /><figcaption>{ROOMS[peek.id].note}</figcaption></figure>}
    </div>
  );
}
