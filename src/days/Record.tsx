// The big record. It turns slowly under a light that stays where it is, and it can be read by pointing at it.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../ui/index.tsx';
import { bridge } from '../bridge/index.ts';
import { minutes, names } from '../lib/format.ts';
import { arcs, hit, place, type Arc, type Day } from './model.ts';
import { drawDay, drawLight, geometry, stage } from './paint.ts';

const TURN = 220_000; // ms for one turn
/** Thirty steps a second: the rim moves a third of a pixel from one to the next, and a fast display is not kept busy. */
const STEPS = `steps(${(TURN / 1000) * 30})`;
export const clock = (t: number) => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
/** The part of a square from the top clockwise, as a clip path. */
const pie = (f: number) => `polygon(50% 50%, ${Array.from({ length: 33 }, (_, i) => { const a = i / 32 * f * Math.PI * 2; return `${50 + 75 * Math.sin(a)}% ${50 - 75 * Math.cos(a)}%`; }).join(', ')})`;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function BigRecord({ day, size, now, label, lit, from, onPlay, onPoint }: { day: Day; label: string; size: number; now: number | null; lit: string | null; /** Where the small record lay that was picked. */ from: DOMRect | null; onPlay: (i: number) => void; onPoint: (albumId: string | null) => void }) {
  const box = useRef<HTMLDivElement>(null), disc = useRef<HTMLCanvasElement>(null), shine = useRef<HTMLCanvasElement>(null), wedge = useRef<HTMLDivElement>(null), lines = useRef<HTMLCanvasElement>(null), turn = useRef<Animation[]>([]), held = useRef(false), away = useRef(false);
  const list = useMemo(() => arcs(day), [day]), geo = geometry(size), [at, setAt] = useState<{ arc: Arc; x: number; y: number } | null>(null);
  useLayoutEffect(() => { const g = disc.current && stage(disc.current, size); if (g) drawDay(g, day, size / 2 - .5, { now, still: true, lit: at ? (a) => a.kind === at.arc.kind && a.i === at.arc.i : lit ? (a) => a.kind === 'play' && (day.plays[a.i].track.albumId ?? day.plays[a.i].track.id) === lit : null }); }, [day, size, now, lit, at?.arc.kind, at?.arc.i]); // eslint-disable-line
  // Today is only engraved up to now, and smooth lacquer has no lines to catch the light. So the lines of light lie in a
  // wedge that turns with the disc, while inside it they turn back and seem to stand still.
  const today = now != null, cut = today ? Math.max(0, Math.min(1, place(day.key, now))) : 1;
  useLayoutEffect(() => {
    const g = shine.current && stage(shine.current, size), l = lines.current && stage(lines.current, size); if (g) drawLight(g, size / 2 - .5, geo.songs[0], .985, 1, today ? 0 : 1); if (l) drawLight(l, size / 2 - .5, geo.songs[0], .985, 1, 1, true);
  }, [size, today]); // eslint-disable-line
  useEffect(() => {
    if (calm()) return; const o = { duration: TURN, iterations: Infinity, delay: 900, easing: STEPS }, on = [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], back = [{ transform: 'rotate(0deg)' }, { transform: 'rotate(-360deg)' }];
    const all = [disc.current!.animate(on, o), ...(wedge.current && lines.current ? [wedge.current.animate(on, o), lines.current.animate(back, o)] : [])]; turn.current = all; if (held.current || away.current) for (const a of all) a.pause(); return () => { for (const a of all) a.cancel(); turn.current = []; };
  }, [today]);
  // The small record grows into this one.
  useLayoutEffect(() => {
    const el = box.current; if (!el || !from || calm()) return; const to = el.getBoundingClientRect(); if (!to.width) return;
    el.animate([{ transform: `translate(${from.left + from.width / 2 - to.left - to.width / 2}px, ${from.top + from.height / 2 - to.top - to.height / 2}px) scale(${from.width / to.width})` }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.22,.8,.24,1)' });
  }, []); // eslint-disable-line

  const turned = () => { const t = Number(turn.current[0]?.currentTime ?? 0) - 900; return t > 0 ? (t % TURN) / TURN * Math.PI * 2 : 0; };
  // It rests under a pointer and while the window is out of sight. All three are set to one moment, so the wedge never drifts from the disc.
  const rest = (why: typeof held, v: boolean) => { if (why.current === v) return; why.current = v; const t = turn.current[0]?.currentTime ?? null; for (const a of turn.current) { if (held.current || away.current) a.pause(); else a.play(); a.currentTime = t; } };
  useEffect(() => bridge.window.onVisible((v) => rest(away, !v)), []); // eslint-disable-line
  const point = (e: PointerEvent) => {
    const b = box.current!.getBoundingClientRect(), R = b.width / 2, x = (e.clientX - b.left - R) / R, y = (e.clientY - b.top - R) / R, inside = Math.hypot(x, y) <= 1;
    rest(held, inside);
    const arc = inside ? hit(list, x, y, turned(), geo) : null; setAt(arc && { arc, x: e.clientX, y: e.clientY }); onPoint(arc?.kind === 'play' ? day.plays[arc.i].track.albumId ?? null : null);
  };
  const leave = () => { rest(held, false); setAt(null); onPoint(null); };
  return (
    <div ref={box} className={cx('dy-big', at?.arc.kind === 'play' && 'can')} style={{ width: size, height: size }} onPointerMove={point} onPointerLeave={leave} onClick={() => { if (at?.arc.kind === 'play') onPlay(at.arc.i); }} role="img" aria-label={label}>
      <canvas ref={disc} />{today && <div ref={wedge} className="dy-wedge" style={{ clipPath: pie(cut) }}><canvas ref={lines} /></div>}<canvas ref={shine} />
      {at && <Reading day={day} arc={at.arc} x={at.x} y={at.y} />}
    </div>
  );
}

function Reading({ day, arc, x, y }: { day: Day; arc: Arc; x: number; y: number }) {
  const ref = useRef<HTMLDivElement>(null), play = arc.kind === 'play' ? day.plays[arc.i] : null, span = arc.kind === 'focus' ? day.focus[arc.i] : null;
  useLayoutEffect(() => { const el = ref.current; if (!el) return; /* what was pointed at is gone: a stretch that was too short to be kept */ const r = el.getBoundingClientRect(), left = x + 18 + r.width > innerWidth - 10 ? x - r.width - 14 : x + 18; el.style.transform = `translate(${Math.round(left)}px, ${Math.round(Math.max(10, Math.min(innerHeight - r.height - 10, y - r.height / 2)))}px)`; });
  if (!play && !span) return null;
  const end = span ? (span.parts?.at(-1) ?? [span.at, span.sec]) : null;
  return createPortal(
    <div ref={ref} className="dy-read">{play ? <><span className="dy-thumb" style={{ background: play.tint }}>{play.track.cover && <img src={play.track.cover} alt="" />}</span><p><b className="clip">{play.track.title}</b><span className="clip num">{clock(play.at)}　{names(play.track.artists)}</span></p></>
      : <p><b className="clip gold">{span!.note || '专注'}</b><span className="num">{span!.sec < 60 ? `${clock(span!.at)} 开始` : `${clock(span!.at)} 到 ${clock(end![0] + end![1] * 1000)}　${minutes(span!.sec / 60)}`}</span></p>}</div>, document.body);
}
