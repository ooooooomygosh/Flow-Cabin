// The date, as large as on a calendar one tears off, and the week beside it.
import type { KeyboardEvent } from 'react';
import { effect } from '../../ambience/index.ts';
import { plan } from '../../plan/state.ts';
import { open, weekOf } from '../../plan/model.ts';
import { lunar, termOf } from '../../plan/term.ts';
import { addDays } from '../../days/model.ts';
import { cx } from '../../ui/index.tsx';
import { Ringed, Turn } from './ink.tsx';
import { sheet, show, turn } from './sheet.ts';

const WEEK = '一二三四五六日', nr = (key: string) => key.split('-').map(Number), leafTo = (d: 1 | -1) => { effect('page', .6); turn(d); };
export const to = (day: string): void => { if (day === sheet.get().day) return; effect('page', .6); show(day); };

/** `aim`: the day an item is held over. */
export function Head({ aim }: { aim: number | null }) {
  const day = sheet.use((s) => s.day), today = sheet.use((s) => s.today), [, m, d] = nr(day), term = termOf(day), week = WEEK[weekOf(day).indexOf(day)];
  return (
    <header className="pl-head">
      <h2 key={day} aria-label={`${m} 月 ${d} 日 星期${week}${term ? ` ${term.name}` : ''}`}><b>{d}</b><span><i>{m} 月</i><i>星期{week}</i><em>{lunar(day)}</em></span>{term && <u>{term.name}</u>}</h2>
      <Week day={day} today={today} aim={aim} />
    </header>
  );
}

function Week({ day, today, aim }: { day: string; today: string; aim: number | null }) {
  const first = sheet.use((s) => s.week), days = weekOf(first), left = plan.use((s) => days.map((k) => s.items.reduce((n, i) => n + (i.day === k && open(i) ? 1 : 0), 0)).join()).split(',').map(Number), stop = days.includes(day) ? day : days[0];
  const key = (e: KeyboardEvent<HTMLElement>) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, PageUp: -7, PageDown: 7 }[e.key]; if (!step && e.key !== 'Home') return; e.preventDefault(); const n = step ? addDays(stop, step) : today, box = e.currentTarget; to(n); requestAnimationFrame(() => box.querySelector<HTMLElement>(`[data-day="${n}"]`)?.focus());
  };
  return (
    <nav className="pl-week" aria-label="这一周">
      <button type="button" className="say pl-leaf" data-leaf="-1" aria-label="上一周" onClick={() => leafTo(-1)}><Turn back /></button>
      <div role="radiogroup" aria-label="哪一天" onKeyDown={key}>{days.map((k, i) => { const [, m, d] = nr(k), n = left[i]; return (
        <button key={k} type="button" role="radio" aria-checked={k === day} tabIndex={k === stop ? 0 : -1} data-day={k} className={cx('pl-day', k < today && 'past')} aria-label={`${m} 月 ${d} 日 星期${WEEK[i]}${k === today ? ' 今天' : ''}${n ? ` 还有 ${n} 件` : ''}`} onClick={() => to(k)}>
          <span>{WEEK[i]}</span><b className={cx(i === aim && 'aim')}>{d}{k === today && <Ringed />}</b><i aria-hidden="true">{Array.from({ length: Math.min(3, n) }, (_, j) => <s key={j} />)}</i>
        </button>); })}</div>
      <button type="button" className="say pl-leaf" data-leaf="1" aria-label="下一周" onClick={() => leafTo(1)}><Turn /></button>
    </nav>
  );
}
