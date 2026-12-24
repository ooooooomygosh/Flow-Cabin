// Going through the first crate: the painted sleeve under the pointer comes up a little, a divider says what stands there, and a click hangs those records on the wall.
import { useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import { hourNow, lightAt, roomLight, scene } from '../../scene/state.ts';
import { cx } from '../../ui/index.tsx';
import { effect } from '../../ambience/index.ts';
import { ART } from '../../stage/art.ts';
import { painting } from '../../stage/pictures.ts';
import { AREA, leaves, under, type Leaf } from './crate.ts';

const UP = 10;
const pictures = new Map<string, Promise<ImageBitmap>>();
/** The painting itself: the stage has fetched it already, so it comes out of the cache. */
const wall = (style: string, light: string): Promise<ImageBitmap> => { const src = `${ART}/${style}/shop/room-${light}.webp`; let p = pictures.get(src); if (!p) { pictures.clear(); pictures.set(src, (p = painting(src))); } return p; };
/** One sleeve cut out of the painting, with a little more of it below for when it comes up. In the dark it is as dark as the stage makes it. */
function cut(c: HTMLCanvasElement, im: ImageBitmap, f: Leaf, dim: boolean): void {
  const k = im.width / 1672, w = (c.width = Math.round(f.w * k)), h = Math.round(f.h * k), more = Math.round(UP * k); c.height = h + more; const g = c.getContext('2d', { willReadFrequently: dim })!;
  g.drawImage(im, f.x * k, f.y * k, w, h, 0, 0, w, h); g.drawImage(im, f.x * k, (f.y + f.h) * k - 6, w, 2, 0, h - 4, w, more + 4); if (!dim) return;
  const d = g.getImageData(0, 0, w, h + more), p = d.data; for (let i = 0; i < p.length; i += 4) { const l = (p[i] * .3 + p[i + 1] * .59 + p[i + 2] * .11) / 255, s = .72 + .5 * l; p[i] = (l * 255 * .38 + p[i] * .62) * .27 * s; p[i + 1] = (l * 255 * .38 + p[i + 1] * .62) * .33 * s; p[i + 2] = (l * 255 * .38 + p[i + 2] * .62) * .52 * s; } g.putImageData(d, 0, 0);
}

export function Riffle({ pages, says, open, onWheel }: { pages: number; says: (n: number) => string; open: (n: number) => void; onWheel: (e: WheelEvent) => void }) {
  const { style, light, dim } = scene.use((s) => { const l = lightAt(hourNow(s.hour)); return { style: s.style, light: l, dim: roomLight(hourNow(s.hour)) === 'dim' }; }), all = useMemo(() => leaves(style), [style]);
  const box = useRef<HTMLDivElement>(null), [im, setIm] = useState<ImageBitmap | null>(null), [at, setAt] = useState<{ n: number; page: number; x: number } | null>(null), [near, setNear] = useState(false), rest = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { if (!near) return; let live = true; void wall(style, light).then((x) => { if (live) setIm(x); }, () => {}); return () => { live = false; }; }, [near, style, light]); useEffect(() => () => { clearTimeout(rest.current); pictures.clear(); }, []);
  const place = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(), k = r.width / AREA.w, x = AREA.x + (e.clientX - r.left) / k, u = under(x, AREA.y + (e.clientY - r.top) / k, pages, style); clearTimeout(rest.current); setNear(true); setAt((o) => { if (o && o.n !== u.leaf.n) effect('page', .25); return o && o.n === u.leaf.n && o.page === u.page && Math.abs(o.x - x) < 2 ? o : { n: u.leaf.n, page: u.page, x }; }); };
  const text = at ? says(at.page) : '';
  return (
    <div ref={box} className="shop-riffle" style={{ left: AREA.x, top: AREA.y, width: AREA.w, height: AREA.h }} onPointerMove={(e) => { if (e.pointerType === 'mouse') place(e); }} onPointerLeave={() => { setAt(null); rest.current = setTimeout(() => setNear(false), 260); }} onWheel={onWheel} onClick={() => { if (at) open(at.page); }} aria-hidden="true">
      {near && im && all.map((f) => <div key={f.n} className={cx('leaf', at?.n === f.n && 'up')} style={{ left: f.x - AREA.x, top: f.y - AREA.y - UP, width: f.w, height: f.h + UP, zIndex: f.n * 2 + 1 }}><Sleeve im={im} f={f} dim={dim} /></div>)}
      {at && text && im && <div key={at.n} className="slip divider" style={{ left: Math.max(all[at.n].x + 6, Math.min(all[at.n].x + all[at.n].w - 78, at.x - 36)) - AREA.x, top: all[at.n].y - AREA.y - UP - 27, height: 27 + Math.min(18, UP + all[at.n].h - 2), zIndex: at.n * 2 }}><span>{text}</span></div>}
    </div>
  );
}
function Sleeve({ im, f, dim }: { im: ImageBitmap; f: Leaf; dim: boolean }) { const ref = useRef<HTMLCanvasElement>(null); useEffect(() => { cut(ref.current!, im, f, dim); }, [im, f, dim]); return <canvas ref={ref} style={{ width: f.w, height: f.h + UP }} />; }
