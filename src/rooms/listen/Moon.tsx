// The moon in the window. While the music has a time to end it wanes, from the full moon that is painted there to a sickle when all falls silent.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { moonPath } from '../../lyrics/moon.ts';
import { player } from '../../player/index.ts';
import { onMap } from '../../scene/look.ts';
import { every } from '../../scene/beat.ts';
import { Pin } from '../../scene/pin.tsx';
import { hourNow, roomLight, scene } from '../../scene/state.ts';
import type { StyleId } from '../../stage/types.ts';
import { bed, gone, left } from './sleep.ts';

/** Painted: middle and radius of the moon, and the sky just beside it and further off. */
type Sky = 'night' | 'dim'; const PAINTED: Record<StyleId, Record<Sky, [x: number, y: number, r: number, near: string, far: string]>> = {
  ink: { night: [1559.6, 47.9, 24.3, '67 85 122', '45 65 104'], dim: [1560.6, 47, 24.6, '44 74 126', '26 49 94'] },
  soft: { night: [1560.6, 49.2, 25.7, '72 77 87', '50 62 80'], dim: [1561.6, 49.9, 26.5, '44 75 120', '27 50 90'] },
};
/** Only painted when it is dark. */
const useSky = (): Sky | null => scene.use((s) => { const l = roomLight(hourNow(s.hour)); return l === 'dim' || l === 'night' ? l : null; });

export function Moon() { const sky = useSky(); useSlow(); return sky && left() != null ? <Wane sky={sky} /> : null; }
/** Looks again every few seconds: nothing else tells that time has passed. */
function useSlow(): void { const [, again] = useState(0); player.use((s) => s.sleep); bed.use((b) => b.record); useEffect(() => every(5000, () => again((n) => n + 1)), []); }

function Wane({ sky }: { sky: Sky }) {
  const style = scene.use((s) => s.style), ref = useRef<HTMLCanvasElement>(null), [x, y, r, near, far] = PAINTED[style][sky], R = r + 26;
  const p = Math.round(gone() * 200) / 200;
  useLayoutEffect(() => {
    const c = ref.current!, draw = (k: number) => {
      const s = k * devicePixelRatio, n = Math.ceil(R * 2 * s); if (c.width !== n) c.width = c.height = n; const g = c.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); if (!p) return; g.setTransform(s, 0, 0, s, n / 2, n / 2);
      const dark = p * .84, halo = g.createRadialGradient(0, 0, r, 0, 0, R); halo.addColorStop(0, `rgb(${far} / ${(.62 * dark).toFixed(3)})`); halo.addColorStop(1, `rgb(${far} / 0)`); g.fillStyle = halo; g.beginPath(); g.arc(0, 0, R, 0, 7); g.arc(0, 0, r, 0, 7, true); g.fill(); // less moon, less light around it
      g.filter = `blur(${(.55 * s).toFixed(2)}px)`; g.fillStyle = `color-mix(in srgb, rgb(${far} / .97) ${Math.round(dark * 100)}%, rgb(${near} / .955))`; g.fill(new Path2D(moonPath(dark, r + .7))); g.filter = 'none';
    };
    let k = 0; const off = onMap((m) => { if (Math.abs(m.k - k) > .02) draw((k = m.k)); }); draw((k = ref.current!.getBoundingClientRect().width / (R * 2) || 1)); return off;
  }, [p, sky, style]); // eslint-disable-line
  return <Pin box={[x - R, y - R, R * 2, R * 2]} className="li-wane still"><canvas ref={ref} aria-hidden="true" /></Pin>;
}
