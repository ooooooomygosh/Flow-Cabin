// The row over the song: what this stretch is for, how long, what came of it, and what to do next. The one place where time is started, held and ended.
// It is written on the glass of the player, which is a storey higher for it (src/app/dock/body.ts), at the same height in all six places. It is given in pixels of the window, not of the painting.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { dock } from '../app/dock/body.ts';
import { nav, sideNow } from '../app/nav.ts';
import { minutes, mmss } from '../lib/format.ts';
import { ended, plan, tick, useLineItem, useNextItem, useRunningItem, type Item } from '../plan/index.ts';
import { Box, Dots } from '../rooms/plan/ink.tsx';
import { LOW } from '../scene/area.ts';
import { mapNow, onMap, pane } from '../scene/look.ts';
import type { SceneId } from '../stage/types.ts';
import { cx } from '../ui/index.tsx';
import { begin } from './begin.ts';
import { focus, pauseFocus, resumeFocus, startBreak, stopFocus, useReading } from './clock.ts';
import { CHOICE, breakLength, slipWords, waits } from './machine.ts';
import { NoteField } from './Note.tsx';
import { clockSeen, slipAt } from './place.ts';
import { told, useStays } from './told.ts';
import './focus.css';

const LENGTHS = [15, 25, 45, 60];
/** Said once, to somebody who has never begun anything here. */
const FIRST = '写好按开始，她陪你做';

export function Slip({ at }: { at: SceneId }) {
  const f = focus.use((s) => ({ mode: s.mode, note: s.note, focusMin: s.focusMin, countUp: s.countUp, pausedAt: s.pausedAt, rangAt: s.rangAt, stay: s.stay, autoBreak: s.autoBreak, length: s.length, round: s.round, every: s.every, breakMin: s.breakMin, longMin: s.longMin, new: !s.endedAt }));
  const r = useReading(), item = useRunningItem(), line = useLineItem(), said = told.use(), last = ended.use(), done = plan.use((s) => s.items.find((i) => i.id === last.id) ?? null), paused = f.pausedAt != null, rung = waits(f), idle = f.mode === 'idle';
  const earned = f.mode === 'focus' && (f.length == null ? r.elapsed >= 900 : r.elapsed >= f.length) ? 1 : 0, pause = `歇 ${breakLength(f.round + earned, f).minutes} 分钟`;
  // A thing that is ticked off is over: from then on it goes on with the next one, if there is one.
  const off = idle ? done?.doneAt != null : (f.mode === 'break' ? done : item)?.doneAt != null, next = useNextItem(), stays = useStays(), rested = idle && said.what === 'rested' && !off, counts = useCounts(at);
  const on = (word: string, strong: boolean) => (!off ? <button type="button" className={strong ? 'do' : 'say'} onClick={() => begin({ again: true })}>{word}</button> : next && <button type="button" className={strong ? 'do' : 'say'} title={next.title} onClick={() => begin({ id: next.id })}>做下一件</button>);
  useSeen(idle && said.what != null && !said.seen); // whoever has never begun anything finds it there for as long as it takes
  const left = r.left == null ? mmss(r.elapsed) : r.left < 0 ? `+${mmss(-r.left)}` : mmss(r.left), end = r.left == null ? `从 ${hm(Date.now() - r.elapsed * 1000)} 开始` : r.left < 0 ? '到点了，还在做' : `${hm(Date.now() + r.left * 1000)} 到点`;
  const was = rung ? item : said.what === 'done' ? done : null, did = rung ? <>{slipWords('', f.length ?? r.elapsed)}{item && <Dots did={(item.did ?? 0) + 1} want={item.want} fresh most={8} />}</> : said.what === 'done' ? <>{slipWords('', last.sec)}{done && <Dots did={done.did} want={done.want} fresh={last.round} most={8} />}</> : null;
  const small = !idle ? null : did ?? (said.what === 'short' ? '不到一分钟，没有记下' : said.what === 'rested' && off ? '歇好了' : f.new ? FIRST : line ? (line.did || line.want ? <><Dots did={line.did} want={line.want} most={8} />{line.time}</> : line.time ?? '今天的日程上有') : f.note ? '会记到今天的日程上' : '写一件，或者直接开始');
  return (
    <Lies at={at} className={cx(f.mode, idle && !rested && 'asks', !idle && !rung && 'runs', !stays && 'leaves')}>
      {rested ? <Row key="rested" part={1} b="歇好了"><button type="button" className="do" onClick={() => begin({ again: true })}>接着做</button><button type="button" className="say" onClick={other}>做别的</button></Row>
        : idle ? <Row key="asks" small={small} tick={was} part={f.countUp ? 0 : f.focusMin / 60} dial><NoteField id="desk-offers" rows={3} ask="要做什么" onEnter={() => begin()} /><Length value={f.countUp ? 0 : f.focusMin} /><button type="button" className="do" onClick={() => begin()}>开始</button></Row>
        : rung ? <Row key="rung" part={1} b={f.note || '到点了'} small={f.autoBreak ? `${slipWords('', f.length ?? r.elapsed)}，${Math.max(0, Math.ceil((f.rangAt! + CHOICE - Date.now()) / 1000))} 秒后歇` : did} tick={was}><button type="button" className="do" onClick={() => startBreak()}>{pause}</button>{on('再来一段', false)}<button type="button" className="say" onClick={stopFocus}>结束</button></Row>
        : f.mode === 'break' ? <Row key="break" part={r.progress} b="歇着" small={`${hm(Date.now() + (r.left ?? 0) * 1000)} 歇好`}>{!counts && <Clock text={mmss(r.left ?? 0)} />}{on('接着做', true)}<button type="button" className="say" onClick={stopFocus}>结束</button></Row>
        : <Row key="runs" part={r.progress} b={f.note || (paused ? `停在 ${left}` : end)} small={f.note ? (paused ? `停在 ${left}` : end) : null}>{!paused && !counts && <Clock text={left} />}
          {paused ? <button type="button" className="do" onClick={resumeFocus}>接着做</button> : <button type="button" className="say" onClick={pauseFocus}>暂停</button>}
          {!paused && (f.length == null || f.rangAt != null) && r.elapsed >= 60 && <button type="button" className="say" onClick={() => startBreak()}>{pause}</button>}
          <button type="button" className="say" onClick={stopFocus}>结束</button></Row>}
    </Lies>
  );
}
const hm = (t: number): string => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
/** Two short lines on the left, as the song has them under it: what it is, and small what there is to say about it. What one can do stands on the right. */
function Row({ b, small, tick: box, part, dial, children }: { b?: string; small?: ReactNode; tick?: Item | null; /** How much of the time is over, 0…1. */ part?: number; /** Nothing runs: the ring is the face of a clock, and shows how much of an hour one is going to take. */ dial?: boolean; children: ReactNode }) {
  const done = box?.doneAt != null, kids = Array.isArray(children) ? children : [children], field = !b;
  return <div className={cx('ds-row', !!small && 'two')}>{box && <button type="button" role="checkbox" aria-checked={done} aria-label={`${done ? '做完了' : '做完'}：${box.title}`} className="pl-box" onClick={() => tick(box.id)}><Box /></button>}{!box && part != null && <svg className={cx('ds-ring', dial && 'dial')} viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><circle cx="14" cy="14" r="11.5" /><circle cx="14" cy="14" r="11.5" pathLength="1" strokeDasharray={`${Math.max(.004, Math.min(1, part))} 2`} transform="rotate(-90 14 14)" /></svg>}<div className="ds-text">{field ? kids[0] : <b className="clip" title={[...b].length > 15 ? b : undefined}>{b}</b>}{small && <small>{small}</small>}</div>{field ? kids.slice(1) : children}</div>;
}
/** The line is emptied and waits for the new thing. */
function other(): void { told.set({ what: null }); focus.set({ note: '' }); requestAnimationFrame(() => document.querySelector<HTMLElement>('.desk-slip .fn input')?.focus()); }
/** The flip clock at the desk counts already, and one countdown is enough: whether it can be seen there. A panel may have pushed it out of the picture. */
function useCounts(at: SceneId): boolean {
  const sees = () => at === 'desk' && clockSeen(mapNow()), [is, set] = useState(sees); useEffect(() => { set(sees()); return onMap(() => set(sees())); }, [at]); const { still } = pane.use(); return is && !still; // eslint-disable-line -- `sees` only knows the place
}
/** The place on the window. The glass is told where that is and carries the row from there on: it rises when the player opens, and stays under a hand while a panel pushes the picture aside. Words answer as the marks of the player do: a bead of the glass lies under the one the hand is on, and pressed it gives. The second press of a double click is no answer: another row stands there by then. */
function Lies({ at, className, children }: { at: SceneId; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), side = nav.use(sideNow), word = useRef<Element | null>(null);
  useLayoutEffect(() => { const put = () => { const { x, w } = slipAt(mapNow(), innerWidth, side, at), el = ref.current!, s = el.style; s.left = `${x}px`; s.width = `${w}px`; dock.row(el, x, w); }; put(); const off = onMap(put); addEventListener('resize', put); return () => { off(); removeEventListener('resize', put); }; }, [at, side]);
  useLayoutEffect(() => () => dock.row(null), []);
  const over = (e: PointerEvent) => { const b = (e.target as Element).closest<HTMLElement>('.say'); if (b === word.current) return; word.current = b; if (b) dock.hover(b, b.offsetWidth / 2 + 5); else dock.unhover(); }, out = () => { if (word.current) dock.unhover(); word.current = null; };
  const press = (e: PointerEvent) => { const b = (e.target as Element).closest('button'); if (e.button || !b) return; const q = b.getBoundingClientRect(), x = q.left + q.width / 2, y = q.top + q.height / 2, first = b.classList.contains('do'); dock.press(x, y); const up = (u: globalThis.PointerEvent) => { dock.release(); if (u.type === 'pointerup' && b.contains(u.target as Node)) dock.ring(first ? 1 : .5, x, y); for (const t of ['pointerup', 'pointercancel'] as const) removeEventListener(t, up, true); }; for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, up, true); };
  return <div className="pins ds"><div className="ds-lies" ref={ref} style={{ bottom: LOW }}><section className={cx('desk-slip', className)} aria-label="专注" onPointerOver={over} onPointerLeave={out} onPointerDown={press} onClickCapture={(e) => { if (e.detail > 1 && (e.target as Element).closest('button')) e.stopPropagation(); }}>{children}</section></div></div>;
}
const Clock = ({ text }: { text: string }) => <time className="ds-time num">{text}</time>;
/** What it has to say stays until a hand has moved. From then on it leaves with the other controls, and comes back with them. */
function useSeen(on: boolean): void {
  useEffect(() => { if (!on) return; const seen = () => told.set({ seen: true }), t = setTimeout(() => { for (const k of ['pointermove', 'keydown'] as const) addEventListener(k, seen, { once: true }); }, 700); return () => { clearTimeout(t); for (const k of ['pointermove', 'keydown'] as const) removeEventListener(k, seen); }; }, [on]);
}
/** 15, 25, 45, 60, or without an end. A length set elsewhere stands among them. */
function Length({ value }: { value: number }) {
  const all = value && !LENGTHS.includes(value) ? [...LENGTHS, value].sort((a, b) => a - b) : LENGTHS, set = (n: number) => focus.set(n ? { focusMin: n, countUp: false } : { countUp: true });
  const key = (e: KeyboardEvent) => { const list = [...all, 0], i = list.indexOf(value), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); const n = list[(i + d + list.length) % list.length]; set(n); (e.currentTarget.children[list.indexOf(n)] as HTMLElement).focus(); };
  return <div className="long" role="radiogroup" aria-label="多久" onKeyDown={key}>{[...all, 0].map((n) => <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={n ? minutes(n) : '不限'} tabIndex={value === n ? 0 : -1} className="say num" onClick={() => set(n)}>{n || '不限'}</button>)}</div>;
}
