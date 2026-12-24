// The small window on the desktop: the animals, and the card they sit on.
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { Cover, Icon, cx, type IconName } from '../ui/index.tsx';
import { bridge, isDesktop } from '../bridge/index.ts';
import { createStore } from '../lib/store.ts';
import { dayKey, minutes, mmss } from '../lib/format.ts';
import type { LyricLine } from '../lyrics/index.tsx';
import { Cat } from './cat/cat.ts';
import { PETS, type Pets } from './pets.ts';
import { GROUND, ROOM, UNDER, fallTime, landing, leanOf, seat, shapeOf, type Shape } from './shape.ts';
import { CHANNEL, brief, focusTime, lineAt, songTime, sung, type Command, type FromHost, type FromMini, type MiniFocus, type MiniState, type MiniWords } from './protocol.ts';
import './mini.css';

/** `seen`: the desktop keeps this window in memory while it is closed, so being hidden has to stop everything. */
const mini = createStore<{ s: MiniState | null; w: MiniWords | null; alive: boolean; seen: boolean }>({ s: null, w: null, alive: true, seen: true });
let ch: BroadcastChannel | undefined;
const send = (m: FromMini) => ch?.postMessage(m);
const ask = (what: Command, at?: number) => send({ t: 'do', what, at });
/** Whoever has answered has read the letter. */
const answer = (what: Command) => { ask(what); if (what !== 'read') ask('read'); };

function connect(): () => void {
  let heard = Date.now(); if (typeof BroadcastChannel === 'undefined') { mini.set({ alive: false }); return () => {}; } ch = new BroadcastChannel(CHANNEL);
  ch.onmessage = (e: MessageEvent<FromHost>) => { const m = e.data; heard = Date.now(); if (m.t === 'bye') { mini.set({ alive: false, s: null, w: null }); return; } mini.set({ alive: true, ...(m.t === 'state' && { s: m }), ...(m.t === 'words' && { w: m }) }); };
  send({ t: 'hello' });
  // Until the main window answers, keep knocking; after that a ping now and then shows both sides that the other is there.
  // After sleep the silence was the computer's own, and nobody is told that the cabin is closed.
  let n = 0, last = Date.now(); const beat = setInterval(() => { const { s, alive, seen } = mini.get(), now = Date.now(); if (now - last > 4000) heard = now; last = now; if (!seen) return; if (now - heard > 11_000 || (!s && now - heard > 2500)) { if (alive) mini.set({ alive: false, s: null, w: null }); } if (!s) send({ t: 'hello' }); else if (++n % 5 === 0) send({ t: 'ping' }); }, 1000);
  const bye = () => send({ t: 'gone' }), off = bridge.window.onVisible((seen) => { heard = Date.now(); mini.set({ seen }); send({ t: seen ? 'hello' : 'gone' }); }); addEventListener('pagehide', bye);
  return () => { clearInterval(beat); bye(); removeEventListener('pagehide', bye); off(); ch?.close(); ch = undefined; };
}

const room = () => { if (mini.get().s) ask('show'); else bridge.window.show(); bridge.window.mini(false); };
const HELLO = (two: boolean) => (two ? '你打字，我们就跟着打。摸摸我们，拎去别处也行。鼠标停在我们身上，能放歌，也能开始专注。' : '你打字，我就跟着打。摸摸我，拎去别处也行。鼠标停我身上，能放歌，也能开始专注。');
const set = (p: Partial<Pets>) => send({ t: 'pets', set: p });
/** The two of them at their largest hardly fit on the card with their keyboards: how far each moves in then, and how large it stays. */
const beside = (s: Shape, i: number): [number, number] => { const two = s.at.length > 1, l = s.card.x - 14, r = l + s.card.w + 28, size = two && s.at[0] < l - 2 ? .9 : 1; return [!two ? 0 : i ? Math.min(0, (r - s.at[i]) / s.side - .5 - .448 * size) : Math.max(0, (l - s.at[i]) / s.side - .5 + .478 * size), size]; };
/** Music that was dropped on an animal goes on the shelf and is played. Answers whether there was any. */
async function put(files: File[]): Promise<boolean> {
  const ids = await bridge.library.addDropped(files) && await bridge.library.songsIn?.(files); if (!ids || !ids.length) return false; send({ t: 'put', ids }); return true;
}
/** The floor of the screen the window is on, and the lower edge of the window. They stay what they are when the animals change their size. */
const floorNow = () => { const s = window.screen as Screen & { availTop?: number }; return (s.availTop ?? 0) + s.availHeight; }, edge = () => window.screenY + window.innerHeight, stands = () => Object.values(UNDER).some((u) => Math.abs(edge() - floorNow() - u) < 4);
/** Paused for this long, the card goes away and the animals have the desktop to themselves. */
const LINGER = 60_000;
/** A pointer that rests on an animal for so long wants something; one that has left for so long does not; and one that lies there forgotten does not either. */
const REST = 500, GONE = 1200, FORGOTTEN = 12_000;
/** The first slip of paper stays for so long. The number of presses goes home at most this often. */
const SLIP = 12_000, SAVE = 15_000;
type Page = 'letter' | 'menu';

export function MiniWindow() {
  const { s, w, alive, seen } = mini.use(), root = useRef<HTMLDivElement>(null), card = useRef<HTMLDivElement>(null), paper = useRef<HTMLParagraphElement>(null), [hover, setHover] = useState(false), [near, setNear] = useState(false), [slip, setSlip] = useState(false), [here, setHere] = useState(false), [page, setPage] = useState<Page | null>(null), [held, setHeld] = useState(false), [, again] = useState(0);
  const known = useRef<Pick<MiniState, 'pets' | 'style'>>({ pets: PETS, style: 'ink' }); if (s) known.current = s; // while the main window starts over they stay as they are
  const p = known.current.pets, shape = shapeOf(p.size, p.who), style = known.current.style === 'soft' ? 'soft' : 'ink', kinds = p.who === 'both' ? ['cat', 'dog'] : [p.who], cats = useRef<(Cat | null)[]>([]), paused = useRef(Date.now());
  const letter = s?.done && page !== 'menu' ? s.done : null; useEffect(connect, []);
  useEffect(() => { if (s || !alive) bridge.window.place({ width: shape.w, height: shape.h }); }, [shape.w, shape.h, !s && alive]); // before the first word the size is the one of last time
  // the song that has been silent for a while takes its card with it
  useEffect(() => { if (s?.playing) return; paused.current = Date.now(); const t = setTimeout(() => again((n) => n + 1), LINGER + 50); return () => clearTimeout(t); }, [s?.playing, s?.track?.id]);
  useEffect(() => { if (!page || hover) return; const t = setTimeout(() => setPage(null), page === 'letter' ? 60_000 : 6500); return () => clearTimeout(t); }, [page, hover]);
  useEffect(() => { if (page === 'letter' && !s?.done) setPage(null); }, [page, s?.done]);
  const first = slip && !held, shown = !held && (page != null || near || first && p.who === 'both' || !alive || !!s && p.card && (s.playing || !!s.focus || (!!s.track && Date.now() - paused.current < LINGER)));

  // ── where they stand: on the card, for which there has to be room below, or with their own paws on the floor ──
  const under = shown || (p.card && (s?.playing || s?.focus || s?.track)) ? UNDER.card : UNDER.paws, floor = useRef(floorNow()), low = useRef(stands());
  /** Moves the window from one height to another; `way` is how far it has come after a part of the time. A hand that takes it along stops that, a mere press does not. */
  const trip = useRef(0), slide = (x: number, from: number, to: number, ms: number, way: (q: number) => number, done?: () => void) => { const t0 = performance.now(), mine = ++trip.current, go = () => { if (drag.current?.on || mine !== trip.current) return; const q = ms ? Math.min(1, (performance.now() - t0) / ms) : 1; bridge.window.place({ x, y: Math.round(from + (to - from) * way(q)) }); if (q < 1) requestAnimationFrame(go); else done?.(); }; go(); };
  /** The card comes up out of the floor and lifts them, or goes and lets them down. Also when the floor itself has moved. */
  const settle = useRef(() => {}); settle.current = () => { floor.current = floorNow(); low.current ||= stands(); const now = edge(), to = floor.current + under; if (drag.current?.on || (!low.current && now <= to) || Math.abs(now - to) < 1) return; slide(window.screenX, now - shape.h, to - shape.h, !mini.get().seen || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220, (q) => 1 - (1 - q) ** 3); };
  useEffect(() => { if (s || !alive) settle.current(); }, [under, shape.h, !s && alive]);

  // ── what the animals hear ──
  const tell = (c: Cat | null, i: number) => { if (!c) return; const f = s?.focus; c.tell({ letter: !!s?.done && i === kinds.length - 1, focus: !f ? 'none' : f.mode === 'break' ? 'break' : f.running ? 'focus' : 'held', playing: !!s?.playing, calm: matchMedia('(prefers-reduced-motion: reduce)').matches }); };
  const f = s?.focus; useEffect(() => { cats.current.forEach(tell); }, [s?.done?.at, f?.mode, f?.running, s?.playing]); // eslint-disable-line
  useEffect(() => { cats.current.forEach((c) => c?.show(seen)); }, [seen]);
  useEffect(() => { if (!ch) return; const beat = (e: MessageEvent<FromHost>) => { if (e.data.t === 'beat') { const { v } = e.data; cats.current.forEach((c) => c?.beat(v)); } }; ch.addEventListener('message', beat); return () => ch?.removeEventListener('message', beat); }, [alive]);

  // Once in its life it says what it is good for, on a slip of paper, and waves.
  const met = useRef(false), greet = !!s && here && seen && !s.pets.met && !s.done; useEffect(() => { if (!greet || met.current) return; met.current = true; set({ met: true }); setSlip(true); }, [greet]);
  useEffect(() => { if (!slip) return; const all = [setTimeout(() => setSlip(false), SLIP), ...[450, 1100].map((ms, i) => setTimeout(() => cats.current[i]?.act('wave'), ms))]; return () => all.forEach(clearTimeout); }, [slip]);

  // How often a key was pressed today: a number and nothing else. It is counted here and kept by the main window.
  const count = useRef<{ day: string; n: number }>({ day: '', n: 0 }), saved = useRef(0), told = s?.pets.typed; if (told && (told.day === count.current.day ? told.n > count.current.n : !count.current.n)) count.current = { ...told };
  useEffect(() => { const save = () => { const c = count.current; if (!c.n || c.n === saved.current) return; saved.current = c.n; set({ typed: { ...c } }); }, t = setInterval(save, SAVE), off = bridge.window.onVisible(save); addEventListener('pagehide', save); return () => { clearInterval(t); off(); removeEventListener('pagehide', save); }; }, []);

  // They type along. With two of them one takes every press, and the other joins in as it likes, so that they never move as one.
  const along = p.typeAlong && !!s; useEffect(() => { cats.current.forEach((c) => c?.follow(along)); }, [along]);
  useEffect(() => { if (!along) return; let lead = 0, left = 0; return bridge.window.onKeys(({ keys, clicks }) => {
    if (keys) { const day = dayKey(); if (count.current.day !== day) count.current = { day, n: 0 }; count.current.n += keys; }
    const all = cats.current; if (keys && --left < 0) { lead = Math.floor(Math.random() * all.length); left = Math.floor(Math.random() * 5); }
    all.forEach((c, i) => { if (keys && (i === lead % all.length || Math.random() < .55)) c?.keys(keys); if (clicks) c?.clicks(); });
  }); }, [along]);

  // ── the pointer: the window is there for the mouse only where there is something to touch ──
  const drag = useRef<Drag | null>(null), through = useRef<boolean | null>(null), rest = useRef({ shown, near }); rest.current = { shown, near };
  const stay = useRef<{ x: number; y: number; t?: ReturnType<typeof setTimeout>; away?: ReturnType<typeof setTimeout>; left: boolean; not: number }>({ x: -1, y: -1, left: true, not: 0 }); useEffect(() => () => { clearTimeout(stay.current.t); clearTimeout(stay.current.away); }, []);
  useEffect(() => bridge.window.onPointer(({ x, y }) => {
    if (floorNow() !== floor.current || (!low.current && stands())) settle.current(); // another screen, or a Dock that has come or gone
    const r = rest.current.shown ? card.current?.getBoundingClientRect() : null, onCard = !!r && x >= r.left - 2 && x <= r.right + 2 && y >= r.top && y <= r.bottom + 2, onCat = cats.current.some((c) => c?.over(x, y)), note = paper.current?.getBoundingClientRect(), solid = onCard || onCat || !!drag.current || !!note && x >= note.left && x <= note.right && y >= note.top && y <= note.bottom;
    if (through.current !== !solid) { through.current = !solid; bridge.window.through(!solid); } setHover(onCard); if (!drag.current) cats.current.forEach((c) => c?.point(x, y));
    // Whoever passes over it wants nothing. Whoever stays gets the card with everything one can do.
    const k = stay.current, off = (ms: number) => { clearTimeout(k.away); k.away = setTimeout(() => setNear(false), ms); }, gone = !onCard && (!onCat || !!drag.current);
    if (gone !== k.left) { k.left = gone; if (rest.current.near) off(gone ? GONE : FORGOTTEN); }
    if (gone || onCard) { clearTimeout(k.t); k.t = undefined; k.x = -1; if (onCard) clearTimeout(k.away); } else if (rest.current.near) off(FORGOTTEN); else if (k.x < 0 || Math.hypot(x - k.x, y - k.y) > 4) { k.x = x; k.y = y; clearTimeout(k.t); const come = () => { k.t = undefined; if (drag.current) return; if (performance.now() < k.not || cats.current.some((c) => c?.stroking)) { k.t = setTimeout(come, REST); return; } setSlip(false); setNear(true); off(FORGOTTEN); }; k.t = setTimeout(come, REST); }
  }), []);
  const which = (e: { clientX: number; clientY: number }) => { for (let i = cats.current.length - 1; i >= 0; i--) if (cats.current[i]?.over(e.clientX, e.clientY)) return i; return -1; };
  const grip = (e: PointerEvent<HTMLElement>) => ({ x: e.screenX, y: e.screenY, wx: window.screenX, wy: window.screenY, dx: e.clientX, dy: e.clientY, lx: e.screenX, ly: e.screenY, at: performance.now() });
  const down = (e: PointerEvent<HTMLElement>) => {
    setSlip(false); if (e.button || (e.target as Element).closest('button,[role=slider]')) return; const i = which(e), onCard = !!(e.target as Element).closest('.mini'); if (i < 0 && !onCard) return;
    e.currentTarget.setPointerCapture(e.pointerId); drag.current = { i, on: false, ...grip(e) };
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current; if (!d) return; if (!d.on) { if (Math.hypot(e.screenX - d.x, e.screenY - d.y) < 5) return; Object.assign(d, grip(e), { on: true }); /* it may have been falling until now */ if (d.i >= 0) { setHeld(true); setPage(null); setNear(false); cats.current.forEach((c) => c?.lift()); } }
    let x = d.wx + e.screenX - d.x, y = d.wy + e.screenY - d.y;
    if (d.i >= 0) { // it is taken by the scruff of its neck, so that comes to the hand
      const k = Math.min(1, (performance.now() - d.at) / 160), q = k * (2 - k); const [nx, ny] = cats.current[d.i]?.nape ?? [.5, .18]; x += (d.dx - (shape.at[d.i] + shape.side * nx)) * q; y += (d.dy - shape.side * ny) * q; cats.current.forEach((c) => c?.carry(e.screenX - d.lx, e.screenY - d.ly)); }
    d.lx = e.screenX; d.ly = e.screenY; bridge.window.place({ x: Math.round(x), y: Math.round(y) }); d.nx = Math.round(x); d.ny = Math.round(y);
  };
  const up = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current; drag.current = null; if (!d) return;
    if (!d.on) { if (d.i < 0 || e.type !== 'pointerup') return; const c = cats.current[d.i]; if (!c) return; stay.current.not = performance.now() + 1200; stay.current.x = -1;
      if (c.tap() === 'letter') { setPage('letter'); return; } setPage(null); const o = cats.current[1 - d.i]; if (o && Math.random() < .3) { c.regard(d.i ? -1 : 1); o.regard(d.i ? 1 : -1); } return; } // two of them now and then ask each other who that was
    floor.current = floorNow(); if (d.i < 0 || d.nx == null || d.ny == null) { low.current = false; setTimeout(() => again((n) => n + 1), 50); return; }
    // let go: down to the edge of the screen when that is near, otherwise it lands where it is
    const x = d.nx, y0 = d.ny, foot = shape.h - under, y1 = landing(y0, foot, floor.current), far = y1 - y0, ms = Math.max(50, fallTime(far)); low.current = y1 + foot === floor.current; // by then this page has heard where its window is
    slide(x, y0, y1, ms, (q) => q * q, () => { cats.current.forEach((c) => c?.drop()); setHeld(false); });
  };
  // The window lets everything through except over fur and card, and a file on its way is no exception: only there it can be dropped.
  useEffect(() => { if (!isDesktop) return; const files = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files'), over = (e: DragEvent) => { if (files(e)) e.preventDefault(); }, drop = (e: DragEvent) => { if (!files(e)) return; e.preventDefault(); const all = [...e.dataTransfer!.files], c = cats.current[Math.max(0, which(e))]; if (!all.length || !s) return; c?.act('look'); void put(all).then((ok) => { if (ok) c?.cheer(); else c?.act('ear'); }, () => {}); };
    addEventListener('dragover', over); addEventListener('drop', drop); return () => { removeEventListener('dragover', over); removeEventListener('drop', drop); }; }, [!s]); // eslint-disable-line
  const menu = (e: MouseEvent) => { e.preventDefault(); if (which(e) >= 0 || (e.target as Element).closest('.mini')) setPage((v) => (v === 'menu' ? null : 'menu')); };
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setPage(null); return; } if (!mini.get().s || (e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter'))) return; const st = mini.get().s!; if (e.key === ' ') ask('toggle'); else if (e.key === 'ArrowRight') ask('seek', songTime(st) + 5); else if (e.key === 'ArrowLeft') ask('seek', Math.max(0, songTime(st) - 5)); else return; e.preventDefault(); };
    addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, []);
  /** For one that has just come, and again when another one comes or goes and its place is a different one. */
  const sit = (c: Cat, i: number) => { setHere(true); c.view.aside = beside(shape, i); tell(c, i); c.follow(along); c.show(mini.get().seen); if (import.meta.env.DEV) Object.assign(window, { pets: cats.current }); return seat(cats.current, c, i, kinds.length); };
  const lean = useRef(0), { availLeft = 0, availWidth } = window.screen as Screen & { availLeft?: number }; if (!drag.current?.on) lean.current = leanOf(shape, window.screenX, availLeft, availLeft + availWidth);
  return (
    <div ref={root} className={cx('pets', p.size, held && 'held')} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={menu} onDoubleClick={(e) => { if (which(e) >= 0 && !(e.target as Element).closest('.mini')) room(); }}>
      <div ref={card} className={cx('mini', shown && 'shown', (hover || near) && 'hover', first && p.who === 'both' && !near && !page && 'paper', s?.playing && seen && 'playing', page && `on-${page}`)} style={{ left: shape.card.x, top: shape.card.y, width: shape.card.w, height: shape.card.h, translate: `${lean.current}px`, ...(!(first && p.who === 'both' && !near && !page) && { background: s?.tint.ground }) }} aria-hidden={!shown} inert={!shown}>
        {first && p.who === 'both' && !near && !page ? <p className="hello">{HELLO(true)}</p> : page === 'menu' && s ? <Choices p={p} typed={() => (along && count.current.day === dayKey() ? count.current.n : 0)} close={() => setPage(null)} /> : page === 'letter' && letter ? <Letter s={s!} done={letter} close={() => setPage(null)} /> : <Song s={s} w={w} alive={alive} seen={seen && shown} menu={() => setPage('menu')} />}
      </div>
      {first && p.who !== 'both' && <p ref={paper} className={cx('hello', lean.current > 0 && 'far')} style={{ top: shape.ground }} onPointerDown={() => setSlip(false)}>{HELLO(false)}</p>}
      {kinds.map((k, i) => <Animal key={`${k}-${style}`} who={`${k}-${style}`} left={shape.at[i]} side={shape.side} lone={!shown && !held} sit={(c) => sit(c, i)} />)}
    </div>
  );
}
interface Drag { i: number; x: number; y: number; wx: number; wy: number; dx: number; dy: number; lx: number; ly: number; at: number; on: boolean; nx?: number; ny?: number }

/** One canvas, one animal. */
function Animal({ who, left, side, lone, sit }: { who: string; left: number; side: number; lone: boolean; sit: (c: Cat) => () => void }) {
  const ref = useRef<HTMLCanvasElement>(null), take = useRef(sit), [here, setHere] = useState<Cat | null>(null), [n, setN] = useState(0), tries = useRef(0); take.current = sit; // a canvas whose drawing context is gone never draws again: another size or a loss takes a new one
  const [fine, setFine] = useState(devicePixelRatio || 1), d = Math.min(3, fine), w = Math.round(side * d), h = Math.round(side * (1 + ROOM) * d); useLayoutEffect(() => { const c = ref.current!; if (here?.view.canvas === c) here.view.fit(w, h); else Object.assign(c, { width: w, height: h }); }, [w, h, n]); // eslint-disable-line
  useEffect(() => { const m = matchMedia(`(resolution: ${fine}dppx)`), other = () => setFine(devicePixelRatio || 1); m.addEventListener('change', other); return () => m.removeEventListener('change', other); }, [fine]); // carried to another screen
  useEffect(() => (here ? take.current(here) : undefined), [here, left]);
  useEffect(() => { let cat: Cat | null = null, gone = false, again: ReturnType<typeof setTimeout> | undefined; const anew = (ms: number) => { if (!gone) again = setTimeout(() => setN((k) => k + 1), ms); };
    void Cat.open(ref.current!, who).then((c) => { if (gone) { c.close(); return; } cat = c; tries.current = 0; if (c.view.gone) { anew(500); return; } c.view.onLost = () => anew(500); setHere(c); }, () => { if (tries.current++ < 5) anew(1500); }); // after a crash the graphics need a moment
    return () => { gone = true; clearTimeout(again); setHere(null); cat?.close(); }; }, [who, side, n]);
  return <><i className={cx('ground', lone && 'on')} style={{ left: left + side * .2, top: side * (ROOM + GROUND) - side * .045, width: side * .6, height: side * .09 }} /><canvas key={`${side}-${n}`} ref={ref} style={{ left, top: 0, width: side, height: side * (1 + ROOM) }} /></>;
}

/** The song, its words and the time. */
function Song({ s, w, alive, seen, menu }: { s: MiniState | null; w: MiniWords | null; alive: boolean; seen: boolean; menu: () => void }) {
  const f = s?.focus, work = f && !s!.playing && !s!.error ? f : null; // without music the card belongs to the work, and says nothing of the song
  const root = useRef<HTMLDivElement>(null), [at, setAt] = useState(-1), lines = s?.track && !work && !s.error && w?.trackId === s.track.id ? w.lines : [], line = lines[at] ?? null, below = line && ((w!.translation && line.translation) || lines[at + 1]?.text), t = s?.track ?? null, both = s?.pets.who === 'both';
  // One loop drives the groove, the sung words and the choice of line. Full frame rate only while something slides.
  useEffect(() => {
    let raf = 0, timer: ReturnType<typeof setTimeout> | undefined; if (!s) return;
    const offset = w?.offset ?? 0;
    const step = () => {
      const time = songTime(s), el = root.current; if (!el) return;
      const bar = el.querySelector<HTMLElement>('.mini-groove i'); if (bar) bar.style.transform = `scaleX(${s.duration ? time / s.duration : 0})`;
      const i = lineAt(lines, time + offset); setAt(i);
      const now = el.querySelector<HTMLElement>('.mini-line'), slide = now ? paint(now, lines[i], time + offset) : false;
      if (!s.playing || !seen) return;
      if (slide) raf = requestAnimationFrame(step); else timer = setTimeout(step, 120);
    };
    step(); return () => { cancelAnimationFrame(raf); clearTimeout(timer); };
  }, [s, w, at, seen]); // eslint-disable-line
  const it = both ? '它们' : '它', title = !alive ? '小屋没开着' : work ? (work.mode === 'break' ? '歇着' : work.note || '做着') : t?.title ?? (s ? '还没放歌' : ''), sub = !alive ? '打开以后，歌和歌词会在这里' : s?.error ?? (work ? (work.mode === 'break' ? '起来走走，喝口水' : work.rang ? `做了 ${minutes((work.elapsed + (work.left ?? 0)) / 60)}` : work.running ? `${it}陪你一起看书` : `${it}等你接着做`) : t ? t.artist : '');
  return (
    <div ref={root} className={cx('song', line && 'singing')}>
      <div className="mini-art"><Cover src={t?.cover} title={t?.album ?? t?.title} />{t && <Record src={t.cover} title={t.album ?? t.title} />}</div>
      <div className="mini-text">
        <div className="mini-title"><b className="clip" title={title}>{title}{line && t && <small>{t.artist}</small>}</b>{f && <FocusClock f={f} />}</div>
        <div className="mini-row">
          <div className="mini-say"><p className={cx('mini-artist clip', s?.error && 'bad')}>{sub}</p>{line && <Line key={at} line={line} />}{below && <p key={`b${at}`} className="mini-below clip">{below}</p>}</div>
          {s ? <div className="mini-keys">
            {t && <><Key icon="prev" label="上一首" run={() => ask('prev')} /><Key icon={s.playing ? 'pause' : 'play'} label={s.playing ? '暂停' : '播放'} big run={() => ask('toggle')} /><Key icon="next" label="下一首" run={() => ask('next')} /><Key icon={t.hearted ? 'heartFull' : 'heart'} label={t.hearted ? '取消喜欢' : '喜欢'} on={t.hearted} run={() => ask('heart')} /></>}
            <span /><Next s={s} /><Key icon="more" label="更多" run={menu} />
          </div> : <div className="mini-keys"><Key icon="house" label="打开小屋" run={room} /></div>}
        </div>
      </div>
      {t && !work && s!.duration > 0 && <Groove s={s!} />}
    </div>
  );
}
/** What one does next, in the words of the slip in the house, which does it. */
function Next({ s }: { s: MiniState }) {
  const f = s.focus, { focus, rest, next, again } = s.plan, word = (text: string, run: () => void, title?: string) => <button type="button" className="mini-word" title={title} onClick={run}>{text}</button>;
  if (!f) return word(focus ? `专注 ${focus} 分钟` : '开始专注', () => ask('begin'), next ? `开始「${next}」` : undefined);
  if (f.mode === 'break') return again ? word(again === 'same' ? '接着做' : '做下一件', () => ask('again')) : word('结束', () => ask('stop'));
  return f.rang ? word(`歇 ${rest} 分钟`, () => answer('rest')) : f.running ? word('暂停', () => ask('focus'), '暂停专注') : word('接着做', () => ask('focus'));
}
/** What it has brought: the work that is done or the break that is over, and what comes next. */
function Letter({ s, done, close }: { s: MiniState; done: NonNullable<MiniState['done']>; close: () => void }) {
  const { rest, again } = s.plan, word = (text: string, what: Command, dim = false) => <button type="button" className={cx(dim && 'dim')} onClick={() => { answer(what); close(); }}>{text}</button>;
  return <div className="letter"><b title={done.what + done.time}><span className="clip">{done.time ? brief(done.what) : done.what}</span><span>{done.time}</span></b><p>
    {(s.focus?.rang || !s.focus && !done.rested) && word(`歇 ${rest} 分钟`, 'rest')}
    {s.focus?.rang ? <>{word('再做一会儿', 'stay')}{word('结束', 'stop', true)}</> : <>{!s.focus && again && word(again === 'next' ? '做下一件' : done.rested ? '接着做' : '再来一段', 'again')}{word('收好', 'read', true)}</>}
  </p></div>;
}
/** Right button: who is here, how large, what they do, and home. */
function Choices({ p, typed, close }: { p: Pets; typed: () => number; close: () => void }) {
  const [, look] = useState(0); useEffect(() => { const t = setInterval(() => look((n) => n + 1), 200); return () => clearInterval(t); }, []); const n = typed();
  const one = <T extends string>(now: T, all: [T, string][], pick: (v: T) => void) => all.map(([v, name]) => <button key={v} type="button" role="radio" aria-checked={now === v} onClick={() => pick(v)}>{name}</button>);
  return <div className="choices">
    <p role="radiogroup" aria-label="谁在桌面上">{one(p.who, [['cat', '可颂'], ['dog', '麻薯'], ['both', '一起']], (who) => set({ who }))}<span />{one(p.size, [['s', '小'], ['m', '中'], ['l', '大']], (size) => set({ size }))}</p>
    <p><button type="button" aria-pressed={p.typeAlong} onClick={() => set({ typeAlong: !p.typeAlong })}>跟着我打字</button><button type="button" aria-pressed={p.card} onClick={() => set({ card: !p.card })}>带着歌词</button></p>
    <p>{n > 0 && <small className="num">今天一起敲了 {n.toLocaleString('en-US')} 下</small>}<span /><button type="button" onClick={() => { close(); room(); }}>打开小屋</button><button type="button" className="dim" onClick={() => bridge.window.mini(false)}>收起来</button></p>
  </div>;
}
function Key({ icon, label, run, on, big }: { icon: IconName; label: string; run: () => void; on?: boolean; big?: boolean }): ReactNode { return <button type="button" className={cx('mini-key', on && 'on')} title={label} aria-label={label} onClick={run}><Icon name={icon} size={big ? 22 : 18} /></button>; }

/** The sleeve gives way to a record with the same picture on its label. */
function Record({ src, title }: { src?: string; title: string }) {
  return <div className="mini-disc" aria-hidden="true"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="50" fill="#0e0d0c" />{[46, 42.500, 39, 35.500, 32].map((r) => <circle key={r} cx="50" cy="50" r={r} fill="none" stroke="#ece4d4" strokeOpacity={r === 39 ? .2 : .1} strokeWidth=".8" />)}</svg><Cover src={src} title={title} /><i /></div>;
}
function Line({ line }: { line: LyricLine }) {
  return <p className={cx('mini-line', !line.words && 'whole')}><span>{line.words ? line.words.map((x, i) => <span key={i} className="w" data-t={x.text}>{x.text}</span>) : line.text}</span></p>;
}
/** Writes the fill of every word and keeps the sung one in view. Returns whether it has to run again next frame. */
function paint(p: HTMLElement, line: LyricLine | undefined, t: number): boolean {
  const inner = p.firstElementChild as HTMLElement; if (!line) return false; const over = inner.offsetWidth - p.clientWidth; let x = 0;
  if (line.words) for (const [i, el] of [...inner.children].entries()) { const w = line.words[i]; if (!w) break; const v = sung(w, t); (el as HTMLElement).style.setProperty('--p', String(v)); if (v > 0) x = (el as HTMLElement).offsetLeft + (el as HTMLElement).offsetWidth * v; }
  else x = inner.offsetWidth * sung({ start: line.start + .6, end: Math.max(line.end - .4, line.start + 1) }, t);
  p.classList.toggle('long', over > 0); if (over > 0) { const by = Math.max(0, Math.min(over, x - p.clientWidth * .5)); inner.style.transform = `translateX(${-by}px)`; p.style.setProperty('--l', `${Math.min(14, by)}px`); p.style.setProperty('--r', `${Math.min(14, over - by)}px`); }
  return t < line.end && (!!line.words || over > 0);
}
function FocusClock({ f }: { f: MiniFocus }) {
  const [, tick] = useState(0); useEffect(() => { if (!f.running) return; const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, [f]);
  const v = focusTime(f), text = f.left == null ? mmss(v) : v < 0 ? `+${mmss(-v)}` : mmss(Math.ceil(v));
  return <time className={cx('mini-clock num', f.mode, !f.running && 'held')}>{f.mode === 'break' && <Icon name="cup" size={14} />}{f.rang ? '到点了' : f.running ? text : `停在 ${text}`}</time>;
}
function Groove({ s }: { s: MiniState }) {
  const ref = useRef<HTMLDivElement>(null), part = (e: PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); }, [drag, setDrag] = useState<number | null>(null);
  useLayoutEffect(() => { const u = ref.current!.querySelector('u')!; u.style.transform = `scaleX(${drag ?? 0})`; }, [drag]);
  return <div ref={ref} className={cx('mini-groove', drag != null && 'drag')} role="slider" aria-label="播放进度" aria-valuemin={0} aria-valuemax={Math.round(s.duration)} aria-valuenow={Math.round(songTime(s))} aria-valuetext={mmss(songTime(s))} onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); setDrag(part(e)); }} onPointerMove={(e) => { if (drag != null) setDrag(part(e)); }} onPointerUp={(e) => { if (drag == null) return; ask('seek', part(e) * s.duration); setDrag(null); }} onPointerCancel={() => setDrag(null)}><i /><u /></div>;
}
