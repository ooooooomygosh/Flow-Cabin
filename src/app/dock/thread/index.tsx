// The song as a line inside the glass, and who travels on it. Fills the box it is put in. What it looks like is in line.ts and, for each room, in hands.ts.
import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { current, player, seek } from '../../../player/index.ts';
import { mmss } from '../../../lib/format.ts';
import { createLine, type Line } from './line.ts';
import './thread.css';

const length = () => player.get().duration || current()?.duration || 0, clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export function Thread({ open, onDrag }: { /** The hand is on the glass: the line can be taken hold of. */ open: boolean; /** 0 … 1 while it is dragged, once for every second it passes, null after. */ onDrag?: (at: number | null) => void }) {
  const box = useRef<HTMLDivElement>(null), still = useRef<HTMLCanvasElement>(null), live = useRef<HTMLCanvasElement>(null), hold = useRef<HTMLDivElement>(null), tip = useRef<HTMLElement>(null), line = useRef<Line | null>(null), told = useRef(-1);
  /** What a screen reader hears: written straight to the page, once a second. */
  const tell = (at?: number) => { const e = hold.current; if (!e) return; const len = length(), t = Math.floor(at == null ? player.get().time : at * len), k = `${t}/${Math.round(len)}`; if (e.dataset.told === k) return; e.dataset.told = k; e.ariaValueMax = String(Math.round(len)); e.ariaValueNow = String(t); e.ariaValueText = len ? `${mmss(t)}，共 ${mmss(len)}` : '还没有歌'; };
  useEffect(() => {
    let text = ''; const l = line.current = createLine(box.current!, still.current!, live.current!, (x, y, share) => { const e = tip.current!, len = length(), s = len ? mmss(share * len) : ''; if (s !== text) e.textContent = text = s; e.style.transform = `translate3d(${x.toFixed(1)}px, ${(y - 12).toFixed(1)}px, 0) translateX(-50%)`; });
    tell(); const off = player.subscribe(() => { if (!('held' in hold.current!.dataset)) tell(); }); return () => { off(); l.free(); line.current = null; };
  }, []);
  useEffect(() => { if (!open) line.current?.finger(null); }, [open]);

  const held = () => 'held' in hold.current!.dataset, pull = (e: PointerEvent) => { const r = hold.current!.getBoundingClientRect(), at = line.current!.hold(e.clientX, clamp(e.clientY - r.top - r.height / 2, -6, 8)), s = Math.floor(at * length()); tell(at); if (s !== told.current) { told.current = s; onDrag?.(at); } };
  const grip = (e: PointerEvent) => { if (e.button || !length()) return; e.currentTarget.setPointerCapture(e.pointerId); hold.current!.dataset.held = ''; told.current = -1; pull(e); };
  const drop = (go: boolean) => { if (!held()) return; delete hold.current!.dataset.held; const at = line.current!.hold(null, 0, go); if (go) seek(at * length()); onDrag?.(null); };
  const key = (e: KeyboardEvent) => { const d = ({ ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 30, PageDown: -30, Home: -Infinity, End: Infinity } as Record<string, number>)[e.key]; if (!d || !length()) return; e.preventDefault(); e.stopPropagation(); seek(clamp(player.get().time + d, 0, length() - (e.key === 'End' ? 1 : 0))); /* its last second: the end itself would be the next song */ };
  return <div ref={box} className="thread" inert={!open}>
    <canvas ref={still} aria-hidden="true" /><canvas ref={live} aria-hidden="true" />
    <div ref={hold} className="hold" role="slider" tabIndex={0} aria-label="播放进度" aria-valuemin={0} aria-valuemax={0} aria-valuenow={0} onKeyDown={key} onPointerDown={grip} onPointerMove={(e) => { line.current?.finger(e.clientX); if (held()) pull(e); }} onPointerUp={() => drop(true)} onPointerCancel={() => drop(false)} onLostPointerCapture={() => drop(false)} onPointerLeave={() => line.current?.finger(null)} />
    <em ref={tip} className="num" aria-hidden="true" />
  </div>;
}
