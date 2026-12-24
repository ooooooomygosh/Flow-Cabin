// The small pen drawings of the weather, and the day as a line: sunrise, sunset, and where the sun or the moon stands.
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cx } from '../ui/index.tsx';
import type { Kind } from './weather.ts';
import { moonAt } from './sun.ts';

const CLOUD = 'M5.9 14.1a3.150 3.150 0 0 1-.4-6.250 4.500 4.500 0 0 1 8.650-1 3.700 3.700 0 0 1 .5 7.250z', HIGH = 'M5.9 11.900a2.900 2.900 0 0 1-.4-5.800 4.300 4.300 0 0 1 8.300-.9 3.400 3.400 0 0 1 .5 6.700z';
const slant = (xs: number[], y: number, h: number) => xs.map((x) => `M${x} ${y}l${-h * .34} ${h}`).join('');
/** The part of the moon one sees, in a circle of radius `r` round 0 0. */
export function moonShape(age: number, r: number): string { const lit = age < .5 ? 1 : 0, k = Math.cos(age * 2 * Math.PI); return `M0 ${-r}A${r} ${r} 0 0 ${lit} 0 ${r}A${Math.abs(k) * r || .01} ${r} 0 0 ${(k > 0) === !!lit ? 0 : 1} 0 ${-r}Z`; }
/** In a box of 20. Stars do not fit into it: a clear night is the moon. */
export function Glyph({ kind, night, size = 20 }: { kind: Kind; night?: boolean; size?: number }) {
  const sky = night ? <path className="full" d="M12.900 12.900A6 6 0 1 1 8.600 3.600a5 5 0 0 0 4.300 9.300Z" /> : null;
  return (
    <svg className="glyph" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      {kind === 'clear' && (sky ?? <><circle cx="10" cy="10" r="3.700" />{Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4 + .2, c = Math.cos(a), s = Math.sin(a), l = i % 2 ? 7.4 : 8.1; return <path key={i} d={`M${10 + c * 5.8} ${10 + s * 5.8}L${10 + c * l} ${10 + s * l}`} />; })}</>)}
      {kind === 'cloudy' && <>{night ? <path d="M17.300 7.600a4 4 0 0 1-4.500-5.300 4.300 4.300 0 0 0-2.700 2.300" /> : <path d="M9.900 4.500a3.500 3.500 0 1 1 5.900 3.600M12.900 1.200v-.7M16.400 2.500l.5-.5M17.900 5.900h.7" />}<path d="M5.300 16.600a2.900 2.900 0 0 1-.4-5.750 4.200 4.200 0 0 1 8.100-.9 3.400 3.400 0 0 1 .5 6.650z" /></>}
      {kind === 'overcast' && <><path d={CLOUD} /><path d="M8.200 17h8.300" /></>}
      {kind === 'fog' && <path d="M3 6.400q1.750-1.600 3.500 0t3.500 0 3.500 0 3.500 0M5 10.400q1.750-1.600 3.500 0t3.500 0 3.500 0M3 14.400q1.750-1.600 3.500 0t3.500 0 3.500 0 3.500 0" />}
      {(kind === 'drizzle' || kind === 'rain' || kind === 'storm' || kind === 'flurry' || kind === 'snow') && <path d={HIGH} />}
      {kind === 'drizzle' && <path d={slant([8.4, 12.6], 14.2, 2.8)} />}{kind === 'rain' && <path d={slant([7, 10.6, 14.2], 14, 4.200)} />}{kind === 'storm' && <path d={`M11 13.400l-2.100 3h2.700l-1.700 2.900${slant([6.6, 15], 14, 3.600)}`} />}
      {(kind === 'flurry' || kind === 'snow') && <g className="full">{(kind === 'flurry' ? [[7.8, 15], [12, 17]] : [[6.4, 14.700], [10, 17.200], [13.600, 14.700], [10.100, 13.900]]).map(([x, y]) => <circle key={x} cx={x} cy={y} r="1" />)}</g>}
    </svg>
  );
}

const W = 280, H = 78, FLOOR = 64, DAY_UP = 50, NIGHT_UP = 24;
/** Midnight to midnight. The day is a bow from sunrise to sunset, the night a lower one that goes on at the other side. `rise` and `set` are null where the sun stays up, or down (`up`). */
export function bow(h: number, rise: number | null, set: number | null, up: boolean): { y: number; sun: boolean } {
  if (rise === null || set === null) return { y: up ? .45 + .55 * Math.sin((h - 6) / 24 * 2 * Math.PI) * .5 + .275 : .3, sun: up };
  const wrap = (v: number) => ((v % 24) + 24) % 24, long = wrap(set - rise), on = wrap(h - rise); return on <= long ? { y: Math.sin(on / long * Math.PI), sun: true } : { y: Math.sin((on - long) / (24 - long) * Math.PI), sun: false };
}
export interface ArcProps { hour: number; /** Where the clocks are, when the hour is chosen by hand. */ real?: number | null; rise: number | null; set: number | null; up: boolean; at: number; say: string; onChange?: (h: number) => void }
export function Arc({ hour, real, rise, set, up, at, say, onChange }: ArcProps) {
  const ref = useRef<HTMLDivElement>(null), [drag, setDrag] = useState(false), X = (h: number) => h / 24 * W, Y = (h: number) => { const b = bow(h, rise, set, up); return FLOOR - b.y * (b.sun ? DAY_UP : NIGHT_UP); }, now = bow(hour, rise, set, up);
  const line = (sun: boolean) => { let d = '', pen = false; for (let i = 0; i <= 576; i++) { const h = i / 24, on = bow(h, rise, set, up).sun === sun; if (on) d += `${pen ? 'L' : 'M'}${X(h).toFixed(2)} ${Y(h).toFixed(2)}`; pen = on; } return d; };
  const move = (e: PointerEvent) => { const r = ref.current!.getBoundingClientRect(); onChange!(Math.max(0, Math.min(23.95, (e.clientX - r.left) / r.width * 24))); };
  const key = (e: KeyboardEvent) => { const d = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? .5 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -.5 : 0; if (!d) return; e.preventDefault(); e.stopPropagation(); onChange!((Math.round((hour + d) * 2) / 2 + 24) % 24); };
  const hand = onChange && { role: 'slider', tabIndex: 0, 'aria-label': '几点', 'aria-valuemin': 0, 'aria-valuemax': 24, 'aria-valuenow': Math.round(hour * 10) / 10, 'aria-valuetext': say, onKeyDown: key, onPointerUp: () => setDrag(false), onPointerCancel: () => setDrag(false), onPointerMove: (e: PointerEvent) => { if (drag) move(e); }, onPointerDown: (e: PointerEvent) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); setDrag(true); move(e); } } as const;
  return (
    <div ref={ref} className={cx('arc', !!onChange && 'free', drag && 'drag')} {...(hand ?? { role: 'img', 'aria-label': say })}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        <path className="floor" d={`M0 ${FLOOR + .5}H${W}`} /><path className="dark" d={line(false)} /><path className="bright" d={line(true)} />
        {[rise, set].map((h, i) => h !== null && <path key={i} className="mark" d={`M${X(((h % 24) + 24) % 24)} ${FLOOR - 3}v6`} />)}
        {real != null && <path className="real" d={`M${X(real)} ${FLOOR + 5}v5`} />}
        <g className="orb" transform={`translate(${Math.max(8, Math.min(W - 8, X(hour)))} ${Y(hour)})`}><circle className="hole" r="11" />{now.sun ? <circle className="sun" r="5.500" /> : <><circle className="new" r="5.500" /><path className="moon" d={moonShape(moonAt(at), 5.5)} /></>}</g>
      </svg>
    </div>
  );
}
