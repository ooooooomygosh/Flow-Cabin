// A slip that was taken out is put away again: by a click beside it, by Escape, or when the controls leave.
import { useEffect, useRef, type RefObject } from 'react';
import { nav } from '../../app/nav.ts';

/** The slip the present click has just put away. What brought it out by a click must not bring it back with the same one. */
let shut: unknown = null; const forget = () => setTimeout(() => { shut = null; });
export const justShut = (what: unknown): boolean => shut === what;

export function useAway(open: boolean, parts: RefObject<HTMLElement | null>[], close: () => void, what?: unknown): void {
  const now = useRef({ parts, close, what }); now.current = { parts, close, what };
  useEffect(() => {
    if (!open) return; const back = document.activeElement as HTMLElement | null;
    const point = (e: PointerEvent) => { const at = e.target as Element; if (at.closest?.('.dialog, .menu, .toast') || now.current.parts.some((p) => p.current?.contains(at))) return; shut = now.current.what; addEventListener('click', forget, { once: true }); addEventListener('pointercancel', forget, { once: true }); now.current.close(); };
    const key = (e: KeyboardEvent) => { if (e.key !== 'Escape' || document.querySelector('.dialog, .menu')) return; e.preventDefault(); e.stopPropagation(); now.current.close(); back?.focus?.(); };
    const off = nav.subscribe((s) => { if (s.idle) now.current.close(); }); addEventListener('pointerdown', point, true); addEventListener('keydown', key, true);
    return () => { off(); removeEventListener('pointerdown', point, true); removeEventListener('keydown', key, true); };
  }, [open]);
}
