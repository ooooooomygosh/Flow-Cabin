// The ivory board above the window: the line of the day, how far one has come and what comes next.
// Before leaving, every station on it can be chosen: the timetable is real.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { focus, useReading } from '../../focus/index.tsx';
import { TOP } from '../../scene/area.ts';
import { onMap, mapNow, shown, theStage, type Map2 } from '../../scene/look.ts';
import { hourNow, lightAt, scene } from '../../scene/state.ts';
import { cx } from '../../ui/index.tsx';
import { lookAt, minutesTo, named, passing, whereAt } from './journey.ts';
import { lineOf, lineOn } from './lines.ts';
import { book, cab, depart, journeyNow } from './ride.ts';
import { Car } from './Vignette.tsx';

/** The painted board with its brass rim, in picture pixels. */
const X = 165, Y = 24, W = 1026, H = 66, ART = import.meta.env.BASE_URL === '/' ? '/art' : './art';

/** Its platform is in sight or will be in a moment. Seconds. */
const NEARLY = 20;

export function Board() {
  const box = useRef<HTMLDivElement>(null), way = useRef<HTMLDivElement>(null), [wide, setWide] = useState(560), [hung, setHung] = useState(false), r = useReading().elapsed; book.use((b) => b.ride);
  const f = focus.use((s) => ({ mode: s.mode, startedAt: s.startedAt, paused: s.pausedAt != null, stay: s.stay })), { to, over, fresh } = cab.use((c) => ({ to: c.to, over: c.over, fresh: c.fresh })), light = scene.use((s) => lightAt(hourNow(s.hour))), style = shown.use((s) => s.style);

  // The strip lies over the painting, and a flat window cuts it: first at the foot, as far as the cat's paws, then at the head. Then the board hangs lower,
  // wood and brass and all, instead of losing half its words, and stays there when the strip goes; a narrow one only moves the words together.
  useLayoutEffect(() => {
    const el = box.current!, put = (m: Map2) => { const st = theStage(), r = st?.part(); if (!r) return; const a = st!.art, high = Math.max(r.y, TOP); if (st!.scene === 'train' && a) a.focus = [a.focus[0], lookAt(r, r.y, r.y + r.h, a.size[1], m.k)]; const top = (high - m.oy) / m.k, dy = top <= 26 ? 0 : Math.min(top - Y, (top - 26) * 3); el.style.transform = dy ? `translateY(${dy.toFixed(1)}px)` : ''; setHung(dy > 0); document.documentElement.classList.toggle('tr-hung', dy > 0 && m.oy + (Y + H) * m.k > 10); /* then its wood lies over the drop of glass under the name (app.css) */
      el.style.setProperty('--l', `${Math.max(27, (r.x - m.ox) / m.k + 16 - X).toFixed(0)}px`); el.style.setProperty('--r', `${Math.max(27, X + W - (r.x + r.w - m.ox) / m.k + 16).toFixed(0)}px`); };
    put(mapNow()); const off = onMap(put); return () => { off(); document.documentElement.classList.remove('tr-hung'); };
  }, []);
  useEffect(() => { const el = way.current!, see = () => setWide(el.offsetWidth); const o = new ResizeObserver(see); o.observe(el); see(); return () => o.disconnect(); }, []);

  const j = journeyNow(), running = f.mode === 'focus' && j, w = running ? whereAt(j, r, f.stay) : null, back = !running && fresh ? fresh : null;
  const line = running ? j.line : back ? lineOf(back.line) : lineOn(), last = line.stops.length - 1, end = back ? Math.max(1, line.stops.indexOf(back.to)) : w && j!.to && w.n <= j!.to && !(w.n === j!.to && !w.there) ? j!.to : last;
  const pick = !running && !back, aim = pick ? over ?? to : back ? end : w!.next.i, car = back ? end : w ? w.from.i + (w.next.i - w.from.i) * w.k : 0, gone = pick ? aim : car, gap = wide / end;
  const label = named(end + 1, gap, aim, (i) => [...line.stops[i]].length * 18), through = w && passing(w, r), stops = line.stops.slice(0, end + 1), stands = pick ? 0 : back ? end : w!.there ? w!.from.i : -1;
  const key = (e: KeyboardEvent) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); const n = Math.max(1, Math.min(last, to + d)); cab.set({ to: n }); (way.current!.querySelector(`[data-i='${n}']`) as HTMLElement | null)?.focus(); };
  const plate = `url(${ART}/${style}/train/room-${light}.webp)`;
  return (<>
    {hung && Array.from({ length: 21 }, (_, i) => <i key={i} className="pin bare" aria-hidden="true" style={{ left: X + W + 5 - 49 * (i + 1), top: Y - 2, transform: i % 2 ? 'none' : undefined, backgroundImage: plate, backgroundPosition: `${-(X + W + 5)}px ${2 - Y}px` }} />)}
    <div className={cx('pin tr-board', hung && 'hung')} ref={box} style={{ left: X, top: Y, width: W, height: H }}>
      <div className="wood" aria-hidden="true" style={{ backgroundImage: plate, backgroundPosition: `${-X}px ${-Y}px` }} />
      <div className="board-in on-paper">
        <b className="line">{line.name}</b>
        <div className="way" ref={way} role={pick ? 'radiogroup' : undefined} aria-label={pick ? '去哪一站' : undefined} onKeyDown={pick ? key : undefined} onPointerLeave={() => cab.set({ over: null })}>
          <i className="rail" /><i className="gone" style={{ transform: `scaleX(${gone / end})` }} />
          {stops.map((name, i) => { const c = cx('stop', i <= gone && 'been', i === aim && 'aim', (pick ? i === to : i === end) && 'to', i === stands && 'here'), at = { left: `${i / end * 100}%` }, inner = <><i />{label[i] && <span>{name}</span>}</>;
            return pick && i ? <button key={name} type="button" data-i={i} role="radio" aria-checked={i === to} aria-label={`${name}，${line.at[i]} 分钟`} tabIndex={i === to ? 0 : -1} className={c} style={{ ...at, width: gap }} onPointerEnter={() => cab.set({ over: i })} onFocus={() => cab.set({ over: null })} onClick={() => cab.set({ to: i })} onDoubleClick={depart}>{inner}</button> : <div key={name} className={c} style={{ ...at, width: gap }}>{inner}</div>; })}
          <div className={cx('at', w && w.next.i < w.from.i && 'home')} style={{ left: `${car / end * 100}%` }}><Car /></div>
        </div>
        <p className="next">{pick ? <><small>去</small><b>{line.stops[aim]}</b><small className="num">{line.at[aim]} 分钟</small></> : back || w!.there ? <><b>{back ? back.to : w!.from.name}</b><small>到了</small></> : through ? <><small>经过</small><b>{through}</b></> : !f.paused && w!.left < NEARLY ? <><small>快到</small><b>{w!.next.name}</b></> : <><small>{f.paused ? '停着，前面是' : '下一站'}</small><b>{w!.next.name}</b>{!f.paused && <small className="num">{minutesTo(w!)} 分钟</small>}</>}</p>
      </div>
    </div>
  </>);
}
