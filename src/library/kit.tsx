// Parts shared by the pages of the shelf: scrolling windows, sleeves, the level bars, the keyboard.
import { createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { cx } from '../ui/index.tsx';
import { nav } from '../app/nav.ts';
import { bridge } from '../bridge/index.ts';
import { cloth } from '../lib/sleeve.ts';
import { createStore } from '../lib/store.ts';
import { hourNow, lightAt, scene } from '../scene/state.ts';
import { thumb, type Thumb } from '../lib/thumb.ts';
import type { Track } from '../shared/types.ts';
import { levels, player } from '../player/index.ts';
import { range, rangeOf, step } from './model.ts';
import { toArtist } from './actions.ts';

// ---- scrolling -----------------------------------------------------------------------------------------------------
const Box = createContext<HTMLElement | null>(null);
export const useBox = () => useContext(Box);
/** The scroller of a page or panel. Lists inside it draw only what is in view. */
export function Scroll({ className, children, onEnd, busy }: { className?: string; children: ReactNode; /** Called when the end comes near. */ onEnd?: () => void; busy?: unknown }) {
  // Lists measure the scroller in their first layout effect, so they mount only once it exists.
  const [el, setEl] = useState<HTMLDivElement | null>(null), end = useRef(onEnd); end.current = onEnd;
  const near = useCallback(() => { if (el && end.current && el.scrollHeight - el.scrollTop - el.clientHeight < 700) end.current(); }, [el]);
  useEffect(() => { near(); }, [busy, near]); // a short first page may not fill the view
  return <div ref={setEl} className={cx('scroll lib-scroll', className)} onScroll={(e) => { if (e.target !== e.currentTarget) return; e.currentTarget.classList.toggle('moved', e.currentTarget.scrollTop > 2); near(); }}>{el && <Box value={el}>{children}</Box>}</div>;
}
const tops = new Map<string, number>();
/** Come back to where the list was left. `ready` is true once the list has its full height. */
export function useRestore(key: string, ready: boolean): void {
  const box = useBox();
  useLayoutEffect(() => {
    const b = box; if (!b || !ready) return; b.scrollTop = tops.get(key) ?? 0; b.classList.toggle('moved', b.scrollTop > 2);
    const save = () => { tops.delete(key); tops.set(key, b.scrollTop); if (tops.size > 60) tops.delete(tops.keys().next().value!); };
    b.addEventListener('scroll', save, { passive: true }); return () => b.removeEventListener('scroll', save);
  }, [key, ready, box]);
}
/** Which rows to draw. `row` is one height for all, or the list of row tops ending with the total. */
export function useWindow(host: RefObject<HTMLElement | null>, count: number, row: number | number[], extra = 3): [number, number] {
  const box = useBox(), [r, setR] = useState<[number, number]>([0, Math.min(count, 1)]);
  useLayoutEffect(() => {
    const b = box, el = host.current; if (!b || !el) return; let last: [number, number] = [-1, -1];
    const read = (now: boolean) => {
      const top = b.getBoundingClientRect().top - el.getBoundingClientRect().top, n = typeof row === 'number' ? range(top, b.clientHeight, row, count, extra) : rangeOf(row, top, b.clientHeight, extra);
      if (n[0] === last[0] && n[1] === last[1]) return; last = n; if (now) flushSync(() => setR(n)); else setR(n); // drawn in the same frame as the scroll
    };
    read(false); const scroll = () => read(true); b.addEventListener('scroll', scroll, { passive: true });
    const ro = new ResizeObserver(() => read(false)); ro.observe(b); if (b.firstElementChild) ro.observe(b.firstElementChild);
    return () => { b.removeEventListener('scroll', scroll); ro.disconnect(); };
  }, [box, host, count, row, extra]);
  return [Math.min(r[0], count), Math.min(r[1], count)];
}
export function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(0);
  useLayoutEffect(() => { const el = ref.current; if (!el) return; setW(el.clientWidth); const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); return () => ro.disconnect(); }, [ref]);
  return w;
}
export function useHeight(el: HTMLElement | null): number {
  const [h, setH] = useState(0);
  useLayoutEffect(() => { if (!el) return; setH(el.clientHeight); const ro = new ResizeObserver(() => setH(el.clientHeight)); ro.observe(el); return () => ro.disconnect(); }, [el]);
  return h;
}
/** Bring a row into view, clear of the edges. */
export function reveal(box: HTMLElement | null, host: HTMLElement | null, top: number, height: number, pad = 12): void {
  if (!box || !host) return; const at = host.getBoundingClientRect().top - box.getBoundingClientRect().top + top;
  if (at < pad) box.scrollTop += at - pad; else if (at + height > box.clientHeight - pad) box.scrollTop += Math.min(at - pad, at + height - box.clientHeight + pad);
}

/** Arrow keys inside a list. The list keeps the focus; the marked item is only drawn differently, so it may scroll out of the window. */
export function useCursor(o: { count: number; cols: number; show: (i: number) => void; open: (i: number) => void; menu?: (e: MouseEvent, i: number) => void; onMove?: (i: number, e: KeyboardEvent) => void }) {
  const [{ i: cur, keys }, set] = useState({ i: -1, keys: false }), at = cur < o.count ? cur : -1, setCur = (i: number, byKeys = false) => set({ i, keys: byKeys });
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget || ((e.metaKey || e.ctrlKey || e.altKey) && e.key !== 'Home' && e.key !== 'End')) return;
    if (e.key === 'Enter' && at >= 0) { e.preventDefault(); o.open(at); return; }
    if (at < 0 && o.count && /^Arrow(Down|Up|Right|Left)$/.test(e.key) && (o.cols > 1 || /Down|Up/.test(e.key))) { e.preventDefault(); setCur(0, true); o.show(0); o.onMove?.(0, e); return; }
    const n = step(e.key, at, o.count, o.cols); if (n == null) return; e.preventDefault(); setCur(n, true); o.show(n); o.onMove?.(n, e);
  };
  return { cur: at, /** The item to outline: only when the keyboard put the cursor there. */ mark: keys ? at : -1, setCur, onKeyDown };
}
/** Take the keyboard when a page opens and nothing else has it. */
export function useTakeFocus(ref: RefObject<HTMLElement | null>, ready = true): void {
  useEffect(() => { if (ready && (document.activeElement === document.body || !document.activeElement)) ref.current?.focus({ preventScroll: true }); }, [ref, ready]);
}
/** For things that are clicked but are not buttons: the space bar must keep pausing the music. */
export const link = (run: (e: MouseEvent) => void) => ({ role: 'link', onClick: (e: MouseEvent) => { e.stopPropagation(); run(e); }, onDoubleClick: (e: MouseEvent) => e.stopPropagation() });
export function People({ names, className }: { names: string[]; className?: string }) {
  if (!names.length) return <span className={cx('clip', className)}>未知歌手</span>;
  return <span className={cx('clip', className)} title={names.join(' / ')}>{names.map((n, i) => <span key={n + i}>{i > 0 && ' / '}<span className="lib-link" {...link(() => toArtist(n))}>{n}</span></span>)}</span>;
}

// ---- sleeves -------------------------------------------------------------------------------------------------------
const shown = new Set<string>();
/** A cover that never flickers when it scrolls back into view, and a printed cloth sleeve when there is no picture. Give the title of the album, not of the song: a record has one sleeve. */
export const Art = memo(function Art({ src: whole, title, artist, tint, className, style, eager, px = 384 }: { src?: string; title: string; artist?: string; tint?: string; className?: string; style?: CSSProperties; eager?: boolean; /** How large a copy will do. 0 is the picture itself. */ px?: Thumb | 0 }) {
  const small = thumb(whole, 384), src = px ? thumb(whole, px) : whole, first = !px && small !== src && !!small && shown.has(small); // the copy from the shelf stands in until the picture is there
  const [state, setState] = useState<{ src?: string; at: 'wait' | 'ok' | 'no' }>({ src, at: src ? (shown.has(src) ? 'ok' : 'wait') : 'no' }), [had] = useState(state.at === 'ok');
  const at = state.src === src ? state.at : src ? (shown.has(src) ? 'ok' : 'wait') : 'no';
  return (
    <div className={cx('lib-art', className)} style={{ background: at === 'no' ? cloth(title) : tint, ...style }}>
      {first && at !== 'no' && <img src={small} alt="" className="ok had" crossOrigin="anonymous" draggable={false} decoding="sync" />}
      {src && at !== 'no' && <img src={src} alt="" className={cx(at, had && 'had')} crossOrigin="anonymous" draggable={false} decoding={had ? 'sync' : 'async'} loading={eager ? 'eager' : 'lazy'} onLoad={() => { if (shown.size > 6000) shown.clear(); shown.add(src); setState({ src, at: 'ok' }); }} onError={() => setState({ src, at: 'no' })} />}
      {at === 'no' && <div className="lib-print" aria-hidden="true"><b>{title}</b>{artist && <i>{artist}</i>}<s>{[...title][0]}</s></div>}
    </div>
  );
});
/** A song in a list wears the sleeve of its record. */
export const sleeveOf = (t: Track) => ({ src: t.cover, title: t.album ?? t.title, artist: t.artists[0], px: 96 as Thumb });
/** Up to four sleeves side by side make the cover of a playlist. */
export function Mosaic({ covers, src, title, className, style, px }: { covers: string[]; src?: string; title: string; className?: string; style?: CSSProperties; px?: Thumb }) {
  if (src || covers.length < 2) return <Art src={src ?? covers[0]} title={title} className={className} style={style} px={px} />;
  return <div className={cx('lib-art lib-mosaic', `n${covers.length}`, className)} style={style}>{covers.map((c) => <Art key={c} src={c} title="" px={px} />)}</div>;
}

// ---- motion --------------------------------------------------------------------------------------------------------
const sight = createStore({ on: !document.hidden }); bridge.window.onVisible((on) => sight.set({ on }));
/** False while nobody can see the window. Whatever moves by itself stops then. */
export const useSight = (): boolean => sight.use((s) => s.on);

const bars = new Set<(v: number[]) => void>(); let raf = 0, drawn = 0;
/** Thirty times a second is as fine as anybody sees on bars of this size. */
function beat(t: number): void { raf = requestAnimationFrame(beat); if (t - drawn < 30) return; drawn = t; const l = levels(), v = [l.low, l.mid, l.high, l.rms].map((x) => Math.max(.14, Math.min(1, x * 1.15))); for (const f of bars) f(v); }
/** Four small bars that follow the music, still when it pauses. Read once however many are on screen. */
export function Level({ className }: { className?: string }) {
  const ref = useRef<HTMLSpanElement>(null), on = player.use((s) => s.playing), seen = useSight();
  useEffect(() => {
    const el = [...ref.current!.children] as HTMLElement[]; if (!seen) return; if (!on) { for (const b of el) b.style.transform = 'scaleY(.18)'; return; }
    const draw = (v: number[]) => { for (let i = 0; i < 4; i++) el[i].style.transform = `scaleY(${v[i].toFixed(3)})`; };
    bars.add(draw); if (bars.size === 1) raf = requestAnimationFrame(beat); return () => { bars.delete(draw); if (!bars.size) cancelAnimationFrame(raf); };
  }, [on, seen]);
  return <span ref={ref} className={cx('lib-level', className)} role="img" aria-label={on ? '正在播放' : '已暂停'}><i /><i /><i /><i /></span>;
}
/** The back wall of the shop: the same painted wood and one of its lamps. It follows the light and the hand of the rooms. */
export function useRoom() { return scene.use((s) => { const l = lightAt(hourNow(s.hour)); return { style: s.style, light: !s.lamp && l !== 'day' ? 'dim' : l }; }); }
/** A brass rail with everything on it. */
export const Rail = ({ style }: { style?: CSSProperties }) => <i className="lib-rail" style={style} />;
/** The frame of every page here. It gives way when a panel opens beside it. */
export function Page({ className, style, children, ref, wall }: { className?: string; style?: CSSProperties; children: ReactNode; ref?: RefObject<HTMLDivElement | null>; /** It hangs on the back wall of the shop. */ wall?: boolean }) {
  const beside = nav.use((s) => !!s.panel), room = useRoom();
  return <div ref={ref} className={cx('lib', beside && 'beside', wall && 'wall', className)} style={style} data-style={room.style} data-light={room.light}>{wall && <><i className="lib-wood" /><i className="lib-lamp" /></>}{children}</div>;
}
export const Lines = ({ n, className }: { n: number; className?: string }) => <div className={cx('lib-lines', className)} aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} style={{ width: `${16 + (i * 37) % 27}%` }} />)}</div>;
