// Real HTML on the painting. Everything here sits inside `.pins`, a layer that carries the same scale and offset as the picture.
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { cx } from '../ui/index.tsx';
import './slip.css';
import { mapNow, onMap } from './look.ts';
import type { Box } from '../stage/types.ts';

/** Lies on the painting. `box` is in picture pixels, and so is everything inside: a 20 px letter grows and shrinks with the picture.
 *  `quiet`: leaves with the controls after a while without the mouse. */
export function Pin({ box: [x, y, w, h], children, className, style, quiet }: { box: Box; children?: ReactNode; className?: string; style?: CSSProperties; quiet?: boolean }) {
  return <div className={cx('pin', quiet && 'leaves', className)} style={{ left: x, top: y, width: w, height: h, ...style }}>{children}</div>;
}
/** Stands beside a point of the painting at its natural size, in window pixels, and stays inside the picture area. `wide`: it has a place this wide, on the right of the point; whatever is narrower stands in its middle (`--wide` is there for what fills it). */
export function Card({ at: [x, y], side = 'above', gap = 12, children, className, style, quiet, wide }: { at: [number, number]; side?: 'above' | 'below' | 'left' | 'right'; gap?: number; wide?: () => number; children?: ReactNode; className?: string; style?: CSSProperties; quiet?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!, area = el.closest<HTMLElement>('.pins')!.parentElement!;
    const put = () => { const place = wide?.(), room = `${place}px`; if (place && el.style.getPropertyValue('--wide') !== room) el.style.setProperty('--wide', room); const m = now, w = el.offsetWidth, h = el.offsetHeight, r = area.getBoundingClientRect(), s = getComputedStyle(area), top = parseFloat(s.getPropertyValue('--room-top')) || 0, low = r.height - (parseFloat(s.getPropertyValue('--room-low')) || 0), right = r.width - (parseFloat(s.getPropertyValue('--room-side')) || 0);
      let l = m.ox + x * m.k, t = m.oy + y * m.k; if (side === 'above') { l -= w / 2; t -= h + gap; } else if (side === 'below') { l -= w / 2; t += gap; } else if (side === 'left') { l -= w + gap; t -= h / 2; } else { l += gap; if (place) l = Math.max(12, Math.min(right - place - 12, l)) + (place - w) / 2; t -= h / 2; }
      l = Math.max(12, Math.min(right - w - 12, l)); t = Math.max(top + 12, Math.min(low - h - 12, t)); el.style.transform = `translate(${(l - m.ox) / m.k}px, ${(t - m.oy) / m.k}px) scale(${1 / m.k})`; };
    let now = { k: 1, ox: 0, oy: 0 }; const off = onMap((m) => { now = m; put(); }); now = mapNow(); put(); const size = new ResizeObserver(put); size.observe(el); return () => { off(); size.disconnect(); };
  }, [x, y, side, gap, wide]);
  return <div ref={ref} className={cx('card', quiet && 'leaves', className)} style={style}>{children}</div>;
}
