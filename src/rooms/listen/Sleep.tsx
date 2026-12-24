// How long the music shall go on: the same few words on the same slip, at the moon and over the glass of the player.
import { useEffect, useRef, type KeyboardEvent, type RefObject } from 'react';
import { player } from '../../player/index.ts';
import { cx } from '../../ui/index.tsx';
import { lastOf } from './next.ts';
import { bed, bedtime, sleepAfter, type Bedtime } from './sleep.ts';

export function SleepWords({ slip, onDone }: { slip: RefObject<HTMLDivElement | null>; onDone: () => void }) {
  const record = bed.use((b) => b.record), more = player.use((s) => lastOf(s.queue, s.index) > s.index), timer = useRef<ReturnType<typeof setTimeout>>(undefined); player.use((s) => s.sleep); bed.use((b) => b.min); const now = bedtime();
  useEffect(() => { slip.current?.querySelector<HTMLElement>('[aria-checked="true"], [tabindex="0"]')?.focus({ preventScroll: true }); return () => clearTimeout(timer.current); }, []); // eslint-disable-line
  const all: [Bedtime, string][] = [['track', '听完这首'], ...(more ? [['record', record === '' ? '听完这些' : '听完这张'] as [Bedtime, string]] : []), [30, '半小时'], [60, '一小时'], ...(now !== null ? [[null, '不停了'] as [Bedtime, string]] : [])];
  const pick = (b: Bedtime) => { sleepAfter(b); clearTimeout(timer.current); timer.current = setTimeout(onDone, 700); };
  const key = (e: KeyboardEvent) => { const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); const b = [...slip.current!.querySelectorAll('button')], i = b.indexOf(document.activeElement as HTMLButtonElement); b[(i + d + b.length) % b.length]?.focus(); };
  return <div ref={slip} role="radiogroup" aria-label="放到什么时候" onKeyDown={key}><p aria-hidden="true">听着睡</p>{all.map(([b, text], i) => <button key={text} type="button" role="radio" aria-checked={b !== null && now === b} tabIndex={i ? -1 : 0} className={cx('say', b === null && 'end')} onClick={() => pick(b)}>{text}</button>)}</div>;
}
