// The same glass where no painting is behind it but a page: the browser bends the page itself. A small picture says how far every point looks aside (red: across, green: down)
// and how calm it is there (blue): the rim is lively where the light falls on it, though never so clear that a word of the page can be read in it a second time; the middle, where things are written, is still.
import { useEffect, useRef } from 'react';
import { dock, hold } from './body.ts';
import { ROUND } from './shape.ts';

const BEV = 15, PUSH = 30, FAR = 72, hill = (x: number, at: number, wide: number) => Math.exp(-(((x - at) / wide) ** 2));
/** The bend of a piece of glass of this size, as the shader has it. */
function bend(w: number, h: number): string {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!, d = g.createImageData(w, h), a = d.data, hw = w / 2, hh = h / 2, box = (x: number, y: number) => { const qx = Math.abs(x - hw) - hw + ROUND, qy = Math.abs(y - hh) - hh + ROUND, mx = Math.max(qx, 0), my = Math.max(qy, 0); return (mx ** 2.5 + my ** 2.5) ** .4 + Math.min(Math.max(qx, qy), 0) - ROUND; };
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const px = x + .5, py = y + .5, t = Math.max(0, Math.min(1, -box(px, py) / BEV)), e = 1 - t, deep = .6 + .7 * hill(px, w * .84, w * .16 + 30) * Math.max(0, (py - hh) / hh), s = Math.max(0, Math.min(1, (-box(px, py) / BEV / deep - .15) / .75)); let ox = (hw - px) * .010 * t, oy = (hh - py) * .07 * t, lit = 0;
    if (e > 0) { const nx = box(px + .7, py) - box(px - .7, py), ny = box(px, py + .7) - box(px, py - .7), l = Math.hypot(nx, ny) || 1, o = PUSH * (e ** 3 + .2 * e); ox -= nx / l * o; oy -= ny / l * o;
      const f = -(nx * .5 + ny * .87) / l; lit = .16 + .84 * (f > 0 ? f ** 1.3 * hill(px, w * .15, w * .2 + 50) : (-f) ** 1.3 * hill(px, w * .84, w * .16 + 50)); } // the lamp hangs on the upper left: there the rim takes its light in, and on the lower right it comes out again
    a[i] = 127.5 + ox / FAR * 255; a[i + 1] = 127.5 + oy / FAR * 255; a[i + 2] = (1 - (1 - s * s * (3 - 2 * s)) * lit) * 255; a[i + 3] = 255;
  }
  g.putImageData(d, 0, 0); return c.toDataURL();
}
/** By size, for as long as the app is open: each costs some milliseconds, and every page asks for the same few. */
const made = new Map<string, string>(), bent = (w: number, h: number): string => { const k = `${w}x${h}`; let u = made.get(k); if (!u) { if (made.size > 24) made.clear(); made.set(k, (u = bend(w, h))); } return u; };
/** How much of the light of the page comes through, from black to white. */
const Tone = ({ r, g, b, result }: { r: string; g: string; b: string; result: string }) => <feComponentTransfer result={result}><feFuncR type="table" tableValues={r} /><feFuncG type="table" tableValues={g} /><feFuncB type="table" tableValues={b} /></feComponentTransfer>;
function useBend(id: string) {
  const img = useRef<SVGFEImageElement>(null);
  useEffect(() => {
    const el = document.querySelector<HTMLElement>(`.lens.${id}`)!, f = img.current!; let t: ReturnType<typeof setTimeout> | undefined;
    const see = () => { const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight); if (w < 40 || h < 40) return; f.setAttribute('width', String(w)); f.setAttribute('height', String(h)); clearTimeout(t); t = setTimeout(() => f.setAttribute('href', bent(w, h)), 60); }; // while it grows the last one is stretched
    f.setAttribute('href', bent(380, 52)); const o = new ResizeObserver(see); o.observe(el); see(); return () => { clearTimeout(t); o.disconnect(); };
  }, [id]);
  // what is dark stays clear and keeps its own colour: on a blue page the glass is blue. Bright paper turns to amber in it, not to grey, and behind the words it never gets brighter than they need. The rim holds no words: there the light of the page gathers
  return <filter id={`bend-${id}`} x="0" y="0" width="100%" height="100%" filterUnits="objectBoundingBox" primitiveUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
    <feImage ref={img} x="0" y="0" width="380" height="52" preserveAspectRatio="none" result="map" />
    <feGaussianBlur in="SourceGraphic" stdDeviation="2.4" result="near" /><feDisplacementMap in="near" in2="map" scale={FAR} xChannelSelector="R" yChannelSelector="G" /><Tone r=".016 .212 .305 .475 .800 1.00" g=".014 .200 .250 .375 .655 .880" b=".012 .196 .230 .300 .520 .730" result="clear" />
    <feGaussianBlur in="SourceGraphic" stdDeviation="4.4" result="soft" /><feDisplacementMap in="soft" in2="map" scale={FAR} xChannelSelector="R" yChannelSelector="G" /><Tone r=".016 .206 .266 .322 .380 .440" g=".014 .194 .210 .240 .284 .328" b=".012 .190 .186 .180 .205 .236" result="calm" />
    <feColorMatrix in="map" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="core" /><feComposite in="calm" in2="core" operator="in" result="middle" />
    <feMerge><feMergeNode in="clear" /><feMergeNode in="middle" /></feMerge>
  </filter>;
}
export function Lens() {
  useEffect(() => { dock.size(innerWidth, innerHeight); }, []); const a = useBend('a'), b = useBend('b');
  return <><svg className="dk-bends" width="0" height="0" aria-hidden="true"><defs>{a}{b}</defs></svg><div className="lens a" ref={hold('lensA')}><div className="dk-pool"><i ref={hold('ripple')} /></div></div><div className="lens b" ref={hold('lensB')} /><i className="dk-bead" ref={hold('bead')} /></>;
}
