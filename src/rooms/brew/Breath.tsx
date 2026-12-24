// One slow minute: the ribbon of steam over the mug rises and thins, one breathes with it, and the word stands on its tip.
import { useEffect, useRef, useState } from 'react';
import { wake } from '../../scene/look.ts';
import { Pin } from '../../scene/pin.tsx';
import { breathAt } from './pot.ts';

/** Shared with the steam: how strong it is now, and where its tip is, in the picture. */
export const breath = { k: .3, tip: 580 };
const REST = 580, WORD = 34;
export function Breath({ onEnd }: { onEnd: () => void }) {
  const [word, setWord] = useState<{ n: number; way: 'in' | 'out' } | null>(null), pin = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const from = performance.now() + 700; let id = 0, shown = '';
    const step = (now: number) => { const t = (now - from) / 1000, b = t < 0 ? { k: 0, way: 'in' as const, n: -1 } : breathAt(t); if (!b) { onEnd(); return; } breath.k = .3 + b.k; if (pin.current) pin.current.style.translate = `0 ${(breath.tip - REST).toFixed(1)}px`; wake(200); const at = `${b.n} ${b.way}`; if (b.n >= 0 && at !== shown) { shown = at; setWord({ n: b.n, way: b.way }); } id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step);
    // Any touch ends it, and does nothing else. The press is swallowed together with the click it would become.
    let done = false; const swallow = (e: Event) => { e.preventDefault(); e.stopPropagation(); }, end = (e: Event) => { swallow(e); if (done) return; done = true; if (e.type === 'pointerdown') addEventListener('click', swallow, { capture: true, once: true }); onEnd(); };
    addEventListener('pointerdown', end, true); addEventListener('keydown', end, true);
    return () => { cancelAnimationFrame(id); removeEventListener('pointerdown', end, true); removeEventListener('keydown', end, true); };
  }, []);
  return <Pin box={[827, REST - WORD - 45, 120, 90]} className="breath still"><div ref={pin}><p role="status" key={word ? `${word.n}${word.way}` : ''} className={word?.way}>{word && (word.way === 'in' ? '吸' : '呼')}</p></div></Pin>;
}
