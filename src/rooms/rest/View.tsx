// What lies on the painting of the room by the fire.
import { useEffect, useRef, useState } from 'react';
import { effect } from '../../ambience/index.ts';
import { scene } from '../../scene/state.ts';
import { shown, theStage } from '../../scene/look.ts';
import { every } from '../../scene/beat.ts';
import { Pin } from '../../scene/pin.tsx';
import { burn, lightNow } from './hearth.ts';
import { GLASS, fog } from './glass.ts';
import { lantern } from './lantern.ts';
import { Shelf, life } from './Shelf.tsx';
import { steam } from '../brew/steam.ts';
import './rest.css';

export function View() {
  const things = shown.use((s) => s.at === 'rest' && !!s.art);
  useEffect(() => (things ? burn() : undefined), [things]); useEffect(() => (things ? lantern() : undefined), [things]);
  useEffect(() => (things ? steam('rest', [{ name: 'pot', at: [1066, 141], size: .46, power: () => life('cafe') * 1.5 }, { name: 'engine', at: [720, 118], size: .7, kind: 'puff', power: () => life('train') * 1.4 }]) : undefined), [things]);
  useStroke();
  return (
    <>
      <Glass />
      <Shelf />
    </>
  );
}

/** Breath on the window while it rains. The picture keeps the clicks; a hand that moves over the glass wipes it. */
function Glass() {
  const rain = scene.use((s) => s.rain), [there, setThere] = useState(rain > 0);
  useEffect(() => { if (rain > 0) { setThere(true); return; } const t = setTimeout(() => setThere(false), 5000); return () => clearTimeout(t); }, [rain > 0]); // eslint-disable-line
  return there ? <Pane rain={rain} /> : null;
}
function Pane({ rain }: { rain: number }) {
  const ref = useRef<HTMLCanvasElement>(null), glass = useRef<ReturnType<typeof fog> | null>(null), style = shown.use((s) => s.style), [seen, setSeen] = useState(false);
  useEffect(() => {
    const f = glass.current = fog(ref.current!, { rain: () => scene.get().rain }), cv = theStage()?.canvas ?? ref.current!; f.dress(shown.get().style, lightNow()); const off = scene.subscribe(() => f.dress(shown.get().style, lightNow())), clock = every(5000, () => f.dress(shown.get().style, lightNow())), up = requestAnimationFrame(() => setSeen(true));
    let from: [number, number] | null = null, wiped = false;
    const down = (e: PointerEvent) => { if (e.button || theStage()?.pick(e.clientX, e.clientY) !== 'window') return; from = [e.clientX, e.clientY]; wiped = false; };
    const move = (e: PointerEvent) => { if (!from) return; if (!wiped) { if (Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 6) return; wiped = true; cv.setPointerCapture(e.pointerId); f.touch(...from); } f.touch(e.clientX, e.clientY); };
    const lift = () => { if (from && wiped) f.lift(); from = null; };
    const click = (e: MouseEvent) => { if (wiped) { e.stopPropagation(); wiped = false; } }; // that was a hand on the glass, not a click on the window
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', lift); cv.addEventListener('pointercancel', lift); cv.addEventListener('click', click);
    return () => { f.stop(); off(); clock(); cancelAnimationFrame(up); cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', lift); cv.removeEventListener('pointercancel', lift); cv.removeEventListener('click', click); };
  }, []);
  useEffect(() => glass.current?.dress(style, lightNow()), [style]);
  return <Pin box={[...GLASS]} className="still glass"><canvas ref={ref} style={{ opacity: seen && rain > 0 ? Math.min(1, .5 + rain * .7) : 0 }} /></Pin>;
}

/** The cat likes a hand that goes to and fro. One click does it as well. */
function useStroke() {
  useEffect(() => {
    const cv = theStage()?.canvas; if (!cv) return; let way = 0, at = 0, x = 0, y = 0, purred = -1e5;
    const move = (e: PointerEvent) => { const now = performance.now(), st = theStage(); if (!st || st.pick(e.clientX, e.clientY) !== 'cat') { way = 0; at = 0; return; } if (now - at > 500) way = 0; else way += Math.hypot(e.clientX - x, e.clientY - y); at = now; x = e.clientX; y = e.clientY; if (way > 420) { way = 0; st.strokeCat(); if (now - purred > 5200) { purred = now; effect('purr', .8); } } };
    cv.addEventListener('pointermove', move); return () => cv.removeEventListener('pointermove', move);
  }, []);
}
