// A slip of paper in front of the clock: what this stretch is for, how long, what came of it, and what to do next.
import { useEffect, useState, type KeyboardEvent } from 'react';
import { NoteField, focus, pauseFocus, resumeFocus, startBreak, stayFocus, stopFocus, useReading } from '../../focus/index.tsx';
import { CHOICE, breakLength, doneWords } from '../../focus/machine.ts';
import { ended, plan, startLine, tick, useRunningItem, type Item } from '../../plan/index.ts';
import { minutes, mmss } from '../../lib/format.ts';
import { go, nav } from '../../app/nav.ts';
import { cx } from '../../ui/index.tsx';
import { Card } from '../../scene/pin.tsx';
import { Box, Dots } from '../plan/ink.tsx';
import { onward } from '../brew/state.ts';
import { FROM, LOW, slipWide } from './place.ts';
import './desk.css';

const LENGTHS = [15, 25, 45, 60];
/** How long the slip still says what was done after the end, and at least how long a fresh tick stays in sight. */
const AFTER = 6000, TICKED = 2400;
const wide = () => slipWide(innerWidth, nav.get().panel != null);
/** A break belongs in the kitchen. The listener asked for it, so we walk there together. */
const rest = () => { startBreak(); go('brew'); };

export function Slip() {
  const f = focus.use((s) => ({ mode: s.mode, note: s.note, focusMin: s.focusMin, countUp: s.countUp, paused: s.pausedAt != null, rangAt: s.rangAt, stay: s.stay, autoBreak: s.autoBreak, length: s.length, round: s.round, every: s.every, breakMin: s.breakMin, longMin: s.longMin })), r = useReading(), item = useRunningItem(), after = useAfter(f.mode === 'idle'), beside = nav.use((n) => n.panel === 'focus');
  const over = f.mode === 'focus' && f.rangAt != null && !f.paused, waiting = over && f.autoBreak && !f.stay, earned = f.mode === 'focus' && (f.length == null ? r.elapsed >= 900 : r.elapsed >= f.length) ? 1 : 0, pause = `歇 ${breakLength(f.round + earned, f).minutes} 分钟`, told = over || after != null;
  return (
    <Card at={[FROM, LOW]} side="right" gap={0} wide={wide} quiet={!told} className={cx('slip desk-slip', f.mode, told && 'told')}>
      {over ? <Told key="told" item={item} note={f.note} sec={Math.floor(r.elapsed / 60) * 60} did={(item?.did ?? 0) + 1} fresh /> : after && <Told key="told" item={after.item} note={after.note} sec={after.sec} did={after.item?.did ?? 0} fresh={after.round} />}
      {over && <div className="acts"><button type="button" className="do" onClick={rest}>去厨房{pause}</button>{waiting && <button type="button" className="say" onClick={stayFocus}>再做一会儿</button>}<button type="button" className="say" onClick={stopFocus}>结束</button>{waiting && <span className="soon num">{Math.max(0, Math.ceil((f.rangAt! + CHOICE - Date.now()) / 1000))} 秒后休息</span>}</div>}
      {f.mode === 'idle' && !after && <><NoteField id="desk-offers" rows={3} />{!beside && <Length value={f.countUp ? 0 : f.focusMin} />}<button type="button" className="do" onClick={startLine}>开始</button></>}
      {f.mode === 'focus' && !over && <>
        <p className="what clip">{f.paused ? `停在 ${mmss(r.elapsed)}` : f.note || '专注'}</p>
        {f.paused ? <button type="button" className="do" onClick={resumeFocus}>继续</button> : <button type="button" className="say" onClick={pauseFocus}>暂停</button>}
        {f.length == null && !f.paused && r.elapsed >= 60 && <button type="button" className="say" onClick={rest}>{pause}</button>}
        <button type="button" className="say" onClick={stopFocus}>结束</button></>}
      {f.mode === 'break' && <><p className="what clip">在歇着，还有 {minutes(Math.max(1, Math.ceil((r.left ?? 0) / 60)))}</p><button type="button" className="do" onClick={onward().run}>{onward().text}</button></>}
    </Card>
  );
}
/** What was done and for how long. The box ticks the thing off the sheet as well; the circle just earned is filled in while one looks. */
function Told({ item, note, sec, did, fresh }: { item: Item | null; note: string; sec: number; did: number; fresh: boolean }) {
  const done = item?.doneAt != null, check = () => { tick(item!.id); ended.set((e) => ({ at: Math.max(e.at, Date.now() - AFTER + TICKED) })); };
  return <p className="told-line">{item && <button type="button" role="checkbox" aria-checked={done} aria-label={`${done ? '做完了' : '做完'}：${item.title}`} className="pl-box" onClick={check}><Box /></button>}<b>{doneWords(note, sec)}</b>{item && <Dots did={did} want={item.want} fresh={fresh} most={8} />}</p>;
}
/** The session that has just ended, as long as the slip still speaks of it. */
function useAfter(idle: boolean): { item: Item | null; note: string; sec: number; round: boolean } | null {
  const e = ended.use(), item = plan.use((s) => s.items.find((i) => i.id === e.id) ?? null), [, again] = useState(0), left = e.at + AFTER - Date.now(), on = idle && left > 0;
  useEffect(() => { if (!on) return; const t = setTimeout(() => again((n) => n + 1), left + 20); return () => clearTimeout(t); }, [on, e.at]); // eslint-disable-line react-hooks/exhaustive-deps
  return on ? { item, note: e.note, sec: e.sec, round: e.round } : null;
}
/** 15, 25, 45, 60, or without an end. A length set elsewhere stands among them. */
function Length({ value }: { value: number }) {
  const all = value && !LENGTHS.includes(value) ? [...LENGTHS, value].sort((a, b) => a - b) : LENGTHS, set = (n: number) => focus.set(n ? { focusMin: n, countUp: false } : { countUp: true });
  const key = (e: KeyboardEvent) => { const list = [...all, 0], i = list.indexOf(value), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); const n = list[(i + d + list.length) % list.length]; set(n); (e.currentTarget.children[list.indexOf(n)] as HTMLElement).focus(); };
  return <div className="long" role="radiogroup" aria-label="多久" onKeyDown={key}>{[...all, 0].map((n) => <button key={n} data-last={n === all.at(-1) || undefined} type="button" role="radio" aria-checked={value === n} tabIndex={value === n ? 0 : -1} className="say num" onClick={() => set(n)}>{n || '不限'}</button>)}</div>;
}
