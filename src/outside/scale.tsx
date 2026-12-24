// How much of something there is, as a row of small pen strokes: slanted lines for rain, flakes for snow, a track that is laid for the train.
import { useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, type WheelEvent } from 'react';
import type { SoundId } from '../ambience/index.ts';
import { cx } from '../ui/index.tsx';

export type Mark = SoundId | 'snow' | 'loud';
const W = 12, H = 16, clamp = (v: number) => Math.max(0, Math.min(1, v));
/** One stroke in a cell of 12 × 16. `t` runs from 0 at the first to 1 at the last: they grow. */
const DRAW: Partial<Record<Mark, (t: number) => ReactNode>> = {
  rain: (t) => { const h = 2.4 + t * 3.8; return <path d={`M${6 + h * .3} ${8 - h}L${6 - h * .3} ${8 + h}`} />; },
  snow: (t) => <circle cx="6" cy="8" r={1.1 + t * 2.1} className="full" />,
  wind: (t) => { const a = 1 + t * 5; return <path d={`M.8 8c1.700 ${-a} 3.500 ${-a} 5.200 0s3.500 ${a} 5.200 0`} />; },
  waves: (t) => { const a = 2 + t * 5; return <path d={`M.4 ${9.5 + t}c2.200 0 3.200 ${-a * .5} 5.600 ${-a}c.300 ${a * .7} 2.600 ${a} 5.600 ${a}`} />; },
  train: () => <path d="M0 5.200h12M0 10.800h12M6 3v10" />,
  birds: (t) => { const a = 4 + t * 3.500; return <path d={`M${2 - t * .8} 9.500q${2 + t * .4} ${-a} ${4 + t * .8} 0q${2 + t * .4} ${-a} ${4 + t * .8} 0`} />; },
  crickets: (t) => { const r = 1.6 + t * 2.2; return <path d={[90, 30, 150].map((d) => { const x = Math.cos(d * Math.PI / 180) * r, y = Math.sin(d * Math.PI / 180) * r; return `M${6 - x} ${8 - y}L${6 + x} ${8 + y}`; }).join('')} />; },
  cafe: (t) => { const k = .72 + t * .4; return <g transform={`translate(6 8) rotate(28) scale(${k})`}><ellipse rx="3" ry="4.400" /><path d="M0-4.200c-1.300 1.700 1.300 3.200 0 4.200s1.300 2.700 0 4.200" /></g>; },
  fire: (t) => { const k = .55 + t * .62; return <path className="full" transform={`translate(${6 - 6 * k} ${13.5 - 13.5 * k}) scale(${k})`} d="M6.300 1.500c.300 2.900 3.500 4.300 3.500 8a3.800 3.800 0 0 1-7.600 0c0-1.500.700-2.500 1.500-3.200.1 1 .5 1.600 1 1.800C4.500 5.800 5.200 3.300 6.300 1.500Z" />; },
  loud: (t) => { const h = 2 + t * 4.500; return <path d={`M6 ${8 - h}V${8 + h}`} />; },
};
/** The row alone, to be looked at. */
export function Marks({ kind, value, n = 10 }: { kind: Mark; value: number; n?: number }) {
  const draw = DRAW[kind] ?? DRAW.loud!;
  return <svg className="marks" viewBox={`0 0 ${n * W} ${H}`} width={n * W} height={H} aria-hidden="true">{Array.from({ length: n }, (_, i) => <g key={i} transform={`translate(${i * W} 0)`} style={{ opacity: .2 + .8 * clamp(value * n - i) }}>{draw(i / (n - 1))}</g>)}</svg>;
}
/** The row to be drawn across with the pointer or the arrows. */
export function Scale({ kind, value, onChange, label, n = 10 }: { kind: Mark; value: number; onChange: (v: number) => void; label: string; n?: number }) {
  const ref = useRef<HTMLDivElement>(null), [drag, setDrag] = useState(false);
  const at = (e: PointerEvent) => { const r = ref.current!.getBoundingClientRect(), v = (e.clientX - r.left) / r.width; onChange(v < .4 / n ? 0 : clamp(Math.ceil(v * n * 2) / (n * 2))); };
  const key = (e: KeyboardEvent) => { const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); onChange(clamp(value + d / n)); };
  return (
    <div ref={ref} className={cx('scale', drag && 'drag')} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-valuetext={value > 0 ? `${Math.round(value * 100)}` : '关着'} onKeyDown={key}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); setDrag(true); at(e); }} onPointerMove={(e) => { if (drag) at(e); }} onPointerUp={() => setDrag(false)} onPointerCancel={() => setDrag(false)}>
      <Marks kind={kind} value={value} n={n} />
    </div>
  );
}

/** For a painted thing that is its own knob: a click switches, up and down or the wheel say how much. Spread the result on the element. */
export function useKnob({ value, set, click, side }: { value: () => number; set: (v: number) => void; click: () => void; /** Left and right, for the keyboard. */ side?: (d: 1 | -1) => void }) {
  const hold = useRef<{ y: number; v: number; moved: boolean } | null>(null), roll = useRef({ v: 0, at: 0 });
  return {
    onMouseDown: (e: MouseEvent) => e.preventDefault(), // the pointer never takes the keyboard's place, and nothing stays focused behind
    onPointerDown: (e: PointerEvent) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); hold.current = { y: e.clientY, v: value(), moved: false }; },
    onPointerMove: (e: PointerEvent) => { const h = hold.current; if (!h) return; if (!h.moved) { if (Math.abs(e.clientY - h.y) < 5) return; h.moved = true; h.y = e.clientY; } set(clamp(h.v + (h.y - e.clientY) / 140)); },
    onPointerUp: () => { const h = hold.current; hold.current = null; if (h && !h.moved) click(); },
    onPointerCancel: () => { hold.current = null; },
    onWheel: (e: WheelEvent) => { const r = roll.current, now = performance.now(); if (now - r.at > 400) r.v = value(); r.at = now; const step = e.deltaMode ? e.deltaY * 33 : e.deltaY; if (!step) return; r.v = clamp(r.v - Math.max(-120, Math.min(120, step)) / 1400); set(r.v); },
    onKeyDown: (e: KeyboardEvent) => {
      const d = e.key === 'ArrowUp' ? .1 : e.key === 'ArrowDown' ? -.1 : 0, s = side && (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0);
      if (d) set(clamp(value() + d)); else if (s) side!(s); else if (e.key === 'Enter' || e.key === ' ') click(); else return; e.preventDefault(); e.stopPropagation();
    },
  };
}
