// What the player is made of: the colours of a cover that has run, a record player, a cassette, a window into the cabin.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cx } from '../ui/index.tsx';
import { printed, wrap } from '../lib/sleeve.ts';
import type { MiniTrack } from '../mini/protocol.ts';
import { link, share } from './link.ts';
import { Fluid, Record } from './paint.ts';
import { DECK, armAt, reels, turnOf } from './shape.ts';

type Picture = HTMLImageElement | HTMLCanvasElement;
/** The cover as something that can be drawn; a record without one gets its cloth sleeve. */
async function pictureOf(t: MiniTrack): Promise<Picture> {
  if (t.cover) try { const i = new Image(); i.crossOrigin = 'anonymous'; i.decoding = 'async'; i.src = t.cover; await i.decode(); return i; } catch { /* then the cloth */ }
  return (await printed({ title: t.album ?? t.title, artist: t.artist })).full;
}
const keyOf = (t: MiniTrack | null | undefined) => (t ? t.cover ?? `${t.album ?? t.title}/${t.artist}` : '');
/** Hands a painter its picture, and tells it when to rest. Where nothing can draw there is the plain colour below. */
function usePainter<T extends Fluid | Record>(make: (c: HTMLCanvasElement) => T, track: MiniTrack | null, on: boolean) {
  const canvas = useRef<HTMLCanvasElement>(null), [it, setIt] = useState<T | null>(null), plays = link.use((l) => !!l.s?.playing), seen = link.use((l) => l.seen);
  useEffect(() => { let p: T; try { p = make(canvas.current!); } catch { return; } setIt(p); return () => { p.drop(); }; }, []); // eslint-disable-line
  const key = keyOf(track); useEffect(() => { if (!it || !track) return; let live = true; void pictureOf(track).then((p) => { if (live) it.show(p, key); }, () => {}); return () => { live = false; }; }, [it, key]); // eslint-disable-line
  useEffect(() => it?.set(plays, seen && on), [it, plays, seen, on]);
  return [canvas, it] as const;
}

/** The colours of the cover, run into each other. They drift while the music plays, slower than one notices. */
export function Run({ track, on }: { track: MiniTrack | null; on: boolean }) {
  const [canvas, it] = usePainter((c) => new Fluid(c), track, on);
  useLayoutEffect(() => { const el = canvas.current!, fit = () => it?.size(Math.round(el.clientWidth / 2), Math.round(el.clientHeight / 2)); fit(); const o = new ResizeObserver(fit); o.observe(el); return () => o.disconnect(); }, [it]); // eslint-disable-line -- half as many points are more than these colours need
  return <canvas ref={canvas} className={cx('pl-run', on && 'on')} aria-hidden="true" />;
}

/** A record player from above. It is as wide as the window; drawn out, its upper part slips out of sight. */
export function Deck({ track, w, h, ground, small, fade }: { track: MiniTrack | null; w: number; h: number; ground: string; small: boolean; fade: boolean }) {
  const [canvas, it] = usePainter((c) => new Record(c), track, true), arm = useRef<SVGGElement>(null), plays = link.use((l) => !!l.s?.playing), k = small ? h / 380 : Math.min(w, Math.max(h, w * .9)) / 400, x = small ? w / 2 : w / 2 - 6 * k, y = small ? h / 2 : h >= w * .96 ? h / 2 + 2 : h - (DECK.r + 22) * k, tall = fade ? h + 90 : h;
  useLayoutEffect(() => { const d = Math.min(2, devicePixelRatio); it?.lay([x / k, y / k], k * d, ground); it?.size(Math.round(w * d), Math.round(tall * d)); }, [it, w, tall, k, x, y, ground]);
  // The arm follows the song, half a degree a minute: once a second is plenty.
  useEffect(() => { const put = () => arm.current?.style.setProperty('transform', `rotate(${armAt(share(), plays)}deg)`); put(); if (!plays) return; const t = setInterval(put, 1000), off = link.subscribe((a, b) => { if (a.s !== b.s) put(); }); return () => { clearInterval(t); off(); }; }, [plays]);
  return <div className={cx('pl-deck', fade && 'fade')} style={{ height: tall }} aria-hidden="true">
    <canvas ref={canvas} style={{ width: w, height: tall }} />
    {!small && <svg viewBox="0 0 400 400" className={cx('pl-arm', plays && 'down')} style={{ width: 400 * k, height: 400 * k, left: x - DECK.x * k, top: y - DECK.y * k }}>
      <defs><linearGradient id="tube" x1="0" y1="-4" x2="0" y2="4" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#f4e6cb" /><stop offset=".4" stopColor="#c9b48f" /><stop offset="1" stopColor="#6d5c43" /></linearGradient><radialGradient id="base" cx=".34" cy=".28" r=".9"><stop offset="0" stopColor="#e9d8b8" /><stop offset=".5" stopColor="#a08c69" /><stop offset="1" stopColor="#4b3e2c" /></radialGradient></defs>
      <circle cx={DECK.pivot.x + 3} cy={DECK.pivot.y + 5} r="27" fill="#000" opacity=".34" /><circle cx={DECK.pivot.x} cy={DECK.pivot.y} r="26" fill="#2a2520" /><circle cx={DECK.pivot.x} cy={DECK.pivot.y} r="25" fill="none" stroke="#8c7a5b" strokeWidth=".8" opacity=".7" />
      <g style={{ transform: `translate(${DECK.pivot.x}px, ${DECK.pivot.y}px)` }}><g ref={arm} className="pl-tube">
        <g className="shade"><path d={TUBE} fill="none" stroke="#000" strokeWidth="7" strokeLinecap="round" /><rect x="186" y="4" width="34" height="17" rx="3" /><rect x="-46" y="-11" width="30" height="22" rx="4" /></g>
        <rect x="-46" y="-11" width="30" height="22" rx="4" fill="url(#tube)" /><path d="M-40-11v22M-35-11v22M-30-11v22" stroke="#3c3122" strokeWidth=".8" opacity=".5" />
        <path d={TUBE} fill="none" stroke="#6d5c43" strokeWidth="6.4" strokeLinecap="round" /><path d={TUBE} fill="none" stroke="#d8c39c" strokeWidth="4.4" strokeLinecap="round" /><path d={TUBE} fill="none" stroke="#fff3da" strokeWidth="1.1" strokeLinecap="round" transform="translate(0 -1.3)" opacity=".85" />
        <g transform="translate(188 8) rotate(19)"><rect x="-3" y="-7.500" width="34" height="15" rx="2.600" fill="#1c1916" /><rect x="-3" y="-7.500" width="34" height="15" rx="2.600" fill="none" stroke="#a48f69" strokeWidth=".7" /><rect x="20" y="-5.500" width="8" height="11" rx="1.200" fill="#b8a47e" /><path d="M4-3.500h11M4 0h11M4 3.500h11" stroke="#6d5c43" strokeWidth=".8" /></g>
        <circle r="13" fill="url(#base)" /><circle r="4.200" fill="#2a2219" opacity=".75" />
      </g></g>
    </svg>}
  </div>;
}
/** Out to the head with a gentle bend. */
const TUBE = 'M-18 0H112C150 0 158 5 192 9';

/** So much tape runs past the head in a second, and as large is a reel with all of it and with none: in the measure of the drawing. */
const RUNS = 26, FULL = 70, BARE = 26, HUBS = [101, 239] as const, AT = 105;
const teeth = Array.from({ length: 6 }, (_, i) => i * 60);
/** A cassette with the colours of the cover. The name of the song is written on it, and the tape goes from the left reel to the right one. */
export function Cassette({ track, dyes }: { track: MiniTrack | null; dyes: { ground: string; accent: string } }) {
  const left = useRef<SVGGElement>(null), right = useRef<SVGGElement>(null), a = useRef<SVGCircleElement>(null), b = useRef<SVGCircleElement>(null), plays = link.use((l) => !!l.s?.playing), seen = link.use((l) => l.seen), [name, setName] = useState<string[]>([]);
  useEffect(() => {
    let raf = 0, last = 0, turn = [0, 0]; const put = (dt: number) => { const r = reels(share(), FULL, BARE); turn = turn.map((t, i) => (t - turnOf(r[i], RUNS) * dt) % 360); a.current?.setAttribute('r', r[0].toFixed(1)); b.current?.setAttribute('r', r[1].toFixed(1)); [left, right].forEach((g, i) => { if (g.current) g.current.style.transform = `rotate(${turn[i].toFixed(1)}deg)`; }); };
    const tick = (now: number) => { raf = requestAnimationFrame(tick); if (now - last < 31) return; put(last ? Math.min(.1, (now - last) / 1000) : 0); last = now; }; // thirty places a second are plenty
    put(0); if (plays && seen && !matchMedia('(prefers-reduced-motion: reduce)').matches) raf = requestAnimationFrame(tick); const off = link.subscribe((x, y) => { if (x.s !== y.s && !plays) put(0); }); return () => { cancelAnimationFrame(raf); off(); };
  }, [plays, seen]);
  useEffect(() => { const g = document.createElement('canvas').getContext('2d')!, set = () => { g.font = '700 17px "Cabin Serif", "Songti SC", serif'; setName(track ? wrap(track.title, 246, 1, (s) => g.measureText(s).width) : []); }; set(); void document.fonts.ready.then(set); }, [track?.title]);
  return <svg viewBox="0 0 340 218" className="pl-cas" aria-hidden="true">
    <defs><clipPath id="hole"><rect x="62" y="75" width="216" height="60" rx="30" /></clipPath><linearGradient id="shell" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".17" /><stop offset=".12" stopColor="#fff" stopOpacity=".05" /><stop offset="1" stopColor="#000" stopOpacity=".22" /></linearGradient></defs>
    <rect x=".5" y=".5" width="339" height="217" rx="11" fill={dyes.ground} /><rect x=".5" y=".5" width="339" height="217" rx="11" fill="url(#shell)" /><rect x="1.500" y="1.500" width="337" height="215" rx="10" fill="none" stroke="#fff" strokeOpacity=".20" /><rect x="6.500" y="6.500" width="327" height="205" rx="7" fill="none" stroke="#000" strokeOpacity=".28" />
    <path d="M66 217.500 74 173q.700-4 4.700-4h182.600q4 0 4.700 4l8 44.500Z" fill="#000" fillOpacity=".16" stroke="#fff" strokeOpacity=".13" /><path d="M66 217.500 74 173q.700-4 4.700-4h182.600q4 0 4.700 4" fill="none" stroke="#000" strokeOpacity=".35" />
    {[[98, 199, 6.500], [242, 199, 6.500], [128, 203, 4], [212, 203, 4]].map(([x, y, r]) => <g key={x}><circle cx={x} cy={y} r={r} fill="#0b0908" /><circle cx={x} cy={y} r={r} fill="none" stroke="#fff" strokeOpacity=".16" strokeWidth=".8" /></g>)}
    {[[15, 15], [325, 15], [15, 203], [325, 203], [170, 199]].map(([x, y]) => <g key={`${x}/${y}`}><circle cx={x} cy={y} r="4.600" fill="#000" fillOpacity=".34" /><circle cx={x} cy={y} r="3.700" fill="#b8ab95" /><path d={`M${x - 2.4} ${y - 1.2}l4.800 2.400M${x - 1.2} ${y + 2.4}l2.400-4.800`} stroke="#2b251d" strokeWidth="1" /></g>)}
    <rect x="24" y="16" width="292" height="144" rx="5" fill="#efe5cf" /><path d="M24 47.500h292" stroke="#b9ab8c" strokeWidth=".8" />
    <path d="M24 108h292v12H24Z" fill={dyes.ground} /><path d="M24 123h292v7H24Z" fill={dyes.accent} /><path d="M24 133h292v3.500H24Z" fill={dyes.ground} opacity=".75" />
    <text x="38" y="39" fontSize="17" fontWeight="700" fill="#2a231b" fontFamily="var(--serif)">{name[0]}</text><text x="302" y="38.500" fontSize="14" fontWeight="700" fill="#2a231b" fontFamily="var(--serif)" textAnchor="end">A</text>
    <text x="38" y="64" fontSize="11" fill="#5d5140" fontFamily="var(--sans)">{track && cut(track.artist, 34)}</text>
    <rect x="58" y="71" width="224" height="68" rx="34" fill="#efe5cf" /><rect x="62" y="75" width="216" height="60" rx="30" fill="#17120e" />
    <g clipPath="url(#hole)">
      <rect x="62" y="75" width="216" height="60" fill="#2b231c" />{[a, b].map((r, i) => <g key={i}><circle ref={r} cx={HUBS[i]} cy={AT} r={BARE} fill="#1a1310" stroke="#4b3a2d" strokeWidth="1.200" /></g>)}
      <path d="M62 75h216v15H62Z" fill="#fff" opacity=".06" /><path d="M150 135l34-60h12l-34 60ZM204 135l34-60h5l-34 60Z" fill="#fff" opacity=".05" />
    </g>
    {[left, right].map((g, i) => <g key={i} style={{ transform: `translate(${HUBS[i]}px, ${AT}px)` }}><circle r="22" fill="#ece4d2" /><circle r="22" fill="none" stroke="#8d8069" strokeWidth=".8" /><circle r="14.500" fill="#17120e" /><g ref={g}>{teeth.map((t) => <path key={t} d="M-2.200-15.200h4.400v6.200q-2.200 1.200-4.400 0Z" fill="#ece4d2" transform={`rotate(${t})`} />)}<path d="M-1.200-20.500h2.400v3h-2.400Z" fill="#8d8069" /></g></g>)}
    <rect x="62" y="75" width="216" height="60" rx="30" fill="none" stroke="#000" strokeOpacity=".4" />
  </svg>;
}
const cut = (s: string, n: number) => { let w = 0, out = ''; for (const c of s) { w += c > '\u2000' ? 2 : 1; if (w > n) return `${out}…`; out += c; } return out; };
