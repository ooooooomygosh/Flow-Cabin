// The ivory board above the window: the line of the day, how far one has come and what comes next. It is there to be read, there is nothing to press on it.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { focus, useReading } from '../../focus/index.tsx';
import { sideNow } from '../../app/nav.ts';
import { UNDER, area } from '../../scene/area.ts';
import { onMap, mapNow, shown, theStage, type Map2 } from '../../scene/look.ts';
import { hourNow, lightAt, scene } from '../../scene/state.ts';
import { cx } from '../../ui/index.tsx';
import { lookAt, minutesTo, named, passing, whereAt } from './journey.ts';
import { journeyNow, standing } from './ride.ts';

/** The painted board with its brass rim, in picture pixels. */
const X = 165, Y = 24, W = 1026, H = 66, ART = import.meta.env.BASE_URL === '/' ? '/art' : './art';

/** Its platform is in sight or will be in a moment. Seconds. */
const NEARLY = 20;

export function Board() {
  const box = useRef<HTMLDivElement>(null), way = useRef<HTMLDivElement>(null), [wide, setWide] = useState(560), [hung, setHung] = useState(false), r = useReading().elapsed;
  const f = focus.use((s) => ({ mode: s.mode, startedAt: s.startedAt, paused: s.pausedAt != null, stay: s.stay })), light = scene.use((s) => lightAt(hourNow(s.hour))), style = shown.use((s) => s.style);

  // The strip lies over the painting, and a flat window cuts it: first at the foot, as far as the cat's paws, then at the head. Then the board hangs lower,
  // wood and brass and all, instead of losing half its words, and stays there when the strip goes; a narrow one only moves the words together.
  useLayoutEffect(() => {
    const el = box.current!, put = (m: Map2) => { const st = theStage(), r = st?.part() ?? area(innerWidth, innerHeight, sideNow()), a = st?.art, high = Math.max(r.y, UNDER); if (st?.scene === 'train' && a) a.focus = [a.focus[0], lookAt(r, r.y, r.y + r.h, a.size[1], m.k)]; const top = (high - m.oy) / m.k, dy = top <= 26 ? 0 : Math.min(top - Y, (top - 26) * 3); el.style.transform = dy ? `translateY(${dy.toFixed(1)}px)` : ''; setHung(dy > 0); document.documentElement.classList.toggle('tr-hung', dy > 0 && m.oy + (Y + H) * m.k > 10); /* then its wood lies over the drop of glass under the name (app.css) */
      el.style.setProperty('--l', `${Math.max(27, (r.x - m.ox) / m.k + 16 - X).toFixed(0)}px`); el.style.setProperty('--r', `${Math.max(27, X + W - (r.x + r.w - m.ox) / m.k + 16).toFixed(0)}px`); };
    put(mapNow()); const off = onMap(put); return () => { off(); document.documentElement.classList.remove('tr-hung'); };
  }, []);
  useEffect(() => { const el = way.current!, see = () => setWide(el.offsetWidth); const o = new ResizeObserver(see); o.observe(el); see(); return () => o.disconnect(); }, []);

  // On the way as far as the station one gets off at; standing, the whole line of the day.
  const j = journeyNow(), w = j && whereAt(j, r, f.stay), here = standing(), line = j ? j.line : here.line, last = line.stops.length - 1, end = w && j!.to && w.n <= j!.to && !(w.n === j!.to && !w.there) ? j!.to : last;
  const car = w ? w.from.i + (w.next.i - w.from.i) * w.k : here.i, aim = w ? w.next.i : here.i, gap = wide / end, label = named(end + 1, gap, aim, (i) => [...line.stops[i]].length * 18 + 14), through = w && passing(w, r), stops = line.stops.slice(0, end + 1), stands = w ? (w.there ? w.from.i : -1) : here.i;
  const plate = `url(${ART}/${style}/train/room-${light}.webp)`;
  return (<>
    {hung && <i className="pin bare" aria-hidden="true" style={{ left: X - 5, top: Y - 14, width: W + 10, backgroundImage: plate, backgroundPosition: `${5 - X}px -8px` }} />}
    <div className={cx('pin tr-board', hung && 'hung')} ref={box} style={{ left: X, top: Y, width: W, height: H }}>
      <div className="wood" aria-hidden="true" style={{ backgroundImage: plate, backgroundPosition: `${-X}px ${-Y}px` }} />
      <div className="board-in on-paper">
        <b className="line">{line.name}</b>
        <div className="way" ref={way}>
          <i className="rail" /><i className="gone" style={{ transform: `scaleX(${car / end})` }} />
          {stops.map((name, i) => <div key={name} className={cx('stop', i <= car && 'been', i === aim && 'aim', j && i === end && 'to', i === stands && 'here')} style={{ left: `${i / end * 100}%`, width: gap }}><i />{label[i] && <span>{name}</span>}</div>)}
          <div className={cx('at', w && w.next.i < w.from.i && 'home')} style={{ left: `${car / end * 100}%` }}><Car /></div>
        </div>
        <p className="next">{!w ? <><small>停在</small><b>{line.stops[here.i]}</b></> : w.there ? <><b>{w.from.name}</b><small>到了</small></> : through ? <><small>经过</small><b>{through}</b></> : !f.paused && w.left < NEARLY ? <><small>快到</small><b>{w.next.name}</b></> : <><small>{f.paused ? '停着，前面是' : '下一站'}</small><b>{w.next.name}</b>{!f.paused && <small className="num">{minutesTo(w)} 分钟</small>}</>}</p>
      </div>
    </div>
  </>);
}
/** The little train. Its wheels stand on the line below it. */
const Car = () => <svg className="car" viewBox="0 0 34 15" aria-hidden="true"><path d="M3.500 1h22.300c3.600 0 6 3.900 7 8.200.3 1.500-.5 2.800-2 2.800H3.500A2.500 2.500 0 0 1 1 9.500v-6A2.500 2.500 0 0 1 3.500 1z" fill="var(--mark)" /><path d="M5 4h4v3.800H5zM11 4h4v3.800h-4zM17 4h4v3.800h-4zM23 4h2.800c1.700 0 2.900 1.700 3.500 3.800H23z" fill="var(--glass)" /><circle cx="8" cy="12.600" r="1.900" fill="var(--pen)" /><circle cx="25" cy="12.600" r="1.900" fill="var(--pen)" /></svg>;
