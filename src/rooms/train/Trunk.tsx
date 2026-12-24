// The lid of the suitcase, lined with cloth: every ticket ever punched stands in its pockets, the newest in front.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { theStage } from '../../scene/look.ts';
import { Pin } from '../../scene/pin.tsx';
import { minutes } from '../../lib/format.ts';
import { Icon, cx } from '../../ui/index.tsx';
import { lineOf } from './lines.ts';
import { book, cab } from './ride.ts';
import { totalMinutes, type Ticket } from './tickets.ts';
import { TicketPaper } from './Ticket.tsx';

const ROWS = 3, EACH = 8, PAGE = ROWS * EACH;
const WEEK = '日一二三四五六', day = (t: number) => { const d = new Date(t), y = d.getFullYear(); return `${y === new Date().getFullYear() ? '' : `${y} 年 `}${d.getMonth() + 1} 月 ${d.getDate()} 日，星期${WEEK[d.getDay()]}`; };

export function Trunk() {
  const all = book.use((b) => b.tickets), [page, setPage] = useState(0), [on, setOn] = useState<Ticket | null>(all[0] ?? null), pages = Math.max(1, Math.ceil(all.length / PAGE)), p = Math.min(page, pages - 1), here = all.slice(p * PAGE, (p + 1) * PAGE), box = useRef<HTMLDivElement>(null), wheel = useRef(0);
  const turn = (d: number) => { const n = Math.max(0, Math.min(pages - 1, p + d)); if (n !== p) { setPage(n); setOn(all[n * PAGE]); } };
  useEffect(() => {
    const close = () => cab.set({ open: false }), key = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    const down = (e: PointerEvent) => { const t = e.target as Element; if (box.current?.contains(t) || (t instanceof HTMLCanvasElement && theStage()?.pick(e.clientX, e.clientY) === 'trunk')) return; close(); };
    addEventListener('keydown', key, true); addEventListener('pointerdown', down, true); box.current?.querySelector<HTMLElement>('[data-n="0"]')?.focus({ preventScroll: true }); return () => { removeEventListener('keydown', key, true); removeEventListener('pointerdown', down, true); };
  }, []);
  const key = (e: KeyboardEvent) => {
    const i = here.findIndex((t) => t === on), d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: EACH, ArrowUp: -EACH }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const n = Math.max(0, Math.min(here.length - 1, i + d));
    box.current?.querySelector<HTMLElement>(`[data-n="${n}"]`)?.focus();
  };
  return (
    <Pin box={[404, 134, 716, 414]} className="trunk"><div ref={box} className="lid" onKeyDown={key} onWheel={(e) => { const now = performance.now(); if (Math.abs(e.deltaY) < 12 || now - wheel.current < 420) return; wheel.current = now; turn(e.deltaY > 0 ? 1 : -1); }}>
      {Array.from({ length: ROWS }, (_, r) => { const row = here.slice(r * EACH, (r + 1) * EACH), step = row.length > 1 ? Math.min(150, 402 / (row.length - 1)) : 0;
        return <div key={`${p} ${r}`} className="pocket">{row.map((t, i) => <button key={t.from} type="button" data-n={r * EACH + i} className={cx('in', on === t && 'on')} tabIndex={r + i ? -1 : 0} style={{ left: 22 + i * step, zIndex: EACH - i, animationDelay: `${(r * 3 + i) * 22}ms` }} aria-label={`${lineOf(t.line).name}，到${t.to}，${t.min} 分钟`} onPointerEnter={() => setOn(t)} onFocus={() => setOn(t)}><TicketPaper t={t} style={{ rotate: `${((t.from / 1000 | 0) % 5 - 2) * .35}deg` }} /></button>)}<div className="band" /></div>; })}
      <footer>
        <p className="clip">{on && <><b>{on.note || `去 ${on.to}`}</b><span>{day(on.from)}</span></>}</p>
        <em className="num">{all.length} 张，坐了 {minutes(totalMinutes(all))}</em>
        {pages > 1 && <><button type="button" className="less" aria-label="新一点的" disabled={p === 0} onClick={() => turn(-1)}><Icon name="chevron" size={24} /></button><button type="button" aria-label="早一点的" disabled={p === pages - 1} onClick={() => turn(1)}><Icon name="chevron" size={24} /></button></>}
      </footer>
    </div></Pin>
  );
}
