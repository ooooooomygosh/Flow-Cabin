// The room one sits in, alive in a small window: she writes, the cat breathes, snow falls. Only the player that wears this look loads the stage at all.
import { useEffect, useRef, useState } from 'react';
import { aim, framed, type Framed } from '../scene/aim.ts';
import { pictures } from '../scene/covers.ts';
import { ART } from '../stage/art.ts';
import { Stage } from '../stage/stage.ts';
import type { SceneArt } from '../stage/types.ts';
import { link } from './link.ts';
import type { Here } from './protocol.ts';

/** So many pictures a second: her pen wants more than a sleeping room does. */
const FPS = 24, WRITES = 30, calm = matchMedia('(prefers-reduced-motion: reduce)');
class Peek extends Stage {
  private of: SceneArt | null = null; private f: Framed | null = null;
  override frame(dt: number): void { const { art } = this; if (art) { if (art !== this.of) { this.of = art; this.f = { ...framed(art, this.scene ?? ''), keep: undefined, whole: undefined }; /* so small a window is about her and the cat */ } const [x, y] = aim(this.f!, this.rect.w, this.rect.h); art.focus[0] = x; art.focus[1] = y; } super.frame(dt); }
}

export default function Room({ here, w, h }: { here: Here; w: number; h: number }) {
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Peek>(null), [n, again] = useState(0), [still, setStill] = useState(false), track = link.use((l) => l.s?.track ?? null), { id, style, light } = here;
  useEffect(() => {
    let st: Peek; try { st = new Peek(canvas.current!); } catch { setStill(true); return; } stage.current = st; let raf = 0, last = 0, live = true;
    const loop = (now: number) => { raf = requestAnimationFrame(loop); if (now - last < 1000 / (st.moving ? 60 : st.lively ? WRITES : FPS) - 2) return; const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now; st.wish.playing = !!link.get().s?.playing; st.frame(dt); if (calm.matches && !st.moving && st.scene && now > quiet) stop(); }, stop = () => { cancelAnimationFrame(raf); raf = last = 0; };
    let quiet = performance.now() + 4000; const wake = () => { quiet = performance.now() + 4000; if (live && link.get().seen && !raf) raf = requestAnimationFrame(loop); }; st.onNews = wake; wake(); const off = link.subscribe((a, b) => { if (a.seen !== b.seen) { if (a.seen) wake(); else stop(); } });
    const lost = (e: Event) => { e.preventDefault(); if (live) setTimeout(() => { if (live) again((k) => k + 1); }, 800); }; canvas.current!.addEventListener('webglcontextlost', lost);
    return () => { live = false; stop(); off(); stage.current = null; st.dispose(); };
  }, [n]);
  useEffect(() => { const st = stage.current; if (!st) return; st.resize(w, h, Math.min(2, devicePixelRatio)); st.frameIn({ x: 0, y: 0, w, h }, true); st.frame(0); }, [w, h, n]);
  useEffect(() => { const st = stage.current; if (st) Object.assign(st.wish, here.wish, { light, dark: light === 'dim' ? 1 : 0, fill: .55, rooms: light === 'day' ? {} : { desk: 1, listen: 1, rest: 1 }, fresh: !st.scene }); }, [here, n]); // eslint-disable-line
  useEffect(() => { const st = stage.current; if (!st) return; let live = true, t: ReturnType<typeof setTimeout>; const go = () => void st.show(id, style, !st.scene).catch(() => { if (live) t = setTimeout(go, 4000); }); go(); return () => { live = false; clearTimeout(t); }; }, [id, style, n]);
  const key = track && (track.cover ?? track.album ?? track.title); useEffect(() => { const st = stage.current; if (!st || !track) return; let live = true; void pictures({ cover: track.cover, title: track.album ?? track.title, artist: track.artist }).then((p) => { if (live) { st.put('label', p.label); st.put('cover', p.full); } }, () => {}); return () => { live = false; }; }, [key, n]); // eslint-disable-line
  return still ? <img src={`${ART}/${style}/${id}/${here.wish.white ? '' : 'green/'}room-${light === 'dim' ? 'night' : light}.webp`} alt="" draggable={false} /> : <canvas key={n} ref={canvas} style={{ width: w, height: h }} />;
}
