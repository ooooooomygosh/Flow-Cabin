// A piece of clear glass on a page of its own: whatever lies behind it bends at the rim and comes to rest in the middle, where things are written. The same idea as the glass of the player in the cabin
// (src/app/dock/Lens.tsx), but it takes the colours of the song instead of the light of a room.
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { cx } from '../ui/index.tsx';

/** How wide the bent rim is, how far it looks aside, and how far the numbers of the small picture reach. */
const BEVEL = 24, PUSH = 36, FAR = 80;
/** Red: how far each point looks across, green: down, blue: how calm it is there. */
function bend(w: number, h: number, round: number): string {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!, d = g.createImageData(w, h), a = d.data, hw = w / 2, hh = h / 2, R = Math.min(round, hh, hw), B = Math.min(BEVEL, hh * .7);
  const box = (x: number, y: number) => { const qx = Math.abs(x - hw) - hw + R, qy = Math.abs(y - hh) - hh + R, mx = Math.max(qx, 0), my = Math.max(qy, 0); return (mx ** 2.4 + my ** 2.4) ** (1 / 2.4) + Math.min(Math.max(qx, qy), 0) - R; };
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const px = x + .5, py = y + .5, t = Math.max(0, Math.min(1, -box(px, py) / B)), e = 1 - t; let ox = 0, oy = 0;
    if (e > 0) { const nx = box(px + .7, py) - box(px - .7, py), ny = box(px, py + .7) - box(px, py - .7), l = Math.hypot(nx, ny) || 1, o = PUSH * (e ** 3.2 + .10 * e); ox = -nx / l * o; oy = -ny / l * o; }
    const s = Math.max(0, Math.min(1, (t - .04) / .96)); a[i] = 127.5 + ox / FAR * 255; a[i + 1] = 127.5 + oy / FAR * 255; a[i + 2] = s * s * (3 - 2 * s) * 255; a[i + 3] = 255;
  }
  g.putImageData(d, 0, 0); return c.toDataURL();
}
const made = new Map<string, string>(), bent = (w: number, h: number, r: number): string => { const k = `${w}x${h}x${r}`; let u = made.get(k); if (!u) { if (made.size > 24) made.clear(); made.set(k, (u = bend(w, h, r))); } return u; };
const Tone = ({ v, result }: { v: string; result: string }) => <feComponentTransfer result={result}><feFuncR type="table" tableValues={v} /><feFuncG type="table" tableValues={v} /><feFuncB type="table" tableValues={v} /></feComponentTransfer>;

export function Pane({ className, round = 24, children }: { className?: string; round?: number; children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), img = useRef<SVGFEImageElement>(null), id = `bend${useId().replace(/\W/g, '')}`;
  useEffect(() => {
    const el = box.current!, f = img.current!; let t: ReturnType<typeof setTimeout> | undefined, first = true;
    const see = () => { const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight); if (w < 20 || h < 16) return; f.setAttribute('width', String(w)); f.setAttribute('height', String(h)); clearTimeout(t); const put = () => f.setAttribute('href', bent(w, h, round)); if (first) { first = false; put(); } else t = setTimeout(put, 60); }; // while it grows the last one is stretched
    const o = new ResizeObserver(see); o.observe(el); see(); return () => { clearTimeout(t); o.disconnect(); };
  }, [round]);
  // In the middle bright things come through darker, so that white words can be read on any cover; at the rim, which holds no words, their light gathers.
  return <div ref={box} className={cx('gl', className)} style={{ borderRadius: round }}>
    <svg width="0" height="0" aria-hidden="true"><defs><filter id={id} x="0" y="0" width="100%" height="100%" filterUnits="objectBoundingBox" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
      <feImage ref={img} x="0" y="0" width="300" height="60" preserveAspectRatio="none" result="map" />
      <feGaussianBlur in="SourceGraphic" stdDeviation=".7" result="near" /><feDisplacementMap in="near" in2="map" scale={FAR} xChannelSelector="R" yChannelSelector="G" /><Tone v=".03 .20 .38 .55 .71 .86" result="clear" />
      <feGaussianBlur in="SourceGraphic" stdDeviation="8" result="soft" /><feDisplacementMap in="soft" in2="map" scale={FAR} xChannelSelector="R" yChannelSelector="G" /><feColorMatrix type="saturate" values="1.5" /><Tone v=".05 .19 .30 .39 .46 .51" result="calm" />
      <feColorMatrix in="map" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="core" /><feComposite in="calm" in2="core" operator="in" result="middle" />
      <feMerge><feMergeNode in="clear" /><feMergeNode in="middle" /></feMerge>
    </filter></defs></svg>
    <i className="gl-in" style={{ backdropFilter: `url(#${id})` }} />{children}
  </div>;
}
