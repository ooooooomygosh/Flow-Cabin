// A layer over the painting for things one holds in the hand. It lies inside .stage, so its paper takes the light of the room.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../ui/index.tsx';
import { nav } from '../app/nav.ts';
import { sight, type Rect, type Sight } from './place.ts';
import './album.css';

/** Where the picture lies at rest. Changes with the window and the side panel only. */
export function useSight(): Sight {
  const beside = nav.use((s) => !!s.panel), [size, set] = useState<[number, number]>([innerWidth, innerHeight]);
  useEffect(() => { const f = () => set([innerWidth, innerHeight]); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []); return sight(size[0], size[1], beside);
}
export const put = (r: Rect) => ({ left: r.x, top: r.y, width: r.w, height: r.h });
const typing = (t: EventTarget | null): t is HTMLElement => t instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(t.tagName);
/** The layers that are open, the topmost last: only that one hears the keys. */
const open: symbol[] = [];

/** `dim` takes the light off the room behind. A click beside what lies here puts it away, and so does Escape; the arrows call `onStep`. The settings need its room and its keys: while they are open it is not there. */
export function Over({ label, dim, onClose, onStep, children }: { label: string; dim?: boolean; onClose: () => void; onStep?: (d: 1 | -1) => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), does = useRef({ onClose, onStep }), beside = useRef(false), host = document.querySelector('.stage'), away = nav.use((s) => s.view === 'settings'); does.current = { onClose, onStep };
  useEffect(() => {
    if (away) return; const me = Symbol(), back = document.activeElement as HTMLElement | null; open.push(me); box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (open.at(-1) !== me || e.isComposing || document.querySelector('.menu,.dialog')) return; const at = e.target, d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (e.key === 'Escape') { if (typing(at)) at.blur(); else does.current.onClose(); } else if (d && does.current.onStep && !typing(at) && !e.metaKey && !e.ctrlKey && !e.altKey) does.current.onStep(d); else return;
      e.preventDefault(); e.stopPropagation();
    };
    addEventListener('keydown', key, true); return () => { removeEventListener('keydown', key, true); open.splice(open.indexOf(me), 1); if (back?.isConnected) back.focus({ preventScroll: true }); };
  }, [away]);
  return host && !away && createPortal(<div ref={box} className={cx('pin al-over', dim && 'dim')} role="dialog" aria-label={label} tabIndex={-1} onPointerDown={(e) => { beside.current = e.target === e.currentTarget; }} onClick={(e) => { if (beside.current && e.target === e.currentTarget) onClose(); }}>{children}</div>, host);
}

/** Something small grows into something large: the move from the place it was picked up. */
export function useRise(ref: React.RefObject<HTMLElement | null>, from: () => DOMRect | null, on: unknown, ms = 420): void {
  useEffect(() => {
    const el = ref.current, a = from(); if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return; const b = el.getBoundingClientRect(), ease = 'cubic-bezier(.22, .8, .24, 1)';
    if (a?.width) el.animate([{ transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width})` }, { transform: 'none' }], { duration: ms, easing: ease });
    else el.animate([{ transform: 'translateY(16px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: ease });
  }, [on]); // eslint-disable-line
}
