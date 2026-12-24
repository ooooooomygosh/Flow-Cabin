// The record under the hand. A fine gold line in its rim shows how far the song is; it begins and ends at the tone arm.
// A click starts or stops the music, turning the record turns the song. The words on the wall show the place it stands at.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { holdLyrics } from '../../lyrics/index.tsx';
import { current, player, position, seek, toggle, useCurrent } from '../../player/index.ts';
import { theStage, wake } from '../../scene/look.ts';
import { every } from '../../scene/beat.ts';
import { Pin } from '../../scene/pin.tsx';
import { mmss } from '../../lib/format.ts';
import { cx } from '../../ui/index.tsx';
import { arc, onArc, share, turned, ON_RIM, RECORD as R } from './turn.ts';

const BOX = [R.x - 172, R.y - 60, 344, 120] as const;

export function Disc() {
  const t = useCurrent(), [near, setNear] = useState(false), [held, setHeld] = useState(false), root = useRef<HTMLDivElement>(null), at = useRef(0), grip = useRef<{ id: number; x: number; y: number; from: [number, number]; rim: boolean; moved: boolean } | null>(null);
  const long = () => player.get().duration || current()?.duration || 0;
  /** Written straight to the page: it follows the hand and the song. */
  const draw = (f: number) => {
    at.current = f; const el = root.current; if (!el) return; const [x, y, ox, oy] = onArc(f), tag = el.querySelector<HTMLElement>('.li-time')!, sec = f * long();
    el.querySelector('.gone')!.setAttribute('d', arc(0, f)); el.querySelector('.head')!.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
    tag.textContent = mmss(sec); tag.style.transform = `translate(${(x - BOX[0] + ox * 34).toFixed(1)}px, ${(y - BOX[1] + oy * 25).toFixed(1)}px) translate(-50%, -50%)`; el.setAttribute('aria-valuenow', String(Math.round(sec))); el.setAttribute('aria-valuetext', mmss(sec));
  };
  const show = () => { if (!grip.current?.moved) draw(long() ? Math.max(0, Math.min(1, position() / long())) : 0); };
  useEffect(() => { show(); if (near || held) return every(80, show); }, [near, held, t?.id]); // eslint-disable-line
  useEffect(() => player.subscribe((s, p) => { if (s.time !== p.time && !s.playing) show(); }), []); // eslint-disable-line
  useEffect(() => () => holdLyrics(null), []);

  const point = (e: PointerEvent): [number, number] | undefined => theStage()?.toPicture(e.clientX, e.clientY);
  const down = (e: PointerEvent) => { if (e.button) return; e.preventDefault(); const p = point(e); if (!p) return; e.currentTarget.setPointerCapture(e.pointerId); grip.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from: p, rim: Math.hypot((p[0] - R.x) / R.rx, (p[1] - R.y) / R.ry) > ON_RIM, moved: false }; };
  const move = (e: PointerEvent) => {
    const g = grip.current, p = g && point(e); if (!g || !p || g.id !== e.pointerId || !long()) return;
    if (!g.moved) { if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 4) return; show(); g.moved = true; setHeld(true); const st = theStage(); if (st) st.wish.playing = false; }
    const by = turned(g.from, p), f = Math.max(0, Math.min(1, g.rim ? share(p) : at.current + by / R.span)); g.from = p; // on the rim the gold follows the finger, further in it is turned
    const st = theStage(); if (st) st.spin += by; wake(); draw(f); holdLyrics(f * long());
  };
  const letGo = (keep: boolean) => { const g = grip.current; grip.current = null; if (!g?.moved) return; if (keep) seek(at.current * long()); holdLyrics(null); setHeld(false); const st = theStage(); if (st) st.wish.playing = player.get().playing; wake(); };
  const up = (e: PointerEvent) => { const g = grip.current; if (!g || g.id !== e.pointerId) return; if (g.moved) letGo(true); else { grip.current = null; toggle(); } };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); toggle(); return; } 
    const by = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, PageUp: 30, PageDown: -30 }[e.key]; if (!by) return; e.preventDefault(); e.stopPropagation(); seek(position() + by); show();
  };
  useEffect(() => { // Escape while turning: as if nothing had been touched
    if (!held) return; const off = (e: globalThis.KeyboardEvent) => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); letGo(false); }; addEventListener('keydown', off, true); return () => removeEventListener('keydown', off, true);
  }, [held]); // eslint-disable-line
  if (!t) return null;
  return (
    <Pin box={[...BOX]} className="li-disc-box still">
      <div ref={root} className={cx('li-disc', (near || held) && 'near', held && 'held')} role="slider" tabIndex={0} aria-label="唱到哪里" aria-valuemin={0} aria-valuemax={Math.round(long())} aria-valuenow={0} onKeyDown={key} onFocus={() => setNear(true)} onBlur={() => setNear(false)}>
        <svg viewBox={BOX.join(' ')} aria-hidden="true">
          <path className="way" d={arc(0, 1)} /><path className="gone" /><g className="head"><circle r="3.6" /></g>
          <ellipse className="hand" cx={R.x} cy={R.y + 3} rx={R.rx + 8} ry={R.ry + 9} onPointerEnter={() => { show(); setNear(true); }} onPointerLeave={() => setNear(false)} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => letGo(false)} onLostPointerCapture={() => { if (grip.current?.moved) letGo(false); }} />
        </svg>
        <span className="li-time num" />
      </div>
    </Pin>
  );
}
