// The dial: a record whose edge is a scale of minutes. One turn is an hour; longer plans wind on to the next groove inwards.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cx } from '../ui/index.tsx';
import { drawBlank, drawGold, drawLight, stage } from '../days/index.tsx';
import { minutes as spoken, mmss } from '../lib/format.ts';
import { LEAST, MOST, clampMinutes } from './machine.ts';
import { focus, stretchFocus, useReading } from './clock.ts';

const TAU = Math.PI * 2, CREAM: [number, number, number] = [226, 214, 190];
/** Radii as parts of half the dial's width: the disc, the inside of its label, and the groove for each hour. */
const DISC = .855, LABEL = .47, LAPS = 4;
const lane = (k: number): [number, number] => { const out = .905 - k * .103; return [out - .078, out]; };
const laneOf = (min: number) => Math.max(0, Math.min(LAPS - 1, Math.ceil(min / 60) - 1));

/** The still parts, drawn once per size. */
function face(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = stage(c, size), h = size / 2, R = h * DISC; if (!g) return c;
  drawBlank(g, R, LABEL, .93);
  for (let m = 0; m < 60; m++) { const a = m / 60 * TAU - Math.PI / 2, big = m % 5 === 0; g.strokeStyle = `rgba(236,226,205,${big ? .7 : .3})`; g.lineWidth = big ? 1.3 : .8; g.beginPath(); g.moveTo(Math.cos(a) * R * .984, Math.sin(a) * R * .984); g.lineTo(Math.cos(a) * R * (big ? .945 : .962), Math.sin(a) * R * (big ? .945 : .962)); g.stroke(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(236,228,212,.5)'; g.font = `700 ${Math.round(size * .034)}px "Cabin Serif", serif`;
  for (let m = 5; m <= 60; m += 5) { const a = m / 60 * TAU - Math.PI / 2; g.fillText(String(m), Math.cos(a) * h * .943, Math.sin(a) * h * .943 + .5); }
  return c;
}
/** Minutes already gone and minutes planned, laid into the hour grooves. */
function drawTime(g: CanvasRenderingContext2D, size: number, base: HTMLCanvasElement, plan: number | null, gone: number, resting: boolean): void {
  const R = size / 2 * DISC, h = size / 2; g.drawImage(base, -h, -h, size, size);
  const lap = (from: number, to: number, draw: (r0: number, r1: number, a: number, b: number) => void) => { for (let k = 0; k < LAPS; k++) { const a = Math.max(from, k * 60), b = Math.min(to, (k + 1) * 60); if (b > a) draw(...lane(k), a / 60 - k, b / 60 - k); } };
  if (plan != null) lap(0, plan, (r0, r1, a, b) => { // planned: only outlined
    g.beginPath(); g.arc(0, 0, r1 * R, a * TAU - Math.PI / 2, b * TAU - Math.PI / 2); g.arc(0, 0, r0 * R, b * TAU - Math.PI / 2, a * TAU - Math.PI / 2, true); g.closePath();
    g.fillStyle = resting ? 'rgba(236,226,205,.09)' : 'rgba(223,192,138,.15)'; g.fill(); g.lineWidth = .8; g.strokeStyle = resting ? 'rgba(236,226,205,.3)' : 'rgba(223,192,138,.5)'; g.stroke();
  });
  const upTo = plan == null ? gone : Math.min(gone, plan);
  if (upTo > 0) lap(0, upTo, (r0, r1, a, b) => drawGold(g, R, r0, r1, a, b, resting ? CREAM : undefined));
  if (plan != null && gone > plan) lap(plan, gone, (r0, r1, a, b) => drawGold(g, R, r0, r1, a, b, CREAM)); // over time is cut in silver
  drawLight(g, R, LABEL, .985);
  g.beginPath(); g.arc(0, 0, R * LABEL, 0, TAU); g.fillStyle = '#1b1916'; g.fill(); g.lineWidth = .8; g.strokeStyle = 'rgba(236,226,205,.16)'; g.stroke();
}

/** The serif has no tabular figures, so every character gets a cell of its own and the clock stands still. */
export function Figures({ text }: { text: string }) { return <span className={cx('fp-fig', text.length > 5 && 'long')} aria-hidden="true">{[...text].map((c, i) => <i key={text.length - i} className={cx(c === ':' && 'colon', c === '+' && 'plus')}>{c}</i>)}</span>; }

/** `bare`: something else in sight tells the time, so the needle goes alone. Figures come back while a hand is on the mark. */
export function Dial({ caption, bare }: { caption: string; bare?: boolean }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), base = useRef<{ size: number; c: HTMLCanvasElement } | null>(null);
  const s = focus.use((f) => ({ mode: f.mode, length: f.length, focusMin: f.focusMin, countUp: f.countUp, paused: f.pausedAt != null, startedAt: f.startedAt, every: f.every, round: f.round }));
  const r = useReading(), [size, setSize] = useState(0), [pull, setPull] = useState<number | null>(null), drag = useRef<{ last: number; raw: number } | null>(null), [glide, setGlide] = useState(false);
  const idle = s.mode === 'idle', running = s.mode === 'focus', planned = running ? (s.length == null ? null : s.length / 60) : s.mode === 'break' ? s.length! / 60 : s.countUp ? null : s.focusMin;
  const plan = pull ?? planned, gone = idle ? 0 : r.elapsed / 60;
  const hand = idle ? plan ?? 0 : gone;

  useLayoutEffect(() => { const el = box.current!, see = () => setSize(Math.round(el.clientWidth)); see(); const o = new ResizeObserver(see); o.observe(el); return () => o.disconnect(); }, []);
  useLayoutEffect(() => {
    if (!size || !canvas.current) return; if (base.current?.size !== size) base.current = { size, c: face(size) };
    const g = stage(canvas.current, size); if (g) drawTime(g, size, base.current.c, plan, gone, s.mode === 'break');
  }, [size, plan, gone, s.mode]);
  // The hand swings over when a session starts or ends; while it is pulled it follows at once.
  const first = useRef(true); useEffect(() => { if (first.current) { first.current = false; return; } setGlide(true); const t = setTimeout(() => setGlide(false), 800); return () => clearTimeout(t); }, [s.mode, s.startedAt, s.countUp]);

  const set = (m: number) => { if (running) stretchFocus(m); else focus.set({ focusMin: clampMinutes(m), countUp: false }); };
  const minuteAt = (e: PointerEvent) => { const b = box.current!.getBoundingClientRect(), a = Math.atan2(e.clientX - b.left - b.width / 2, b.top + b.height / 2 - e.clientY); return ((a / TAU * 60) % 60 + 60) % 60; };
  const snap = (raw: number, fine: boolean) => { const v = fine ? Math.round(raw) : Math.round(raw / 5) * 5, low = running ? Math.min(MOST, Math.max(LEAST, (Math.floor(gone / 5) + 1) * 5)) : LEAST; return Math.max(low, Math.min(MOST, v)); };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button || s.mode === 'break' || (running && s.length == null)) return;
    const b = e.currentTarget.getBoundingClientRect(), away = Math.hypot(e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2) / (b.width / 2); if (away < DISC * LABEL || away > 1.02) return;
    const m = minuteAt(e), from = plan ?? 0;
    if (running) { const off = Math.abs((m - from) % 60); if (Math.min(off, 60 - off) > 4) return; } // while running only the mark at the end can be moved
    e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId);
    // A press goes to the nearest place within the hour that is set; holding the hand itself does not move it.
    const lap = Math.max(0, Math.ceil(from / 60) - 1) * 60, near = [m, m + 60, m - 60].map((x) => x + lap).sort((p, q) => Math.abs(p - from) - Math.abs(q - from))[0], raw = Math.abs(near - from) < 3 ? from : (m < 2.5 ? 60 : m) + lap;
    drag.current = { last: m, raw }; setPull(snap(raw, e.shiftKey));
  };
  const move = (e: PointerEvent) => { const d = drag.current; if (!d) return; const m = minuteAt(e); let by = m - d.last; if (by > 30) by -= 60; if (by < -30) by += 60; d.last = m; d.raw = Math.max(0, Math.min(MOST + 4, d.raw + by)); setPull(snap(d.raw, e.shiftKey)); };
  const up = (keep: boolean) => { if (!drag.current) return; drag.current = null; if (keep && pull != null) set(pull); setPull(null); };
  const key = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || s.mode === 'break' || (running && s.length == null)) return;
    const by = e.shiftKey ? 1 : 5, v = planned ?? 0, k = e.key; let n: number;
    if (k === 'ArrowUp' || k === 'ArrowRight') n = Math.floor(v / by) * by + by; else if (k === 'ArrowDown' || k === 'ArrowLeft') n = Math.ceil(v / by) * by - by; else if (k === 'PageUp') n = v + 15; else if (k === 'PageDown') n = v - 15; else if (k === 'Home') n = LEAST; else if (k === 'End') n = MOST; else return;
    e.preventDefault(); e.stopPropagation(); set(Math.max(LEAST, Math.min(MOST, n)));
  };

  const shown = pull != null ? pull * 60 : idle ? (s.countUp ? 0 : s.focusMin * 60) : null, left = r.left;
  const text = shown != null ? mmss(shown) : left == null ? mmss(r.elapsed) : left < 0 ? `+${mmss(-left)}` : mmss(left);
  const over = left != null && left < 0, k = laneOf(Math.max(hand, .01)), mid = (lane(k)[0] + lane(k)[1]) / 2 * DISC, can = s.mode !== 'break' && !(running && s.length == null);
  const words = idle ? (s.countUp ? '正着数' : spoken(plan ?? 0)) : left == null ? `已经 ${spoken(r.elapsed / 60)}` : over ? `多做了 ${spoken(-left / 60)}` : `还有 ${spoken(left / 60)}`;
  return (
    <div ref={box} className={cx('fp-dial', can && 'can', pull != null && 'pull', glide && 'glide', s.paused && 'held', running && 'run')} role="slider" tabIndex={0} aria-label="专注时长" aria-valuemin={LEAST} aria-valuemax={MOST} aria-valuenow={plan ?? 0} aria-valuetext={words} aria-disabled={!can || undefined}
      onPointerDown={down} onPointerMove={move} onPointerUp={() => up(true)} onPointerCancel={() => up(false)} onKeyDown={key}>
      <canvas ref={canvas} />
      {!idle && plan != null && can && <div className="fp-end" style={{ transform: `rotate(${plan * 6}deg)` }}><i /></div>}
      <div className={cx('fp-hand', s.mode === 'break' && 'rest')} style={{ transform: `rotate(${hand * 6}deg)` }}><b style={{ top: `${(1 - DISC * .985) * 50}%`, bottom: `${50 + DISC * LABEL * 50}%` }} /><i style={{ top: `${(1 - mid) * 50}%` }} /></div>
      <div className="fp-time">{(!bare || pull != null) && <><Figures text={text} /><small>{caption}</small></>}{s.every > 1 && <u aria-hidden="true">{Array.from({ length: s.every }, (_, i) => <i key={i} className={cx(i < s.round && 'done', i === s.round && running && 'now')} />)}</u>}</div>
    </div>
  );
}
