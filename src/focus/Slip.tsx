// The slip of paper above the player: what this stretch is for, how long, what came of it, and what to do next. The one place where time is started, held and ended.
// It lies at the same height in all six places and stays where it is while the painting under it changes. It is given in pixels of the window, not of the painting.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { nav } from '../app/nav.ts';
import { minutes, mmss } from '../lib/format.ts';
import { ended, plan, tick, useNextItem, useRunningItem, type Item } from '../plan/index.ts';
import { Box, Dots } from '../rooms/plan/ink.tsx';
import { mapNow, onMap } from '../scene/look.ts';
import type { SceneId } from '../stage/types.ts';
import { cx } from '../ui/index.tsx';
import { begin } from './begin.ts';
import { focus, pauseFocus, resumeFocus, startBreak, stopFocus, useReading } from './clock.ts';
import { CHOICE, breakLength, slipWords, waits } from './machine.ts';
import { NoteField } from './Note.tsx';
import { FOOT, clockSeen, runsAt, slipAt } from './place.ts';
import { told } from './told.ts';
import './focus.css';

const LENGTHS = [15, 25, 45, 60];
/** Said once, to somebody who has never begun anything here. */
const FIRST = '写上要做的事，按开始。歌会响起来，她陪你一起做。';

export function Slip({ at }: { at: SceneId }) {
  const f = focus.use((s) => ({ mode: s.mode, note: s.note, focusMin: s.focusMin, countUp: s.countUp, pausedAt: s.pausedAt, rangAt: s.rangAt, stay: s.stay, autoBreak: s.autoBreak, length: s.length, round: s.round, every: s.every, breakMin: s.breakMin, longMin: s.longMin, new: !s.endedAt }));
  const r = useReading(), item = useRunningItem(), said = told.use(), last = ended.use(), done = plan.use((s) => s.items.find((i) => i.id === last.id) ?? null), paused = f.pausedAt != null, rung = waits(f), idle = f.mode === 'idle';
  const earned = f.mode === 'focus' && (f.length == null ? r.elapsed >= 900 : r.elapsed >= f.length) ? 1 : 0, pause = `歇 ${breakLength(f.round + earned, f).minutes} 分钟`;
  // A thing that is ticked off is over: from then on it goes on with the next one, if there is one.
  const off = idle ? done?.doneAt != null : (f.mode === 'break' ? done : item)?.doneAt != null, next = useNextItem(), rested = idle && said.what === 'rested' && !off, counts = useCounts(at);
  const on = (word: string, strong: boolean) => (!off ? <button type="button" className={strong ? 'do' : 'say'} onClick={() => begin({ again: true })}>{word}</button> : next && <button type="button" className={strong ? 'do' : 'say'} title={next.title} onClick={() => begin({ id: next.id })}>做下一件</button>);
  const over = rung ? <Done key="done" item={item} note={f.note} sec={f.length ?? r.elapsed} did={(item?.did ?? 0) + 1} fresh /> : !idle ? null : said.what === 'done' ? <Done key="done" item={done} note={last.note} sec={last.sec} did={done?.did ?? 0} fresh={last.round} /> : said.what === 'short' ? <p className="ds-over">不到一分钟，没有记下。</p> : said.what === 'rested' && off ? <p className="ds-over">歇好了。</p> : f.new ? <p className="ds-over">{FIRST}</p> : null;
  useSeen(idle && said.what != null && !said.seen); // whoever has never begun anything finds the slip there for as long as it takes
  const left = r.left == null ? mmss(r.elapsed) : r.left < 0 ? `+${mmss(-r.left)}` : mmss(r.left);
  return (
    <Lies at={at} runs={!idle && !rung} className={cx(f.mode, idle && !rested && 'asks', !idle && !rung && 'runs', over && 'two', !(rung || paused || (idle && (f.new || (said.what && !said.seen)))) && 'leaves')}>
      {over}
      {rested ? <div className="ds-row" key="rested"><p className="what">歇好了</p><button type="button" className="do" onClick={() => begin({ again: true })}>接着做</button><button type="button" className="say" onClick={other}>做别的</button></div>
        : idle ? <div className="ds-row" key="asks"><NoteField id="desk-offers" rows={3} ask="要做什么" told={said.what === 'done' ? done?.id : undefined} onEnter={() => begin()} /><Length value={f.countUp ? 0 : f.focusMin} /><button type="button" className="do" onClick={() => begin()}>开始</button></div>
        : rung ? <div className="ds-row" key="rung"><button type="button" className="do" onClick={() => startBreak()}>{pause}</button>{on('再来一段', false)}<button type="button" className="say" onClick={stopFocus}>结束</button>{f.autoBreak && <span className="soon num">{Math.max(0, Math.ceil((f.rangAt! + CHOICE - Date.now()) / 1000))} 秒后自己歇</span>}</div>
        : f.mode === 'break' ? <div className="ds-row" key="break"><p className="what">{counts ? '歇着' : '歇着，还有'}</p>{!counts && <Clock text={mmss(r.left ?? 0)} />}{on('接着做', true)}<button type="button" className="say" onClick={stopFocus}>结束</button></div>
        : <div className="ds-row" key="runs">{(f.note || !paused) && <p className="what clip" title={[...f.note].length > 15 ? f.note : undefined}>{f.note || '做着'}</p>}{paused ? <Clock text={`停在 ${left}`} still /> : !counts && <Clock text={left} />}
          {paused ? <button type="button" className="do" onClick={resumeFocus}>接着做</button> : <button type="button" className="say" onClick={pauseFocus}>暂停</button>}
          {!paused && (f.length == null || f.rangAt != null) && r.elapsed >= 60 && <button type="button" className="say" onClick={() => startBreak()}>{pause}</button>}
          <button type="button" className="say" onClick={stopFocus}>结束</button></div>}
    </Lies>
  );
}
/** The line is emptied and waits for the new thing. */
function other(): void { told.set({ what: null }); focus.set({ note: '' }); requestAnimationFrame(() => document.querySelector<HTMLElement>('.desk-slip .fn input')?.focus()); }
/** The flip clock at the desk counts already, and one countdown is enough: whether it can be seen there. A panel may have pushed it out of the picture. */
function useCounts(at: SceneId): boolean {
  const sees = () => at === 'desk' && clockSeen(mapNow()), [is, set] = useState(sees); useEffect(() => { set(sees()); return onMap(() => set(sees())); }, [at]); return is; // eslint-disable-line -- `sees` only knows the place
}
/** The place on the window. At the desk it goes with the picture, so that it never comes to lie before the clock. The glass of the player lifts it when it opens (`translate`, src/app/dock/body.ts), which is why it is moved by its box here. While something runs it is short, and beside a panel it keeps clear of the clock (`data-apart`: then it does not mind the edges of the glass). The second press of a double click is no answer: another row lies under it by then. */
function Lies({ at, runs, className, children }: { at: SceneId; runs: boolean; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), beside = nav.use((s) => s.panel != null);
  useLayoutEffect(() => { const put = () => { const m = mapNow(), apart = runs && at === 'desk' ? runsAt(m, innerWidth, beside) : null, { x, w } = apart ?? slipAt(m, innerWidth, beside, at), el = ref.current!, s = el.style; s.left = `${x}px`; s.width = `${w}px`; el.firstElementChild!.toggleAttribute('data-apart', !!apart); }; put(); const off = onMap(put); addEventListener('resize', put); return () => { off(); removeEventListener('resize', put); }; }, [at, beside, runs]);
  return <div className="pins ds"><div className="ds-lies" ref={ref} style={{ bottom: FOOT }}><section className={cx('card slip desk-slip', className)} aria-label="专注" onClickCapture={(e) => { if (e.detail > 1 && (e.target as Element).closest('button')) e.stopPropagation(); }}>{children}</section></div></div>;
}
const Clock = ({ text, still }: { text: string; still?: boolean }) => <time className={cx('ds-time num', still && 'still')}>{text}</time>;
/** What was done and for how long. The box ticks the thing off the sheet as well; the circle just earned is filled in while one looks. */
function Done({ item, note, sec, did, fresh }: { item: Item | null; note: string; sec: number; did: number; fresh: boolean }) {
  const done = item?.doneAt != null;
  return <p className="ds-over ds-done">{item && <button type="button" role="checkbox" aria-checked={done} aria-label={`${done ? '做完了' : '做完'}：${item.title}`} className="pl-box" onClick={() => tick(item.id)}><Box /></button>}<b>{slipWords(note, sec)}</b>{item && <Dots did={did} want={item.want} fresh={fresh} most={8} />}</p>;
}
/** What the slip has to say stays until a hand has moved. From then on it leaves with the other controls, and comes back with them. */
function useSeen(on: boolean): void {
  useEffect(() => { if (!on) return; const seen = () => told.set({ seen: true }), t = setTimeout(() => { for (const k of ['pointermove', 'keydown'] as const) addEventListener(k, seen, { once: true }); }, 700); return () => { clearTimeout(t); for (const k of ['pointermove', 'keydown'] as const) removeEventListener(k, seen); }; }, [on]);
}
/** 15, 25, 45, 60, or without an end. A length set elsewhere stands among them. */
function Length({ value }: { value: number }) {
  const all = value && !LENGTHS.includes(value) ? [...LENGTHS, value].sort((a, b) => a - b) : LENGTHS, set = (n: number) => focus.set(n ? { focusMin: n, countUp: false } : { countUp: true });
  const key = (e: KeyboardEvent) => { const list = [...all, 0], i = list.indexOf(value), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); const n = list[(i + d + list.length) % list.length]; set(n); (e.currentTarget.children[list.indexOf(n)] as HTMLElement).focus(); };
  return <div className="long" role="radiogroup" aria-label="多久" onKeyDown={key}>{[...all, 0].map((n) => <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={n ? minutes(n) : '不限'} tabIndex={value === n ? 0 : -1} className="say num" onClick={() => set(n)}>{n || '不限'}</button>)}</div>;
}
