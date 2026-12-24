// One thing to do: the box, the words, the rounds it takes, its hour.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { focus, useReading } from '../../focus/index.tsx';
import { begin } from '../../focus/begin.ts';
import { NAMES } from '../../app/places.ts';
import { been, sit } from '../../app/nav.ts';
import { mmss } from '../../lib/format.ts';
import { cx, openMenu } from '../../ui/index.tsx';
import { MOST_ROUNDS, momentOf, open, type Item } from '../../plan/model.ts';
import { drop, edit, later, move, step, tick } from '../../plan/state.ts';
import { write } from '../../plan/read.ts';
import { Box, Round, rounds } from './ink.tsx';
import { Line } from './Line.tsx';
import { reveal } from './pages.ts';
import { sheet, writeHere } from './sheet.ts';

interface Props { item: Item; today: string; /** The one reached by Tab. */ stop: boolean; /** What to do next. */ next: boolean; running: boolean; /** Another session is running. */ busy: boolean; /** Somebody on this sheet has an hour, so all leave room for it. */ hours: boolean; held: boolean; style?: CSSProperties; onHold(e: PointerEvent, id: string): void; onStop(id: string): void }
const near = (el: HTMLElement, d: 1 | -1) => (d > 0 ? el.nextElementSibling : el.previousElementSibling) as HTMLElement | null, words = (row: Element | null) => row?.querySelector<HTMLElement>('.pl-title');

export function Row({ item: i, today, stop, next, running, busy, hours, held, style, onHold, onStop }: Props) {
  const editing = sheet.use((s) => s.edit === i.id), counting = sheet.use((s) => s.count === i.id), fresh = sheet.use((s) => s.fresh === i.id), row = useRef<HTMLLIElement>(null), byKey = useRef(false), done = !open(i), tab = stop ? 0 : -1;
  const change = (e?: { detail: number }) => { byKey.current = e?.detail === 0; sheet.set({ edit: i.id, count: null }); }, back = () => { if (byKey.current) requestAnimationFrame(() => words(row.current)?.focus({ preventScroll: true })); };
  const menu = (e: MouseEvent) => openMenu(e, [{ label: '改', icon: 'edit', run: () => { byKey.current = false; requestAnimationFrame(() => change()); } }, ...(i.day !== today ? [{ label: '挪到今天', icon: 'calendar' as const, run: () => move(i.id, today) }] : []), { label: i.day > today ? '往后挪一天' : '挪到明天', icon: 'next', run: () => later(i.id) }, { label: '', line: true }, { label: '删掉', icon: 'trash', run: () => drop(i.id) }]);
  const key = (e: KeyboardEvent<HTMLLIElement>) => {
    const t = e.target as HTMLElement, el = row.current!; if (t instanceof HTMLInputElement || t.closest('.pl-count')) return; const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (d) { e.preventDefault(); if (e.altKey) { step(i.id, d); requestAnimationFrame(() => reveal(row.current)); } else if (near(el, d)) words(near(el, d))?.focus(); else if (d > 0) writeHere(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const all = [...el.querySelectorAll<HTMLElement>('button')], n = all.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1); e.preventDefault(); all[n]?.focus(); }
    else if (e.key === ' ' && t.classList.contains('pl-title') && t.matches(':focus-visible')) { e.preventDefault(); tick(i.id); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); const to = near(el, 1) ?? near(el, -1); drop(i.id); if (to) words(to)?.focus(); else writeHere(); }
  };
  const count = Math.max(i.want ?? 0, i.did + (running && i.did >= (i.want ?? 0) ? 1 : 0)), past = !done && i.time != null && i.day === today && momentOf(i.day, i.time) < Date.now();
  return (
    <li ref={row} data-id={i.id} className={cx('pl-row', done && 'done', running && 'running', next && 'next', fresh && 'fresh', held && 'held', counting && 'counting')} style={style} onPointerDown={editing ? undefined : (e) => onHold(e, i.id)} onContextMenu={menu} onKeyDown={key} onFocus={() => { onStop(i.id); reveal(row.current); }}>
      <button type="button" role="checkbox" aria-checked={done} aria-label={`${done ? '做完了' : '做完'}：${i.title}`} tabIndex={tab} className="pl-box" onClick={() => tick(i.id)}><Box /></button>
      {editing ? <Edit item={i} onDone={() => { if (sheet.get().edit === i.id) sheet.set({ edit: null }); }} onBack={back} /> : <>
        <button type="button" tabIndex={tab} className="pl-title" title={[...i.title].length > 22 ? i.title : undefined} onClick={change}><span><i>{i.title}</i></span></button>
        {running ? <Going /> : !done && i.day === today && <button type="button" tabIndex={tab} className="say pl-start" onClick={() => { sit(); begin({ id: i.id }); }}>{busy ? '换做这件' : '开始'}</button>}
        <button type="button" tabIndex={tab} className={cx('pl-rounds', !count && 'none')} title={done && count ? rounds(i.did, i.want) : undefined} aria-label={count ? rounds(i.did, i.want) : '打算做几段'} aria-expanded={counting} onClick={() => sheet.set({ count: counting ? null : i.id })}>{count ? <Rounds item={i} count={count} running={running} /> : <Round n={0} fill={0} faint />}{!counting && !done && <em>{i.want ? rounds(i.did, i.want) : '打算做几段'}</em>}</button>
        {hours && <time className={cx('num', past && 'past')}>{i.time}</time>}
        {counting && <Count item={i} beside={hours} onClose={(focus) => { sheet.set((s) => (s.count === i.id ? { count: null } : {})); if (focus) requestAnimationFrame(() => row.current?.querySelector<HTMLElement>('.pl-rounds')?.focus()); }} />}
      </>}
    </li>
  );
}

/** At most eight are drawn; what goes beyond is a number. */
function Rounds({ item: i, count, running }: { item: Item; count: number; running: boolean }) {
  const draw = Math.min(MOST_ROUNDS, count), one = (n: number) => (n < i.did ? 1 : 0);
  return <>{Array.from({ length: draw }, (_, n) => (running && n === i.did ? <Filling key={n} n={n} /> : <Round key={n} n={n} fill={one(n)} />))}{count > draw && <small className="num">+{count - draw}</small>}</>;
}
/** The round being done fills up while the timer runs. */
function Filling({ n }: { n: number }) { const r = useReading(); return <Round n={n} fill={Math.round(Math.max(.04, r.left == null ? Math.min(1, r.elapsed / 900) : r.progress) * 60) / 60} />; }
/** Beside the item that is being done: how long, and the way back to where one sat. */
function Going() {
  const r = useReading(), place = been.use((b) => b.place), paused = focus.use((f) => f.pausedAt != null), over = r.left != null && r.left <= 0;
  return <span className="pl-going"><span className="num">{paused ? `停在 ${mmss(Math.abs(r.left ?? r.elapsed))}` : over ? '到点了' : mmss(r.left ?? r.elapsed)}</span><button type="button" className="say" onClick={sit}>回{NAMES[place]}</button></span>;
}

/** The item as one would write it, hour and rounds included. */
function Edit({ item: i, onDone, onBack }: { item: Item; onDone(): void; onBack(): void }) {
  const [was] = useState(() => write(i));
  return <Line text={was.text} plain={!was.whole} label="改这一件" day={i.day} onLeave={() => { onDone(); onBack(); }} onSay={(s, by) => {
    onDone(); if (!s.title) { if (by === 'enter') { drop(i.id); writeHere(); } return false; } /* an emptied line is gone. Whoever only looks away gets it back */ if (by === 'enter') onBack();
    if (!was.whole) { if (s.title !== i.title) edit(i.id, { title: s.title }); } else if (s.title !== i.title || s.time !== i.time || s.want !== i.want || (s.day && s.day !== i.day)) edit(i.id, { title: s.title, time: s.time, want: s.want, ...(s.day ? { day: s.day } : {}) }); return false;
  }} />;
}

/** Eight rounds on a small slip. They are counted from the right, where they will stand on the sheet: so the one under the pointer that opened it is the first, and a second press means one. */
function Count({ item: i, beside, onClose }: { item: Item; /** The hours stand at the end of the rows. */ beside: boolean; onClose(focus: boolean): void }) {
  const box = useRef<HTMLDivElement>(null), [at, setAt] = useState<number | null>(null), n = at ?? i.want ?? 0, set = (v: number, byKey: boolean) => { edit(i.id, { want: v || undefined }); onClose(byKey); };
  useEffect(() => { box.current!.focus({ preventScroll: true }); const off = (e: Event) => { if (!box.current?.contains(e.target as Node) && !(e.target as Element).closest?.('.counting .pl-rounds')) onClose(false); }; addEventListener('pointerdown', off, true); return () => removeEventListener('pointerdown', off, true); }, []); // eslint-disable-line
  const key = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? -1 : 0; if (d) setAt((v) => Math.max(0, Math.min(MOST_ROUNDS, (v ?? i.want ?? 0) + d))); else if (/^[0-8]$/.test(e.key)) set(+e.key, true); else if (e.key === 'Enter' || e.key === ' ') set(n, true); else if (e.key === 'Escape' || e.key === 'Tab') onClose(true); else return; e.preventDefault(); e.stopPropagation();
  };
  return (
    <div ref={box} className={cx('slip pl-count', beside && 'beside')} role="slider" tabIndex={0} aria-label="打算做几段" aria-valuemin={0} aria-valuemax={MOST_ROUNDS} aria-valuenow={n} aria-valuetext={n ? `${n} 段` : '不定'} onKeyDown={key} onPointerDown={(e) => e.stopPropagation()} onPointerLeave={() => setAt(null)}>
      <b className="num">{n ? `打算做 ${n} 段` : '打算做几段'}</b>
      <button type="button" tabIndex={-1} className="say" onPointerEnter={() => setAt(0)} onClick={() => set(0, false)}>不定</button>
      <span>{Array.from({ length: MOST_ROUNDS }, (_, k) => <button key={k} type="button" tabIndex={-1} aria-label={`${k + 1} 段`} className={cx(k < n && 'in')} onPointerEnter={() => setAt(k + 1)} onClick={() => set(k + 1, false)}><Round n={k} fill={k < Math.min(n, i.did) ? 1 : 0} /></button>)}</span>
    </div>
  );
}
