// The foot of 接下来: how the songs follow each other, and how long the music goes on. One choice each.
import { useEffect, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cycleRepeat, player, toggleShuffle } from '../player/index.ts';
import { bed, bedtime, left, sleepAfter, type Bedtime } from '../rooms/listen/sleep.ts';
import { lastOf } from '../rooms/listen/next.ts';

type Way = 'once' | 'round' | 'mixed' | 'one';
const WAYS: [Way, string, string][] = [['once', '顺序', '放完就停'], ['round', '循环', '放完从头再来'], ['mixed', '随机', '打乱了放'], ['one', '单曲', '这一首一直放']];
const wayOf = (s: { shuffle: boolean; repeat: string }): Way => (s.repeat === 'one' ? 'one' : s.shuffle ? 'mixed' : s.repeat === 'all' ? 'round' : 'once');
/** Mixed goes round as well: whoever mixes does not wait for an end. */
function go(w: Way): void {
  const to = w === 'one' ? 'one' : w === 'once' ? 'off' : 'all'; if (player.get().shuffle !== (w === 'mixed')) toggleShuffle(); for (let i = 0; i < 3 && player.get().repeat !== to; i++) cycleRepeat();
}

export function How() {
  const way = player.use(wayOf), more = player.use((s) => lastOf(s.queue, s.index) > s.index), sleep = player.use((s) => s.sleep), now = (bed.use((b) => b.record), bedtime()), [, again] = useState(0);
  useEffect(() => { if (typeof sleep !== 'number') return; const n = setInterval(() => again((k) => k + 1), 5000); return () => clearInterval(n); }, [sleep]);
  /** The time that runs says how much of it is left. One that was set elsewhere stands in the same place. */
  const runs = typeof now === 'number' ? (now === 60 ? 60 : 30) : null, rest = `还有 ${Math.max(1, Math.ceil((left() ?? 0) / 60))} 分`;
  const ends: [Bedtime, string, string][] = [[null, '一直', '一直放'], ['track', '这首', '听完这首就停'], ...(more || now === 'record' ? [['record', '这张', '听完这张就停'] as [Bedtime, string, string]] : []), [30, runs === 30 ? rest : '半小时', '半小时后停'], [60, runs === 60 ? rest : '一小时', '一小时后停']];
  return (
    <div className="lib-how">
      <Row name="怎么放">{WAYS.map(([w, text, says]) => <Pick key={w} on={way === w} says={says} run={() => go(w)}>{text}</Pick>)}</Row>
      <Row name="放多久">{ends.map(([b, text, says]) => <Pick key={`${b}`} on={now === b || (b !== null && runs === b)} says={runs === b && b !== null ? rest : says} run={() => sleepAfter(b)}>{text}</Pick>)}</Row>
    </div>
  );
}
function Row({ name, children }: { name: string; children: ReactNode }) {
  const key = (e: KeyboardEvent<HTMLElement>) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const b = [...e.currentTarget.querySelectorAll('button')], i = b.indexOf(document.activeElement as HTMLButtonElement), to = b[(i + d + b.length) % b.length]; to.focus(); to.click(); };
  return <div role="radiogroup" aria-label={name} onKeyDown={key}><i aria-hidden="true">{name}</i>{children}</div>;
}
function Pick({ on, says, run, children }: { on: boolean; says: string; run: () => void; children: ReactNode }) { return <button type="button" role="radio" aria-checked={on} aria-label={says} tabIndex={on ? 0 : -1} onClick={run}>{children}</button>; }
