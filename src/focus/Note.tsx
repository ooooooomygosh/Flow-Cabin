// One line saying what this stretch is for. With a plan for today it already says what comes next; typing replaces that.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { cx } from '../ui/index.tsx';
import { offersFor } from '../plan/offers.ts';
import { plan, useLineItem } from '../plan/state.ts';
import { Dots } from '../rooms/plan/ink.tsx';
import { focus } from './clock.ts';
import './note.css';

/** `ask`: what stands there while there is nothing to do. `onEnter`: how a stretch begins here. `told`: the thing whose circles stand in the line above already. The first click into it takes hold of all that stands there, so that writing replaces it. */
export function NoteField({ id, rows, ask, told, onEnter }: { id: string; rows: number; ask: string; told?: string; onEnter: () => void }) {
  const { note, recent, mode } = focus.use((f) => ({ note: f.note, recent: f.recent, mode: f.mode })), items = plan.use((s) => s.items), item = useLineItem(), [open, setOpen] = useState(false), [at, setAt] = useState(-1), input = useRef<HTMLInputElement>(null), came = useRef(false), waiting = !note && mode !== 'focus' ? item : null;
  const { todo, past } = open ? offersFor(items, recent, note, item?.id ?? null, Date.now(), rows) : { todo: [], past: [] }, list = [...todo.map((i) => i.title), ...past];
  useEffect(() => setAt(-1), [note, open]);
  const pick = (t: string) => { focus.set({ note: t }); setOpen(false); input.current?.focus(); };
  const key = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return; const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (d) { e.preventDefault(); if (!open) setOpen(true); else setAt((i) => ((i + 1 + d + list.length + 1) % (list.length + 1)) - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (list[at] != null) pick(list[at]); else { setOpen(false); input.current?.blur(); if (mode !== 'focus') onEnter(); } }
    else if (e.key === 'Escape' && list.length) { e.preventDefault(); e.stopPropagation(); setOpen(false); }
  };
  const option = (n: number) => ({ id: `${id}-${n}`, role: 'option', 'aria-selected': n === at, onPointerDown: (e: { preventDefault(): void }) => e.preventDefault(), onClick: () => pick(list[n]) }), on = (n: number) => n === at && 'on';
  return (
    <div className={cx('fn', waiting && 'next')} onMouseDown={(e) => { if ((e.target as Element).closest('.fn > .pl-dots')) { e.preventDefault(); input.current!.focus(); } }}>
      <input ref={input} value={note} maxLength={80} placeholder={waiting?.title ?? ask} title={[...(note || waiting?.title || '')].length > 11 ? note || waiting?.title : undefined} aria-label={ask} role="combobox" aria-expanded={list.length > 0} aria-controls={id} aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined} aria-autocomplete="list" spellCheck={false} autoComplete="off"
        onChange={(e) => { focus.set({ note: e.target.value }); setOpen(true); }} onFocus={() => { came.current = true; setOpen(true); }} onClick={(e) => { setOpen(true); if (came.current && e.currentTarget.selectionStart === e.currentTarget.selectionEnd) e.currentTarget.select(); came.current = false; }} onBlur={() => setOpen(false)} onKeyDown={key} />
      {item && item.id !== told && <Dots did={item.did} want={item.want} />}
      {list.length > 0 && <ul id={id} role="listbox" aria-label="要做的和写过的">
        {todo.map((i, n) => <li key={i.id} {...option(n)} className={cx(on(n))}><span className="clip">{i.title}</span><Dots did={i.did} want={i.want} />{i.time && <time className="num">{i.time}</time>}</li>)}
        {past.map((t, k) => <li key={t} {...option(todo.length + k)} className={cx(on(todo.length + k), !k && todo.length > 0 && 'past')}><span className="clip">{t}</span></li>)}
      </ul>}
    </div>
  );
}
