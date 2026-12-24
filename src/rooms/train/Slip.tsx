// Under the little table: a blank ticket before the journey, a few words on the way, the punched one at the end.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { effect } from '../../ambience/index.ts';
import { NoteField, focus, pauseFocus, resumeFocus, startBreak, stayFocus, stopFocus, useReading } from '../../focus/index.tsx';
import { breakLength } from '../../focus/machine.ts';
import { go } from '../../app/nav.ts';
import { cx } from '../../ui/index.tsx';
import { mapNow } from '../../scene/look.ts';
import { Card } from '../../scene/pin.tsx';
import { keepsFor, stopAt, whereAt } from './journey.ts';
import { TRIPS, lineOn } from './lines.ts';
import { book, cab, depart, journeyNow } from './ride.ts';
import { nextNo, type Ticket } from './tickets.ts';
import { TicketPaper } from './Ticket.tsx';

/** Left edge on the picture; the foot of the visible part is found by the card itself. */
const FOOT: [number, number] = [150, 941];
/** A ticket that has been lying here since long ago is in the trunk already. */
const STALE = 3 * 3600_000;
/** The lamp outside has blinked and burns. */
const LAMP = 900;

export function Slip() {
  const f = focus.use((s) => ({ mode: s.mode, startedAt: s.startedAt, rangAt: s.rangAt, stay: s.stay, note: s.note, held: s.held })), fresh = cab.use((c) => c.fresh), r = useReading(), j = journeyNow(), there = f.mode === 'focus' && !!j && whereAt(j, r.elapsed, f.stay).there, [laid, lay] = useState(there);
  // first the lamp on the platform, then the ticket
  useEffect(() => { if (!there) { lay(false); return; } const id = setTimeout(() => lay(true), LAMP); return () => clearTimeout(id); }, [there]);
  if (f.mode === 'focus' && j) {
    const w = whereAt(j, r.elapsed, f.stay); if (!w.there) return <Card key="on" at={FOOT} side="right" gap={0} quiet className="slip on-way"><OnWay keeps={keepsFor(w, r.elapsed)} /></Card>;
    if (!laid) return null;
    return <Arrived key={f.startedAt} waiting t={{ no: nextNo(book.get().tickets), from: f.startedAt, till: Math.min(f.rangAt ?? Date.now(), f.startedAt + f.held + j.length! * 1000), line: j.line.id, to: stopAt(j, j.to).name, min: Math.round(j.length! / 60), note: f.note, early: false }} />;
  }
  if (fresh && Date.now() - fresh.till < STALE) return <Arrived key={fresh.from} t={fresh} />;
  return <Card key="buy" at={FOOT} side="right" gap={0} quiet className="buy-card"><Buy /></Card>;
}

function Buy() {
  const to = cab.use((c) => c.to), line = lineOn(), own = TRIPS.map(([, i]) => i), all = own.includes(to) ? own : [...own, to].sort((a, b) => a - b), [off, setOff] = useState(false);
  const leave = () => { if (off) return; effect('page', .7); setOff(true); setTimeout(depart, 420); }; // the stub is torn off first
  const key = (e: KeyboardEvent) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); const n = all[(all.indexOf(to) + d + all.length) % all.length]; cab.set({ to: n }); (e.currentTarget.querySelector(`[data-to='${n}']`) as HTMLElement | null)?.focus(); };
  return (
    <div className={cx('buy', off && 'off')}>
      <div className="buy-main on-paper">
        <Note onEnter={leave} />
        <div className="trips" role="radiogroup" aria-label="坐到哪儿" onKeyDown={key}>{all.map((i) => <button key={i} type="button" data-to={i} role="radio" aria-checked={i === to} aria-label={`${line.stops[i]}，${line.at[i]} 分钟`} tabIndex={i === to ? 0 : -1} onClick={() => cab.set({ to: i })} onPointerEnter={() => cab.set({ over: i })} onPointerLeave={() => cab.set({ over: null })}><b>{line.stops[i]}</b><span className="num">{line.at[i]} 分钟</span></button>)}</div>
      </div>
      <button type="button" className="buy-stub" onClick={leave}><b>出发</b></button>
    </div>
  );
}

function OnWay({ keeps }: { keeps: { to: string; min: number } | null }) {
  const paused = focus.use((f) => f.pausedAt != null);
  return <><Note />{paused ? <button type="button" className="do" onClick={resumeFocus}>接着开</button> : <button type="button" className="say" onClick={pauseFocus}>停一会儿</button>}<Off keeps={keeps} /></>;
}
/** Getting off here and now. What stays in the hand is said before one does it. */
function Off({ keeps }: { keeps: { to: string; min: number } | null }) {
  const [at, setAt] = useState<DOMRect | null>(null), wait = useRef<ReturnType<typeof setTimeout>>(undefined), hide = () => { clearTimeout(wait.current); setAt(null); }, words = keeps ? `票留到 ${keeps.to}，记 ${keeps.min} 分钟` : '还没到第一站，不留票';
  useEffect(() => () => clearTimeout(wait.current), []);
  const show = (el: HTMLElement, ms: number) => { clearTimeout(wait.current); const r = el.getBoundingClientRect(); wait.current = setTimeout(() => setAt(r), ms); };
  return <><button type="button" className="say" aria-description={words} onClick={() => { hide(); stopFocus(); }} onPointerEnter={(e) => show(e.currentTarget, 320)} onPointerLeave={hide} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) show(e.currentTarget, 0); }} onBlur={hide}>就到这儿下车</button>
    {at && createPortal(<div className="tip" style={{ left: at.left + at.width / 2, top: at.top - 34, translate: '-50% 0' }}>{words}</div>, document.body)}</>;
}

function Arrived({ t, waiting }: { t: Ticket; waiting?: boolean }) {
  const paper = useRef<HTMLDivElement>(null), [punched, punch] = useState(false), [away, setAway] = useState(false), b = focus.use((f) => ({ resting: f.mode === 'break', round: f.round, every: f.every, breakMin: f.breakMin, longMin: f.longMin, autoBreak: f.autoBreak }));
  useEffect(() => { const id = setTimeout(() => { punch(true); effect('switch', .8); }, 780); return () => clearTimeout(id); }, []);
  const rest = () => { startBreak(); go('brew'); };
  /** Up to the trunk on the rack with it. */
  const store = () => {
    const el = paper.current; if (!el || away) return; setAway(true); effect('page', .6); const r = el.getBoundingClientRect(), m = mapNow(), x = m.ox + 1500 * m.k - r.left - r.width / 2, y = m.oy + 96 * m.k - r.top - r.height / 2, done = () => cab.set({ fresh: null });
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { done(); return; }
    el.animate([{ transform: 'rotate(-2deg)', opacity: 1 }, { transform: `translate(${x * .55}px, ${y * .72}px) rotate(5deg) scale(.7)`, opacity: 1, offset: .55 }, { transform: `translate(${x}px, ${y}px) rotate(12deg) scale(.2)`, opacity: 0 }], { duration: 720, easing: 'cubic-bezier(.45, .05, .3, 1)', fill: 'forwards' }).finished.then(done, done);
  };
  return (
    <Card at={FOOT} side="right" gap={0} quiet={!waiting} className={cx('arrived', away && 'away')}>
      <TicketPaper ref={paper} t={t} punched={punched} />
      <div className="slip here">
        <h2>{t.early ? `在 ${t.to} 下车了` : `到 ${t.to} 了`}</h2>
        {waiting ? <><button type="button" className="do" onClick={rest}>去厨房歇 {breakLength(b.round + 1, b).minutes} 分钟</button><button type="button" className="say" onClick={stayFocus}>再坐几站</button></> : <><button type="button" className="do" onClick={store}>收好车票</button>{b.resting && <button type="button" className="say" onClick={() => go('brew')}>去厨房坐坐</button>}</>}
      </div>
    </Card>
  );
}

let pen: HTMLInputElement | null = null;
/** The notebook on the table. */
export const canWrite = () => !!pen; export const write = () => { pen?.focus(); pen?.select(); };
/** What the journey is for: the same line as at the desk. It can still be written on the way. */
function Note({ onEnter }: { onEnter?: () => void }) {
  const box = useRef<HTMLDivElement>(null); useLayoutEffect(() => { pen = box.current!.querySelector('input'); return () => { pen = null; }; }, []);
  return <div ref={box} className="note"><NoteField id="train-offers" rows={3} ask="这一趟做什么？" onEnter={onEnter} /></div>;
}
