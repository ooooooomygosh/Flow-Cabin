// One line to write on. Understands 明天下午三点 交报告 2段 and shows, in the places where it will stand, what it has understood.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { dayWord, read, type Said } from '../../plan/read.ts';
import { cx } from '../../ui/index.tsx';
import { Round } from './ink.tsx';
import { sheet } from './sheet.ts';

interface Props {
  text?: string; hint?: string; label: string; day: string; field?: RefObject<HTMLInputElement | null>;
  /** The text is a title and nothing else. */
  plain?: boolean;
  /** True: the line is empty again. */
  onSay(said: Said, by: 'enter' | 'leave'): boolean;
  onLeave?(): void; onKey?(e: KeyboardEvent<HTMLInputElement>, text: string): void;
  /** Stands at the end of the line while there is nothing to show there. */
  children?: ReactNode;
}
export function Line({ text = '', hint, label, day, field, plain, onSay, onLeave, onKey, children }: Props) {
  const [now, setNow] = useState(text), [on, setOn] = useState(false), own = useRef<HTMLInputElement>(null), input = field ?? own, over = useRef(false), today = sheet.use((s) => s.today), said = useMemo((): Said => (plain ? { title: now.trim() } : read(now, Date.now(), day)), [now, day, plain]);
  useEffect(() => { if (onLeave) { const el = input.current!; el.focus({ preventScroll: true }); el.setSelectionRange(now.length, now.length); } }, []); // eslint-disable-line
  const say = (by: 'enter' | 'leave') => { if (over.current) return; if (onLeave) over.current = true; if (onSay(said, by)) setNow(''); };
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') { e.preventDefault(); say('enter'); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (onLeave) { over.current = true; onLeave(); } else input.current!.blur(); } else onKey?.(e, now);
  };
  return (
    <>
      <input ref={input} value={now} maxLength={200} placeholder={on && !onLeave ? '比如 明天下午三点 交报告 2段' : hint} aria-label={label} spellCheck={false} autoComplete="off" enterKeyHint="done" onChange={(e) => setNow(e.target.value)} onKeyDown={key} onFocus={() => setOn(true)} onBlur={() => { setOn(false); if (onLeave) say('leave'); }} />
      <span className={cx('pl-said', Boolean(said.day || said.time || said.want) && 'some')} aria-live="polite">
        {said.day && <em key={said.day}>{dayWord(said.day, today)}</em>}
        {said.want && <span className="pl-rounds" role="img" aria-label={`${said.want} 段`}>{Array.from({ length: said.want }, (_, i) => <Round key={i} n={i} fill={0} />)}</span>}
        {said.time && <time className="num">{said.time}</time>}
      </span>
      {!now && children}
    </>
  );
}
