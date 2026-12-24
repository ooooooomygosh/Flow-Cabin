// Drag to change the order of a list or a grid. The picked-up item follows the pointer, the others make room; only transforms move.
import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { useBox } from './kit.tsx';
import { placeAt, topAt } from './rows.ts';

interface Options { host: RefObject<HTMLElement | null>; count: number; cols: number; /** Distance between neighbours. */ dx: number; dy: number; /** In one column: where each row begins, when they are not all alike. */ tops?: number[]; /** Items before this one stay where they are. */ first?: number; /** Names of the items: a list may change while one of them is in the hand. */ keys?: string[]; onMove: (from: number, to: number) => void }
export interface Reorder { from: number | null; to: number | null; start: (e: ReactPointerEvent, i: number) => void; style: (i: number) => CSSProperties | undefined }

/** Items need `data-i`. The dragged one must stay mounted: draw `from` even when it leaves the window. */
export function useReorder(o: Options): Reorder {
  const [d, setD] = useState<{ from: number; to: number } | null>(null), box = useBox(), opt = useRef(o), land = useRef<{ to: number; x: number; y: number; /** In a list of uneven rows: where it was let go, from the top of the list. */ top: number } | null>(null), follow = useRef<(() => unknown) | null>(null); opt.current = o;
  const item = (i: number) => opt.current.host.current?.querySelector<HTMLElement>(`[data-i="${i}"]`) ?? null;
  useLayoutEffect(() => { follow.current?.(); });
  useLayoutEffect(() => { // after the drop the item glides the last few pixels
    if (d || !land.current) return; const { to, x, top } = land.current, { tops } = opt.current, y = tops ? top - tops[to] : land.current.y; land.current = null; item(to)?.animate([{ transform: `translate(${x}px, ${y}px)`, zIndex: 3 }, { transform: 'none', zIndex: 3 }], { duration: 170, easing: 'cubic-bezier(.22,.8,.24,1)' });
  });
  const start = (e: ReactPointerEvent, i: number) => {
    if (e.button || i < (opt.current.first ?? 0)) return;
    const sx = e.clientX, sy = e.clientY, scroller = box, top0 = scroller?.scrollTop ?? 0; let px = sx, py = sy, live = false, to = i, raf = 0;
    const pos = (n: number) => { const c = opt.current.cols, { tops } = opt.current; if (tops) return { x: 0, y: topAt(tops, i, n) }; return { x: (n % c) * opt.current.dx, y: Math.floor(n / c) * opt.current.dy }; }, name = opt.current.keys?.[i], home = pos(i);
    const place = () => {
      const was = i; if (name != null) i = opt.current.keys!.indexOf(name); if (i < 0) { end(false); return null; } // the next song may have begun: what is held stands somewhere else now, or nowhere
      const { cols, dx, dy, count, first = 0 } = opt.current, p = pos(i), x = px - sx + home.x - p.x, y = py - sy + ((scroller?.scrollTop ?? 0) - top0) + home.y - p.y, el = item(i); if (el) el.style.transform = `translate(${x}px, ${y}px)`;
      const { tops } = opt.current, c = Math.max(0, Math.min(cols - 1, Math.round((p.x + x) / dx))), r = Math.max(0, Math.round((p.y + y) / dy)), n = tops ? placeAt(tops, i, p.y + y, first) : Math.max(first, Math.min(count - 1, r * cols + c)); if (n !== to || i !== was) { to = n; setD({ from: i, to }); }
      return { x, y };
    };
    const creep = () => { raf = requestAnimationFrame(creep); if (!scroller) return; const b = scroller.getBoundingClientRect(), v = py < b.top + 56 ? py - b.top - 56 : py > b.bottom - 56 ? py - b.bottom + 56 : 0; if (v) { const was = scroller.scrollTop; scroller.scrollTop += Math.max(-14, Math.min(14, v * .28)); if (scroller.scrollTop !== was) place(); } };
    const move = (m: PointerEvent) => { px = m.clientX; py = m.clientY; if (!live) { if (Math.hypot(px - sx, py - sy) < 5) return; live = true; follow.current = place; document.body.classList.add('lib-grabbing'); setD({ from: i, to: i }); raf = requestAnimationFrame(creep); } m.preventDefault(); place(); };
    const end = (keep: boolean) => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('keydown', key, true); cancelAnimationFrame(raf); follow.current = null; if (!live) return;
      live = false; document.body.classList.remove('lib-grabbing'); const at = i < 0 ? null : place(), el = item(i); if (!at) { setD(null); return; } if (el) el.style.transform = ''; if (!keep) to = i; const a = pos(i), b = pos(to); land.current = { to, x: at.x + a.x - b.x, y: at.y + a.y - b.y, top: at.y + a.y };
      const swallow = (c: MouseEvent) => { c.stopPropagation(); c.preventDefault(); }; addEventListener('click', swallow, { capture: true, once: true }); setTimeout(() => removeEventListener('click', swallow, true), 60); // the release is not a click
      if (to !== i) opt.current.onMove(i, to); setD(null);
    };
    const up = () => end(true), cancel = () => end(false), key = (k: KeyboardEvent) => { if (k.key === 'Escape' && live) { k.stopPropagation(); k.preventDefault(); end(false); } };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('keydown', key, true);
  };
  const style = (i: number): CSSProperties | undefined => {
    if (!d) return undefined; if (i === d.from) return { zIndex: 3 };
    const n = i > d.from && i <= d.to ? i - 1 : i < d.from && i >= d.to ? i + 1 : i; if (n === i) return { transition: 'transform 200ms var(--ease)' };
    if (o.tops) { const h = o.tops[d.from + 1] - o.tops[d.from]; return { transform: `translateY(${n < i ? -h : h}px)`, transition: 'transform 200ms var(--ease)' }; }
    const c = o.cols; return { transform: `translate(${((n % c) - (i % c)) * o.dx}px, ${(Math.floor(n / c) - Math.floor(i / c)) * o.dy}px)`, transition: 'transform 200ms var(--ease)' };
  };
  return { from: d?.from ?? null, to: d?.to ?? null, start, style };
}
