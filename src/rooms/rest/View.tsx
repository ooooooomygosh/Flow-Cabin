// What lies on the painting of the room by the fire.
import { useEffect, useRef, useState } from 'react';
import { ambience, effect } from '../../ambience/index.ts';
import { scene } from '../../scene/state.ts';
import { shown, theStage } from '../../scene/look.ts';
import { every } from '../../scene/beat.ts';
import { Card, Pin } from '../../scene/pin.tsx';
import { Evenings, Sky, minutesLeft, night, stopDoze } from '../../outside/index.tsx';
import type { Box } from '../../stage/types.ts';
import { burn, lightNow } from './hearth.ts';
import { GLASS, fog } from './glass.ts';
import { lantern } from './lantern.ts';
import { Shelf, Tag, life } from './Shelf.tsx';
import { steam } from '../brew/steam.ts';
import { isCovered, room } from './state.ts';
import './rest.css';

export function View() {
  const open = room.use((s) => s.open), things = shown.use((s) => s.at === 'rest' && !!s.art);
  useEffect(() => (things ? burn() : undefined), [things]); useEffect(() => (things ? lantern() : undefined), [things]);
  useEffect(() => (things ? steam('rest', [{ name: 'pot', at: [1066, 141], size: .46, power: () => life('cafe') * 1.5 }, { name: 'engine', at: [720, 118], size: .7, kind: 'puff', power: () => life('train') * 1.4 }]) : undefined), [things]);
  useEffect(() => () => room.set({ open: null }), []);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key !== 'Escape' || document.querySelector('.menu,.dialog') || e.target instanceof HTMLInputElement) return; e.preventDefault(); e.stopPropagation(); room.set({ open: null }); };
    // a click where nothing is puts the slip away; the things of the room can be used while it lies there
    const down = (e: PointerEvent) => { const st = theStage(); if (st && e.target === st.canvas && !st.pick(e.clientX, e.clientY)) room.set({ open: null }); };
    addEventListener('keydown', key, true); addEventListener('pointerdown', down, true); return () => { removeEventListener('keydown', key, true); removeEventListener('pointerdown', down, true); };
  }, [open]);
  useStroke();
  return (
    <>
      <Glass />
      <Shelf />
      {!open && <Tag />}
      <Doors />
      <Bedtime />
      {open === 'window' && <Card at={[404, 468]} side="right" gap={4} quiet className="slip laid"><Sky /></Card>}
      {open === 'books' && <Card at={[393, 660]} side="above" gap={6} quiet className="slip laid"><Evenings /></Card>}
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
    const f = glass.current = fog(ref.current!, { rain: () => scene.get().rain }), cv = theStage()!.canvas; f.dress(shown.get().style, lightNow()); const off = scene.subscribe(() => f.dress(shown.get().style, lightNow())), clock = every(5000, () => f.dress(shown.get().style, lightNow())), up = requestAnimationFrame(() => setSeen(true));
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

/** The painted things cannot be reached with the Tab key, so each has a door of its own for the keyboard. */
const DOORS: [string, string, Box][] = [['window', '窗外的天气和时辰', [4, 52, 386, 496]], ['holder', '睡前，让火慢慢熄', [104, 508, 74, 90]], ['books', '存下的晚上', [280, 664, 226, 122]], ['tools', '把火盖上', [484, 412, 100, 256]]];
function Doors() {
  ambience.use((s) => s.levels); const until = night.use((s) => s.until), open = room.use((s) => s.open); room.use((s) => s.ash);
  return <>{DOORS.map(([id, name, box]) => { const run = doing[id]?.(); return run && <Pin key={id} box={box} className="still door"><button type="button" aria-label={id === 'holder' && until ? '先不睡' : id === 'tools' && isCovered() ? '把火拨旺' : name} aria-expanded={id === 'window' || id === 'books' ? open === id : undefined} onClick={run} /></Pin>; })}</>;
}
/** Filled by the room (index.tsx): what a thing does right now, if anything. */
export const doing: Record<string, (() => (() => void) | undefined) | undefined> = {};

/** Everything is going out slowly. The slip lies under the candle that started it. */
function Bedtime() {
  const until = night.use((s) => s.until), [, tick] = useState(0);
  useEffect(() => { if (until) return every(5000, () => tick((n) => n + 1)); }, [until]);
  return until && <Card at={[140, 612]} side="below" gap={6} quiet className="slip bedtime"><span className="num">{minutesLeft(until, Date.now())} 分钟后都熄掉</span><button type="button" className="say" onClick={stopDoze}>先不睡</button></Card>;
}
