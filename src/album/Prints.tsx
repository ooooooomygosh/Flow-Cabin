// The shutter and the print that comes out at the lower left, in every room. Mounted once by the shell.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { onMap, theStage } from '../scene/look.ts';
import { cx } from '../ui/index.tsx';
import { isPlace, isScene, nav } from '../app/nav.ts';
import { album, inside, leave, openAlbum, out, watch } from './state.ts';
import type { Shot } from './model.ts';
import { Line, Print, smallOn } from './Print.tsx';
import './album.css';

let owner: symbol | null = null;
export function Prints() {
  const o = out.use(), [host, setHost] = useState<Element | null>(null); album.use((s) => s.photos); album.use((s) => s.cats);
  useEffect(() => { if (owner) return; const me = (owner = Symbol()); watch(); setHost(document.querySelector('.stage')); return () => { if (owner === me) owner = null; }; }, []); // mounted twice it still draws once
  if (!host) return null; const all = inside();
  return createPortal(<>{o.click > 0 && <div key={o.click} className="al-blink" />}{o.prints.map((p, i) => { const s = all.find((x) => x.id === p.id); return s && <Fresh key={p.id} shot={s} dark={p.fresh} old={i < o.prints.length - 1} />; })}</>, host);
}
/** Where the lower corner is taken, by the clock at the desk, a print stands somewhere else: behind the mug on the window sill. Its foot, in pixels of the painting. In the other places where one works the slip of paper may lie there, so the print hangs above it (`high`). */
const SILL: Partial<Record<string, [number, number]>> = { desk: [560, 556] };
/** It stays a while, longer under the pointer or while one writes on it, and then goes into the album. */
function Fresh({ shot, dark, old }: { shot: Shot; dark: boolean; old: boolean }) {
  const ref = useRef<HTMLDivElement>(null), [held, hold] = useState(false), [writing, setWriting] = useState(false), going = useRef(false), [sill] = useState(() => SILL[nav.get().view]), [high] = useState(() => !sill && isPlace(nav.get().view)), wide = Math.round(Math.max(196, Math.min(300, innerWidth * .155)));
  const go = () => {
    const el = ref.current; if (!el || going.current) return; going.current = true; const b = el.getBoundingClientRect(), st = theStage(), to = nav.get().view === 'days' && st ? st.toWindow(1095, 760) : null; // in the attic one sees where it goes
    const a = el.animate(to ? [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .7 }, { transform: `translate(${to[0] - b.left - b.width / 2}px, ${to[1] - b.top - b.height / 2}px) scale(.42, .2)`, opacity: 0 }] : [{ transform: 'none', opacity: 1 }, { transform: 'translateY(26px)', opacity: 0 }], { duration: to ? 560 : 320, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards' });
    a.onfinish = () => leave(shot.id);
  };
  useEffect(() => { if (held || writing) return; const t = setTimeout(go, old ? 0 : dark ? 6400 : 7600); return () => clearTimeout(t); }, [held, writing, old]); // eslint-disable-line
  useEffect(() => nav.subscribe((s) => { if (isScene(s.view) && (SILL[s.view] !== sill || isPlace(s.view) !== (high || !!sill))) go(); }), []); // eslint-disable-line -- one walks on to where it would lie in the way
  // Escape puts away what lies on top: the latest print, unless something was opened over it or one writes on it.
  useEffect(() => { if (old || writing) return; const on = (e: KeyboardEvent) => { if (e.key !== 'Escape' || e.isComposing || document.querySelector('[aria-modal="true"], .al-over')) return; e.preventDefault(); e.stopImmediatePropagation(); go(); }; addEventListener('keydown', on, true); return () => removeEventListener('keydown', on, true); }, [old, writing]); // eslint-disable-line
  useLayoutEffect(() => { if (!sill) return; const put = () => { const el = ref.current, st = theStage(); if (!el || !st) return; const [x, y] = st.toWindow(...sill); el.style.cssText = `left: ${Math.round(x - el.offsetWidth / 2)}px; top: ${Math.round(y - el.offsetHeight)}px; bottom: auto`; }; put(); return onMap(put); }, [sill]);
  return (
    <div ref={ref} className={cx('pin al-fresh', sill && 'sill', high && 'high')} onPointerEnter={() => hold(true)} onPointerLeave={() => hold(false)}>
      <Print shot={shot} width={wide} className="new" onPick={() => { leave(shot.id); openAlbum(shot.id); }} over={dark && <><i className="dev a" /><i className="dev b" /></>} foot={<><Line shot={shot} onWriting={setWriting} /><small className="num">{smallOn(shot)}，收进相册了</small></>} />
    </div>
  );
}
