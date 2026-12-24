// One line of the song with the light moving through it: on the painting of a room, and on the desktop.
import { useLayoutEffect, useRef } from 'react';
import { cx } from '../ui/index.tsx';
import { lyricTime, onClock, running } from './clock.ts';
import { Fill, putText } from './fill.ts';
import type { LyricLine } from './types.ts';

/** `out`: it is on its way out. `under`: what is written small below it. */
export function Sung({ line, out, under, font, sized }: { line: LyricLine; out: boolean; under?: string; font: string; sized?: () => void }) {
  const box = useRef<HTMLDivElement>(null), text = useRef<HTMLDivElement>(null), gone = useRef(out); gone.current = out;
  useLayoutEffect(() => {
    const b = text.current!, f = line.words ? (b.replaceChildren(), new Fill(b, line.words)) : null; let raf = 0, later = 0;
    if (!f) putText(b, line.text); b.classList.toggle('ly-warm', !!f);
    const tick = () => { cancelAnimationFrame(raf); raf = 0; if (f?.paint(lyricTime(), false) && running() && !gone.current && !document.hidden) raf = requestAnimationFrame(tick); };
    const size = () => { if (gone.current) return; const l = box.current!; l.classList.remove('ly-long'); l.classList.toggle('ly-long', b.offsetHeight > parseFloat(getComputedStyle(b).fontSize) * 3.2); sized?.(); // three rows and more are set smaller
      f?.measure(parseFloat(getComputedStyle(b).fontSize), b.offsetWidth); tick(); };
    const ro = new ResizeObserver(() => { cancelAnimationFrame(later); later = requestAnimationFrame(size); }); ro.observe(box.current!); size(); const off = onClock(() => { if (!raf) tick(); });
    return () => { cancelAnimationFrame(raf); cancelAnimationFrame(later); ro.disconnect(); off(); };
  }, [line, font]); // eslint-disable-line
  return <div ref={box} className={cx('ly-line', out && 'ly-out')} aria-hidden={out}><div ref={text} className="ly-t" />{under && <div className="ly-t2">{under}</div>}</div>;
}
