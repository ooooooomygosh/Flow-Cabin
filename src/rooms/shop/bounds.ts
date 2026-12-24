// The part of the painting that can be seen, in picture pixels. Told again once the picture has come to rest.
import { useLayoutEffect, useState, type RefObject } from 'react';
import { mapNow, onMap } from '../../scene/look.ts';

export interface Bounds { left: number; right: number; low: number; k: number }
export function useBounds(ref: RefObject<HTMLElement | null>): Bounds | null {
  const [b, set] = useState<Bounds | null>(null);
  useLayoutEffect(() => {
    const area = ref.current!.closest<HTMLElement>('.pins')!.parentElement!; let t: ReturnType<typeof setTimeout> | undefined;
    const read = () => { const m = mapNow(); if (!(m.k > 0 && Number.isFinite(m.k))) return; /* the picture has no size yet; it says so again when it has */ const s = getComputedStyle(area), v = (n: string) => parseFloat(s.getPropertyValue(n)) || 0, r = Math.round; const n = { left: r(-m.ox / m.k), right: r((area.clientWidth - v('--room-side') - m.ox) / m.k), low: r((area.clientHeight - v('--room-low') - m.oy) / m.k), k: r(m.k * 1000) / 1000 }; set((o) => (o && o.left === n.left && o.right === n.right && o.low === n.low && o.k === n.k ? o : n)); };
    read(); const off = onMap(() => { clearTimeout(t); t = setTimeout(read, 90); }); return () => { off(); clearTimeout(t); };
  }, [ref]);
  return b;
}
