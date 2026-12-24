// The sky over the roof. While somebody works one star after another comes out. A stretch that was finished stays there as a star of its own for five weeks, and says under the pointer what it was.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { addDays, dayOf } from '../../days/model.ts';
import { dayAt, useRev } from '../../days/state.ts';
import { focus, useReading } from '../../focus/index.tsx';
import { slipWords } from '../../focus/machine.ts';
import { nav } from '../../app/nav.ts';
import { Card } from '../../scene/pin.tsx';
import { onSnap, shown, theStage } from '../../scene/look.ts';
import { every } from '../../scene/beat.ts';
import { darkAt, hourNow, scene } from '../../scene/state.ts';
import { on } from '../../lib/bus.ts';
import { createPainter, type Dot, type Painter } from './draw.ts';
import { AREA, DAYS, comes, fieldOf, floorAt, placeOf, radius, seen, starsOf, toSky, tonight, type Field, type P } from './sky.ts';
import './roof.css';

/** The free sky in this window. */
function useField(): Field { const panel = nav.use((s) => s.panel != null), [w, set] = useState(() => [innerWidth, innerHeight]); useEffect(() => { const f = () => set([innerWidth, innerHeight]); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []); return useMemo(() => fieldOf(w[0], w[1], panel), [w, panel]); }
/** Ivory, warm and pale rose, one for every star. */
const PAINT = ['#fdf6e8', '#f6e3b8', '#f7dccb'], LONG = 1500;
const dayWords = (key: string, today: string): string => { if (key === today) return '今天'; if (key === addDays(today, -1)) return '昨天'; const [, m, d] = key.split('-').map(Number); return `${m} 月 ${d} 日`; };

export function Sky() {
  const [now, tick] = useState(() => Date.now()), rev = useRev(), f = useField(), today = dayOf(now); useEffect(() => every(20_000, () => tick(Date.now())), []);
  const { hour, lamp, rain, snow, cloud } = scene.use((s) => ({ hour: s.hour, lamp: s.lamp, rain: Math.round(s.rain * 10) / 10, snow: Math.round(s.snow * 10) / 10, cloud: Math.round(Math.max(s.cloud, s.fog) * 10) / 10 })), dark = darkAt(hourNow(hour));
  const { mode, length, start } = focus.use((s) => ({ mode: s.mode, length: s.length, start: s.startedAt })), r = useReading(), k = mode !== 'focus' ? 0 : length == null ? Math.min(1, r.elapsed / LONG) : r.progress;
  const kept = useMemo(() => starsOf(Array.from({ length: DAYS }, (_, i) => dayAt(addDays(today, i + 1 - DAYS))), now).map((s) => ({ s, at: toSky(f, placeOf(s.n)) })), [today, rev, f]); // eslint-disable-line
  const small = useMemo(() => tonight(f, kept.map((q) => q.at)), [f, kept.length]); // eslint-disable-line
  const stars = useMemo((): Dot[] => [...kept.map(({ s, at }): Dot => ({ key: s.key, x: at[0], y: at[1], r: radius(s.sec), hex: PAINT[s.n % 3], a: seen(.4 + radius(s.sec) / 8, dark), rays: true })),
    ...(mode === 'focus' ? small.map((p, i): Dot => ({ key: `t${start}-${i}`, x: p[0], y: p[1], r: 2 + (i * 7 % 5) * .24, hex: PAINT[i % 3], a: comes(i, k) * (dark > 0 ? 1 : .85), rays: i % 4 === 1 })) : [])], [kept, small, mode, start, dark, Math.floor(k * 480)]); // eslint-disable-line
  const art = shown.use((s) => s.art), style = shown.use((s) => s.style), canvas = useRef<HTMLCanvasElement>(null), hand = useRef<Painter | null>(null);

  useLayoutEffect(() => { const p = (hand.current = createPainter(canvas.current!)); if (import.meta.env.DEV) Object.assign(window, { sky: p }); return () => { p.stop(); hand.current = null; const s = theStage(); if (s) Object.assign(s.wish, { near: false, free: null }); }; }, []);
  useEffect(() => { if (art) void hand.current?.mask(style, art); }, [art, style]);
  useLayoutEffect(() => { const clear = Math.max(.14, 1 - .5 * rain - .4 * Math.max(0, snow - .4) - .3 * cloud - .6 * Math.max(0, cloud - .5) / .5); /* a closed sky leaves only a glimpse of them */ hand.current?.light(.12 + .88 * clear, (dark >= 1 ? (lamp ? .8 : 1) : dark > .5 ? .22 * dark : 0) * clear); }, [dark, lamp, rain, snow, cloud]);
  useLayoutEffect(() => hand.current?.set(stars), [stars]);
  useEffect(() => onSnap((g) => hand.current?.photo(g)), []);
  useEffect(() => { // one falls when a stretch has been finished, and now and then for nobody
    if (dark < .6) return; const go = () => { const [a, b] = flight(f); hand.current?.fall(a, b); }, off = on('focus:end', (e) => { if (e.finished) setTimeout(go, 900); }), end = every(1000, () => { if (Math.random() < 1 / 420) go(); }); return () => { off(); end(); };
  }, [dark < .6, f]); // eslint-disable-line

  const [over, setOver] = useState<string | null>(null), told = dark > .5 ? kept.find((q) => q.s.key === over) : undefined; useEffect(() => hand.current?.point(told ? over : null), [told, over]);
  return (
    <>
      <canvas ref={canvas} className="rf-sky" style={{ width: AREA[0], height: AREA[1] }} aria-hidden="true" />
      {dark > .5 && <div role="group" aria-label={`做完的 ${kept.length} 段，每段一颗星`}>{kept.map(({ s, at }) => <i key={s.key} className="rf-star" style={{ transform: `translate(${at[0]}px, ${at[1]}px)` }} onPointerEnter={() => setOver(s.key)} onPointerLeave={() => setOver(null)} />)}</div>}
      {told && <Card at={told.at} side={told.at[1] < 190 ? 'below' : 'above'} gap={16} className="rf-says"><span>{dayWords(told.s.day, today)}</span>{slipWords(told.s.note, told.s.sec)}</Card>}
    </>
  );
}
/** Always from the right to the left, the way she is looking. */
function flight(f: Field): [P, P] { const w = f.r - f.l, x = f.r - w * (.04 + .22 * Math.random()), y = f.t + 8 + 50 * Math.random(), len = Math.min(470, w * .5), a = (155 + 9 * Math.random()) * Math.PI / 180, to: P = [x + Math.cos(a) * len, y + Math.sin(a) * len]; to[1] = Math.min(to[1], floorAt(to[0]) + 30); return [[x, y], to]; }
