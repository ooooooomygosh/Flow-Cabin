// The line of the song at the foot of the other rooms, written on the painting itself. It steps back where a slip of paper lies.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cx } from '../ui/index.tsx';
import { nav } from '../app/nav.ts';
import { mapNow, onMap, shown } from '../scene/look.ts';
import { footOf } from './foot.ts';
import { names } from '../lib/format.ts';
import { useCurrent } from '../player/index.ts';
import { lyricTime, onClock, running, useActive } from './clock.ts';
import { Fill, putText } from './fill.ts';
import { lyrics } from './state.ts';
import type { LyricLine } from './types.ts';
import './lyrics.css';

interface Item { key: number; line: LyricLine; out: boolean }

const NAMED = 4000;
/** With the controls away nothing in the room says what is on. A song that begins then gives its name, until its first line or for four seconds. */
function useName(): LyricLine | null {
  const t = useCurrent(), was = useRef(t?.id), [name, setName] = useState<LyricLine | null>(null);
  useEffect(() => {
    if (t?.id === was.current) return; was.current = t?.id; const { idle, panel } = nav.get();
    if (!t || !idle || panel) { setName(null); return; }
    setName({ start: 0, end: 0, text: `${t.title} · ${names(t.artists)}` }); const timer = setTimeout(() => setName(null), NAMED); return () => clearTimeout(timer);
  }, [t?.id]); // eslint-disable-line
  return name;
}

/** Does a piece of paper of the room lie where the words would be, or the glass with the row over the song, down to its foot? */
function covered(w: DOMRect): boolean {
  const quiet = nav.get().idle; for (const e of document.querySelectorAll<HTMLElement>('.pins .card, .desk-slip')) { if (quiet && e.classList.contains('leaves')) continue; const r = e.getBoundingClientRect(); if (r.width && r.left < w.right && r.right > w.left && r.top < w.bottom && (r.bottom > w.top || e.matches('.desk-slip'))) return true; } return false;
}

export function Subtitle() {
  const name = useName(), line = useActive().line ?? name, p = lyrics.use((s) => ({ font: s.font, translation: s.translation })), at = nav.use((s) => `${s.idle}${s.panel}`), n = useRef(0), ref = useRef<HTMLDivElement>(null), [items, setItems] = useState<Item[]>([]);
  // The line that leaves stays for its fade while the next one arrives.
  useLayoutEffect(() => {
    setItems((a) => [...a.slice(-1).map((x) => ({ ...x, out: true })), ...(line ? [{ key: ++n.current, line, out: false }] : [])]);
    const t = setTimeout(() => setItems((a) => (a.some((x) => x.out) ? a.filter((x) => !x.out) : a)), 340); return () => clearTimeout(t);
  }, [line]);
  /** Looked at once per line and when the controls come or go, never while something moves. */
  const look = useCallback(() => { const el = ref.current, now = el?.querySelector('.ly-line:not(.ly-out)'); if (el && now) el.classList.toggle('ly-yield', covered(now.getBoundingClientRect())); }, []);
  useEffect(() => { look(); const t = setTimeout(look, 640); return () => clearTimeout(t); }, [at, look]);
  // It is part of the painting and moves with it; letters are laid out anew once the picture rests.
  const room = shown.use((s) => s.at);
  useLayoutEffect(() => {
    const el = ref.current!; let k = 1, timer: ReturnType<typeof setTimeout> | undefined; const foot = () => footOf(room, mapNow(), { w: innerWidth, h: innerHeight });
    const put = () => { const f = foot(), s = mapNow().k / k; el.style.transform = `translate(${s === 1 ? Math.round(f.x) : f.x}px, ${s === 1 ? Math.round(f.y) : f.y}px) translateY(-100%) scale(${s})`; };
    const lay = () => { const f = foot(); k = mapNow().k; el.style.width = `${Math.floor(f.w)}px`; el.style.fontSize = `${f.size.toFixed(2)}px`; put(); look(); };
    lay(); const off = onMap(() => { put(); clearTimeout(timer); timer = setTimeout(lay, 150); }); return () => { off(); clearTimeout(timer); };
  }, [room, look]);
  return <div ref={ref} className={cx('ly-sub', `ly-${p.font}`)}>{items.map((x) => <Line key={x.key} line={x.line} out={x.out} translation={p.translation} font={p.font} sized={look} />)}</div>;
}

function Line({ line, out, translation, font, sized }: { line: LyricLine; out: boolean; translation: boolean; font: string; sized: () => void }) {
  const box = useRef<HTMLDivElement>(null), text = useRef<HTMLDivElement>(null), gone = useRef(out); gone.current = out;
  useLayoutEffect(() => {
    const b = text.current!, f = line.words ? (b.replaceChildren(), new Fill(b, line.words)) : null; let raf = 0, later = 0;
    if (!f) putText(b, line.text); b.classList.toggle('ly-warm', !!f);
    const tick = () => { cancelAnimationFrame(raf); raf = 0; if (f?.paint(lyricTime(), false) && running() && !gone.current && !document.hidden) raf = requestAnimationFrame(tick); };
    const size = () => { if (gone.current) return; const l = box.current!; l.classList.remove('ly-long'); l.classList.toggle('ly-long', b.offsetHeight > parseFloat(getComputedStyle(b).fontSize) * 3.2); sized(); // three rows and more are set smaller
      f?.measure(parseFloat(getComputedStyle(b).fontSize), b.offsetWidth); tick(); };
    const ro = new ResizeObserver(() => { cancelAnimationFrame(later); later = requestAnimationFrame(size); }); ro.observe(box.current!); size(); const off = onClock(() => { if (!raf) tick(); });
    return () => { cancelAnimationFrame(raf); cancelAnimationFrame(later); ro.disconnect(); off(); };
  }, [line, font]); // eslint-disable-line
  return <div ref={box} className={cx('ly-line', out && 'ly-out')} aria-hidden={out}><div ref={text} className="ly-t" />{translation && line.translation && <div className="ly-t2">{line.translation}</div>}</div>;
}
