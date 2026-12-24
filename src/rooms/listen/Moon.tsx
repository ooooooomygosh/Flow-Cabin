// The moon in the window: pointed at it says how long the music goes on, a click brings the slip for it.
// While a time is set it wanes, from the full moon that is painted there to a sickle when the music stops.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createStore } from '../../lib/store.ts';
import { moonPath } from '../../lyrics/moon.ts';
import { player } from '../../player/index.ts';
import { onMap } from '../../scene/look.ts';
import { every } from '../../scene/beat.ts';
import { Card, Pin } from '../../scene/pin.tsx';
import { hourNow, lightAt, scene } from '../../scene/state.ts';
import type { StyleId } from '../../stage/types.ts';
import { useAway } from './away.ts';
import { SleepWords } from './Sleep.tsx';
import { bed, bedSays, gone } from './sleep.ts';

export const moon = createStore<{ open: boolean }>({ open: false });
const close = () => moon.set({ open: false });
/** The pane it hangs in, in picture pixels. */
const PANE = [1512, 0, 110, 156] as const;
/** Painted: middle and radius of the moon, and the sky just beside it and further off. */
type Sky = 'night' | 'dim'; const PAINTED: Record<StyleId, Record<Sky, [x: number, y: number, r: number, near: string, far: string]>> = {
  ink: { night: [1559.6, 47.9, 24.3, '67 85 122', '45 65 104'], dim: [1560.6, 47, 24.6, '44 74 126', '26 49 94'] },
  soft: { night: [1560.6, 49.2, 25.7, '72 77 87', '50 62 80'], dim: [1561.6, 49.9, 26.5, '44 75 120', '27 50 90'] },
};
/** Only painted when it is dark. */
const useSky = (): Sky | null => scene.use((s) => { const l = lightAt(hourNow(s.hour)); return l !== 'day' && !s.lamp ? 'dim' : l === 'night' ? 'night' : null; });

export function Moon() {
  const { open } = moon.use(), sky = useSky(), pane = useRef<HTMLButtonElement>(null), slip = useRef<HTMLDivElement>(null), [near, setNear] = useState(false);
  useAway(open, [slip, pane], close, moon); useEffect(() => close, []);
  return <>
    {sky && <><Wane sky={sky} /><Pin box={[...PANE]} className="li-pane"><button ref={pane} type="button" aria-label={bedSays()} aria-expanded={open} onPointerEnter={() => setNear(true)} onPointerLeave={() => setNear(false)} onFocus={(e) => setNear(e.currentTarget.matches(':focus-visible'))} onBlur={() => setNear(false)} onClick={() => moon.set({ open: !open })} /></Pin>
      {near && !open && <Says />}</>}
    {open && <Card at={[1512, 104]} side="left" gap={0} quiet className="slip li-slip li-moon"><SleepWords slip={slip} onDone={close} /></Card>}
  </>;
}
function Says() { useSlow(); return <Card at={[1560, 80]} side="below" gap={12} quiet className="li-says">{bedSays()}</Card>; }
/** Looks again every few seconds: nothing else tells that time has passed. */
function useSlow(): void { const [, again] = useState(0); player.use((s) => s.sleep); bed.use((b) => b.record); useEffect(() => every(5000, () => again((n) => n + 1)), []); }

function Wane({ sky }: { sky: Sky }) {
  const style = scene.use((s) => s.style), ref = useRef<HTMLCanvasElement>(null), [x, y, r, near, far] = PAINTED[style][sky], R = r + 26; useSlow();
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
