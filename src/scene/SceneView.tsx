// Hosts the painted stage: keeps it in step with the stores, decides how often to draw, and makes the things in the pictures clickable.
import { useEffect, useLayoutEffect, useRef, useState, useMemo } from 'react';
import type { Stage } from '../stage/stage.ts';
import type { Light, SceneId } from '../stage/types.ts';
import { Camera } from './camera.ts';
import { createPace } from './pace.ts';
import { before } from './aim.ts';
import { TOP, area } from './area.ts';
import { goldNow, hourNow, roomLight, scene, skyAt } from './state.ts';
import { isNew, onFlash } from '../outside/store.ts';
import { AIR } from '../outside/weather.ts';
import { unlit } from './unlit.ts';
import { Still, canDraw } from './Still.tsx';
import { mapNow, onMap, pane, setMap, setStage, setWaker, shown } from './look.ts';
import { ofTrack } from './covers.ts';
import { effect } from '../ambience/index.ts';
import { current, levels, onRecordChange, player } from '../player/index.ts';
import { focus } from '../focus/index.tsx';
import { waits } from '../focus/machine.ts';
import { Slip } from '../focus/Slip.tsx';
import { bridge } from '../bridge/index.ts';
import { emit, on } from '../lib/bus.ts';
import { recordId } from '../shared/loose.ts';
import { isPlace, nav, roomOf, seen, sideNow } from '../app/nav.ts';
import { Safe } from '../app/Safe.tsx';
import { ROOMS } from '../rooms/index.ts';
import { COMMON } from '../rooms/common.ts';
import { Glass } from '../app/dock/glass.ts';
import { dock, glass as lying } from '../app/dock/body.ts';
import type { Thing } from '../rooms/types.ts';
import { cx } from '../ui/index.tsx';

const query = import.meta.env.DEV ? new URLSearchParams(location.search) : null;
const off = query?.has('noscene'); // pages can be checked without the pictures

const thingOf = (name: string | null): Thing | null => { const at = shown.get().at, t = name && at ? ROOMS[at].things?.[name] ?? COMMON[name] : null; return t && t.can?.() !== false ? t : null; };
/** A window is as large as half the room: its word stays at the pointer, inside the pane. What one can take in at a glance has it above itself. */
const BIG = [300, 200] as const, beside = (x: number, y: number): { x: number; y: number } => ({ x: x > innerWidth - 130 ? x - 14 : x + 14, y: y + 20 });
/** Somebody is at work: not paused, and the bell has not rung. */
const atWork = (f = focus.get()): boolean => f.mode === 'focus' && f.pausedAt == null && !waits(f);

/** The pictures live in the memory of the graphics chip, and the system may take that away (sleep, another driver). Then the scene is set up again on a new canvas. */
export function SceneView({ hidden }: { hidden: boolean }) {
  const [n, setN] = useState(() => { setMap(before(innerWidth, innerHeight, sideNow(), roomOf(nav.get().view))); return 0; }); useDawn(hidden); return <Scene key={n} hidden={hidden} again={() => setN((k) => k + 1)} />;
}
/** Until the first picture is there the window is ink and nothing else, then everything comes up together (`dawn`, slip.css). On a page, and where no picture comes, nobody waits for it. */
let dawned = false; const LATE = 5000;
function useDawn(hidden: boolean): void {
  useLayoutEffect(() => { if (dawned) return; const c = document.documentElement.classList, up = () => { dawned = true; c.remove('dawn'); }; if (hidden) { up(); return; } c.add('dawn'); const lit = on('room:lit', up), late = setTimeout(up, LATE); return () => { lit(); clearTimeout(late); c.remove('dawn'); }; }, [hidden]);
}
let tries = 0; const calm = matchMedia('(prefers-reduced-motion: reduce)');
function Scene({ hidden, again }: { hidden: boolean; again: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null), pins = useRef<HTMLDivElement>(null), stage = useRef<Stage | null>(null), paused = useRef(hidden), run = useRef<(() => void) | null>(null), wakeAt = useRef(0);
  const [tip, setTip] = useState<{ name: string; text: string; x: number; y: number; by?: 'l' | 'r' } | null>(null), word = useRef<HTMLDivElement>(null), under = useRef<string | null>(null), light = scene.use((s) => roomLight(hourNow(s.hour))); const at = shown.use((s) => s.at), wanted = nav.use((s) => roomOf(s.view)), sits = nav.use((s) => isPlace(s.view)), works = focus.use(atWork), hushed = useRef<string | null>(null); // a thing that has just been clicked: it has kept its word and says nothing more until the hand has left it
  const { still, drawn } = pane.use(); paused.current = hidden; const wake = (ms = 1500) => { wakeAt.current = Math.max(wakeAt.current, performance.now() + ms); run.current?.(); };
  useEffect(() => { if (hidden) { setTip(null); run.current?.(); } else wake(); }, [hidden]);

  useEffect(() => onMap((m) => { const el = pins.current; if (el) { el.style.transform = `matrix(${m.k}, 0, 0, ${m.k}, ${m.ox}, ${m.oy})`; } }), []);
  useEffect(() => {
    if (off) { pane.set({ drawn: false }); setTimeout(() => emit('room:lit', {})); return; }
    let st: Camera; try { st = stage.current = new Camera(ref.current!); tries = 0; pane.set({ still: false }); } catch (e) { console.warn('scene', e); pane.set({ drawn: false, still: true }); const t = setInterval(() => { if (tries < 5 && canDraw()) { tries++; again(); } }, 10_000); return () => clearInterval(t); } // the chip may come back; until then the painting hangs there, and nothing that lies on it is made anew
    const subs: (() => void)[] = [], pace = createPace(); let alive = true; let glass: Glass | null = null; try { glass = new Glass(st); } catch (e) { console.warn('glass', e); } pane.set({ drawn: !!glass }); // the room goes on without it
    st.last = (dt) => { if (dock.painted) glass?.draw(dt); st.dusk = lying.shade; }; const pour = () => dock.on(alive && !!glass && !!st.scene && seen(nav.get().view)); /* over a page, also while a room is shown behind it, the page has a glass of its own */ setStage(st); setWaker(wake); st.onNews = () => wake(1200); st.onView = setMap;
    let visible = true, due = 0; ref.current!.addEventListener('webglcontextlost', () => { if (alive) { dock.on(false); stop(); run.current = null; setTimeout(() => { if (alive) again(); }, 500); } });
    const fit = () => { const q = scene.get().quality, cap = q === 'low' ? 1 : q === 'high' ? 2 : 1.75; st.resize(innerWidth, innerHeight, Math.min(cap, devicePixelRatio) * (q === 'auto' ? pace.k : 1)); due = 0; wake(); }; // a new size wipes the canvas: the next frame may not be skipped
    const place = (now = false) => { st.frameIn(area(innerWidth, innerHeight, sideNow()), now); wake(); };
    const size = () => { fit(); place(true); }; size(); addEventListener('resize', size); subs.push(() => removeEventListener('resize', size));

    // which scene. One that could not be fetched is asked for again, each time a little later, for as long as it is the one wanted
    let missed = 0, retry: ReturnType<typeof setTimeout> | undefined; subs.push(() => clearTimeout(retry));
    const enter = async (first = false) => { clearTimeout(retry); const s = nav.get(), id = roomOf(s.view), { style } = scene.get(); if (shown.get().at !== id) shown.set({ at: null }); setTip(null); wake(2500);
      try { if (!(await st.show(id, style, first || paused.current)) || !alive) return; } catch (e) { console.warn('scene', id, e); if (alive && nav.get().view === s.view) retry = setTimeout(() => void enter(first), 3200 * Math.min(++missed, 10)); return; } missed = 0; dress(id); shown.set({ at: id, style, art: st.art }); wake(2500); };
    const dress = (id: SceneId) => { ROOMS[id].live?.(st); unlit(st); };
    subs.push(nav.subscribe((s, p) => { if (s.view !== p.view) pour(); if (s.view !== p.view && seen(s.view)) { missed = 0; void enter(); } if (s.idle !== p.idle || s.view !== p.view) setTip(null); if (sideNow(s) !== sideNow(p) || seen(s.view) !== seen(p.view)) { place(seen(s.view) && !seen(p.view)); setTip(null); } }));
    // stores → pictures
    const follow = () => { const s = scene.get(), light: Light = roomLight(hourNow(s.hour)), sky = skyAt(hourNow(s.hour)); Object.assign(st.wish, { light, sky: sky === 'night' ? light : sky, rain: s.rain, snow: s.snow, wind: s.wind, cloud: s.cloud, fog: s.fog, thunder: s.thunder, gold: goldNow(hourNow(s.hour)), grey: s.grey, white: s.white, quick: !s.follow || isNew(), fresh: isNew() && !st.scene, dark: light === 'dim' ? 1 : 0 }); const at = shown.get().at; if (at) dress(at); }; follow(); // a room may have wishes of its own about the weather
    let quality = scene.get().quality; subs.push(onFlash((power) => { if (!calm.matches) st.strike(power); }), scene.subscribe((s, p) => { follow(); if (!AIR.some((k) => s[k] !== p[k])) wake(); if (s.style !== p.style) void enter(); if (s.quality !== quality) { quality = s.quality; pace.reset(); fit(); } }));
    subs.push(bridge.window.onVisible((v) => { visible = v; if (v) wake(); else run.current?.(); }));

    // the record that is on: its label on the turntables, its sleeve wherever one is shown
    let onDeck: string | undefined; const lay = async () => { const t = current(), key = t && (recordId(t) ?? t.cover ?? t.id); if (!t || !key) { st.put('label', null); st.put('cover', null); onDeck = undefined; return; } if (key === onDeck) return; onDeck = key; const p = await ofTrack(t); if (!alive || onDeck !== key) return; st.put('label', p.label); st.put('cover', p.full); wake(); };
    subs.push(onRecordChange(async ({ track, cover, signal }) => { // needle up, the other record on, needle down
      if (!live()) return; const wait = (ms: number) => new Promise<void>((r) => { const t = setTimeout(r, ms); signal?.addEventListener('abort', () => { clearTimeout(t); r(); }); }); onDeck = recordId(track) ?? track.cover ?? track.id; const p = await ofTrack(track, cover); wake(4000);
      if (!signal?.aborted && live()) { effect('lift'); st.put('label', null); st.put('cover', null); await wait(620); } st.put('label', p.label); st.put('cover', p.full); if (!signal?.aborted && live()) { await wait(520); effect('needle'); await wait(260); } }));
    subs.push(player.subscribe((s, p) => { st.wish.playing = s.playing; if (s.index !== p.index || s.queue !== p.queue) void lay(); if (s.playing !== p.playing) wake(2500); })); st.wish.playing = player.get().playing; void lay();

    // the room itself, four times a second
    const tick = () => { follow(); const h = hourNow(scene.get().hour), f = focus.get(), w = st.wish; w.late = h >= 23 ? (h - 23) * .22 + .3 : h < 5 ? .52 + h * .08 : h > 19 ? .02 + (h - 19) * .05 : .05; w.sleepy = h >= 1 && h < 5; w.writing = f.mode === 'idle' || atWork(f); w.busy = atWork(f); };

    // Frames are asked for only while the picture is on screen. On a page, behind other windows or in the tray nothing wakes the machine.
    let id = 0, nap: ReturnType<typeof setTimeout> | undefined, timer: ReturnType<typeof setInterval> | undefined, last = 0, want = 0, lit = false, n = 0, busy = 0; const stats = { fps: 0, ms: 0, n: 0 };
    const live = () => alive && !paused.current && visible && !document.hidden;
    const ask = () => { if (id) return; clearTimeout(nap); nap = undefined; id = requestAnimationFrame(loop); };
    const stop = () => { cancelAnimationFrame(id); clearTimeout(nap); clearInterval(timer); id = last = 0; nap = timer = undefined; };
    run.current = () => { if (!live()) { stop(); return; } if (!timer) { timer = setInterval(tick, 250); pace.rest(); tick(); } ask(); };
    const loop = (now: number) => {
      id = 0; if (!live()) { stop(); return; }
      const rides = st.scene === 'train' && st.wish.travel > .002 /* the brakes never quite reach nought */, fps = now < wakeAt.current || st.moving ? 60 : !document.hasFocus() ? (rides || st.lively ? 30 : 24) : rides || st.lively /* a stroke of her pen lasts a tenth of a second */ ? scene.get().fps : nav.get().idle ? 30 : scene.get().fps;
      if (now >= due - 2) { // display ticks that are not needed are skipped
        // auto quality: long frames while the machine should reach the target lower the resolution one step at a time, a good while without them raises it again
        const gap = last ? now - last : 0; if (gap && scene.get().quality === 'auto' && pace.frame(gap, want)) fit();
        last = now; want = 1000 / fps; due = Math.max(due + want, now);
        const dt = Math.min(.05, gap / 1000), l = levels(); st.wish.energy += (l.rms - st.wish.energy) * Math.min(1, dt * 3); st.wish.beat = l.beat; const a = performance.now(); st.frame(dt); busy += performance.now() - a; n++; stats.n = n; stats.fps += (1000 / Math.max(gap, 1) - stats.fps) * .05; stats.ms = busy / n;
        if (!lit && st.scene) { lit = true; pour(); emit('room:lit', {}); }
      }
      const rest = fps > 30 ? 0 : due - performance.now() - 5; if (rest > 4 && !id) nap = setTimeout(ask, rest); else ask(); // a slow pace is waited out by a timer: a 144 Hz display would ask five times for one frame
    };
    void enter(true); run.current(); if (import.meta.env.DEV) Object.assign(window, { stage: st, sceneStats: stats, scenePace: pace });
    return () => { alive = false; pour(); stop(); run.current = null; for (const f of subs) f(); setStage(null); shown.set({ at: null, art: null }); st.dispose(); };
  }, []);

  const over = (name: string | null) => { stage.current?.over(name); if (name === under.current) return; under.current = name; const at = shown.get().at; if (at) ROOMS[at].over?.(name); };
  const move = (e: React.PointerEvent) => {
    const st = stage.current; if (!st) return; wake(700); if (e.buttons || !shown.get().at) return;
    const name = st.pick(e.clientX, e.clientY), thing = thingOf(name), text = name === hushed.current ? null : thing?.label() ?? null; if (name !== hushed.current) hushed.current = null; over(thing?.run ? name : null);
    if (!name || !thing || text == null) { if (tip) setTip(null); ref.current!.style.cursor = thing?.run ? 'pointer' : ''; return; }
    ref.current!.style.cursor = thing.run ? 'pointer' : ''; if (tip?.name === name && tip.text === text) { if (tip.by && word.current) { const p = beside(e.clientX, e.clientY); word.current.style.left = `${p.x}px`; word.current.style.top = `${p.y}px`; word.current.dataset.by = p.x < e.clientX ? 'l' : 'r'; } return; }
    const q = shown.get().art!.things[name], xs = q.map((p) => p[0]), ys = q.map((p) => p[1]), m = mapNow(), x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
    if (w > BIG[0] && h > BIG[1]) { const p = beside(e.clientX, e.clientY); setTip({ name, text, ...p, by: p.x < e.clientX ? 'l' : 'r' }); } else setTip({ name, text, x: m.ox + (x + w / 2) * m.k, y: Math.max(TOP + 44, m.oy + y * m.k) });
  };
  const click = (e: React.MouseEvent) => { const st = stage.current; if (!st) return; const name = st.pick(e.clientX, e.clientY), thing = thingOf(name); wake(2500); if (!thing?.run) return; hushed.current = name; setTip(null); thing.run({ x: e.clientX, y: e.clientY }); };
  // While one room turns into the next, what lies on it comes with the second half: before that it would lie over the room one is leaving.
  const room = at && at === wanted ? ROOMS[at] : null, View = room?.View, late = useMemo(() => !!stage.current?.moving, [at, hidden]); // eslint-disable-line -- as it was when they came
  return (
    <div className={cx('stage', !drawn && 'plain')} data-light={light} style={{ visibility: hidden ? 'hidden' : undefined }}>
      {still && <Safe><Still /></Safe>}
      <canvas ref={ref} onPointerMove={move} onPointerLeave={() => { if (stage.current) over(null); hushed.current = null; setTip(null); }} onClick={click} />
      <div className="pins" ref={pins}>{View && !hidden && <div className={late ? 'pins-in late' : 'pins-in'} key={at}><Safe><View /></Safe></div>}</div>
      <div className={cx('edges', works && at && sits && 'on')} />
      {sits && !hidden && <Safe><Slip at={wanted} /></Safe>}
      {tip && !hidden && <div className="thing" ref={word} data-by={tip.by} key={tip.name} style={{ left: tip.x, top: tip.y }}>{tip.text}</div>}
    </div>
  );
}
