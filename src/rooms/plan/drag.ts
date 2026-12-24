// An item is taken off the sheet as a slip of paper: put it between two others, or on a day of the week.
// Rows make room with transforms, the slip follows the pointer by hand. React hears only when the place changes.
import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { mapNow } from '../../scene/look.ts';

export interface Held { id: string; /** Height of its row in picture pixels. */ h: number; /** Place among the others. */ to: number; from: number; /** Day of the strip under the pointer. */ day: number | null }
interface Options { sheet: RefObject<HTMLElement | null>; list: RefObject<HTMLElement | null>; slip: RefObject<HTMLElement | null>; ids: string[]; onOrder(id: string, before: string | null): void; onDay(id: string, day: number): void; onLeaf(d: 1 | -1): void }
export interface Carry { held: Held | null; start(e: ReactPointerEvent, id: string): void; style(i: number): CSSProperties | undefined }

export function useCarry(o: Options): Carry {
  const [held, setHeld] = useState<Held | null>(null), opt = useRef(o); opt.current = o;
  const start = (e: ReactPointerEvent, id: string) => {
    if (e.button || (e.target as Element).closest('input,.pl-count')) return; const sx = e.clientX, sy = e.clientY, list = opt.current.list.current!, from = opt.current.ids.indexOf(id);
    let live = false, px = sx, py = sy, raf = 0, now: Held | null = null, flip: ReturnType<typeof setTimeout> | undefined, over: Element | null = null, rows: { top: number; h: number }[] = [], days: DOMRect[] = [], leaves: { el: Element; r: DOMRect; d: 1 | -1 }[] = [], frame = { x: 0, y: 0 }, listTop = 0, grab = 0;
    const lift = () => {
      live = true; document.body.classList.add('pl-grabbing'); const k = mapNow().k, host = opt.current.sheet.current!, r = host.getBoundingClientRect(); frame = { x: r.left, y: r.top }; listTop = (list.getBoundingClientRect().top - r.top) / k;
      rows = [...list.children].map((c) => ({ top: (c as HTMLElement).offsetTop, h: (c as HTMLElement).offsetHeight })); days = [...host.querySelectorAll('[data-day]')].map((d) => d.getBoundingClientRect()); leaves = [...host.querySelectorAll<HTMLElement>('[data-leaf]')].map((el) => ({ el, r: el.getBoundingClientRect(), d: el.dataset.leaf === '1' ? 1 : -1 }));
      const box = list.children[from].getBoundingClientRect(); grab = (sy - box.top) / k; now = { id, h: rows[from].h, from, to: from, day: null }; setHeld(now); raf = requestAnimationFrame(creep);
    };
    const place = () => {
      if (!now) return; const k = mapNow().k, x = (px - sx) / k, slip = opt.current.slip.current, y = (py - frame.y) / k - grab; if (slip) slip.style.transform = `translate(${x}px, ${y}px) rotate(-.6deg)`;
      const day = days.findIndex((r) => px > r.left && px < r.right && py > r.top - 10 && py < r.bottom + 8), mid = y - listTop + list.scrollTop + now.h / 2; let to = 0; rows.forEach((r, i) => { if (i !== from && r.top - (i > from ? now!.h : 0) + r.h / 2 + now!.h / 2 < mid) to++; }); if (day >= 0) to = from;
      if (to !== now.to || (day >= 0 ? day : null) !== now.day) { now = { ...now, to, day: day >= 0 ? day : null }; setHeld(now); }
      const edge = leaves.find(({ r }) => px > r.left - 4 && px < r.right + 4 && py > r.top - 8 && py < r.bottom + 8); if ((edge?.el ?? null) !== over) { over = edge?.el ?? null; clearInterval(flip); if (edge) flip = setInterval(() => opt.current.onLeaf(edge.d), 650); }
    };
    const creep = () => { raf = requestAnimationFrame(creep); if (list.scrollHeight <= list.clientHeight + 1) return; const b = list.getBoundingClientRect(), v = px > b.right ? 0 : py < b.top + 30 && py > b.top - 40 ? py - b.top - 30 : py > b.bottom - 30 ? Math.min(40, py - b.bottom + 30) : 0; if (v) { const was = list.scrollTop; list.scrollTop += v * .2; if (list.scrollTop !== was) place(); } };
    const move = (m: PointerEvent) => { px = m.clientX; py = m.clientY; if (!live) { if (Math.hypot(px - sx, py - sy) < 5) return; lift(); } m.preventDefault(); requestAnimationFrame(place); };
    const end = (keep: boolean) => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('keydown', key, true); cancelAnimationFrame(raf); clearInterval(flip); if (!live || !now) return; document.body.classList.remove('pl-grabbing');
      const swallow = (c: MouseEvent) => { c.stopPropagation(); c.preventDefault(); }; addEventListener('click', swallow, { capture: true, once: true }); setTimeout(() => removeEventListener('click', swallow, true), 60); // letting go is not a click
      const { to, day } = now, others = opt.current.ids.filter((i) => i !== id), done = () => { setHeld(null); if (!keep) return; if (day != null) opt.current.onDay(id, day); else if (to !== from) opt.current.onOrder(id, others[to] ?? null); }, slip = opt.current.slip.current, k = mapNow().k; now = null;
      if (day != null && keep) { const r = days[day]; const a = slip?.animate([{ opacity: 1 }, { opacity: 0, transform: `translate(${(r.left + r.width / 2 - frame.x) / k - 120}px, ${(r.top - frame.y) / k}px) scale(.3)` }], { duration: 180, easing: 'cubic-bezier(.4, 0, .8, .4)', fill: 'forwards' }); if (a) a.onfinish = done; else done(); return; }
      let y = 0; const at = keep ? to : from; rows.forEach((r, i) => { if (i !== from && (i > from ? i - 1 : i) < at) y += r.h; }); const top = listTop - list.scrollTop, a = slip?.animate([{ transform: `translate(0px, ${top + y}px)` }], { duration: 160, easing: 'cubic-bezier(.22, .8, .24, 1)', fill: 'forwards' }); if (a) a.onfinish = done; else done();
    };
    const up = () => end(true), cancel = () => end(false), key = (k: KeyboardEvent) => { if (k.key === 'Escape' && live) { k.stopPropagation(); k.preventDefault(); end(false); } };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('keydown', key, true);
  };
  const style = (i: number): CSSProperties | undefined => { if (!held || i === held.from) return undefined; const n = i > held.from ? i - 1 : i, y = i > held.from && n < held.to ? -held.h : i < held.from && n >= held.to ? held.h : 0; return { transform: y ? `translateY(${y}px)` : undefined, transition: 'transform 200ms var(--ease)' }; };
  return { held, start, style };
}
