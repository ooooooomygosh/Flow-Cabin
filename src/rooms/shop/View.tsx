// What lies on the painting of the shelf: sleeves on the ledges, names on the crates, a slip for the one she holds.
import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { scene } from '../../scene/state.ts';
import { cx } from '../../ui/index.tsx';
import { useBounds, type Bounds } from './bounds.ts';
import { Slip } from './Slip.tsx';
import { counter, crates, loosen, openCrate, refresh, release, type Crate } from './state.ts';
import { Wall } from './Wall.tsx';
import { apart } from './wall.ts';
import './shop.css';

const NAME: Record<Crate, string> = { mine: '我的唱片', lists: '歌单', online: '网上' };
/** They stand in the crates before the first record, as dividers do, and end at the rim: there the glass of the player does not reach them even when it is open. In a flat window the crates are out of sight: then they lie side by side in the row under the wall. */
const LABEL: Record<Crate, { x: number; w: number }> = { mine: { x: 252, w: 96 }, lists: { x: 602, w: 70 }, online: { x: 947, w: 70 } }, ROW: Record<Crate, number> = { mine: 462, lists: 570, online: 652 };

export function View() {
  const ref = useRef<HTMLDivElement>(null), b = useBounds(ref), style = scene.use((s) => s.style);
  // Whoever leaves with a record in her hands finds it there when coming back.
  useEffect(() => { loosen(); refresh(); }, []);
  // Escape puts the record back on the wall before it leads out of the shop. It has to come before the keys of the whole window.
  useEffect(() => { const key = (e: globalThis.KeyboardEvent) => { if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || !counter.get().kept || document.querySelector('.menu, .dialog') || (e.target as Element).closest?.('input, .panel')) return; e.preventDefault(); if (counter.get().songs) counter.set({ songs: false }); else release(); }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, []);
  // A click leaves the focus where it was, so the arrows stay with the wall. Only the open songs want it.
  const press = (e: MouseEvent) => { if ((e.target as Element).closest('.songs')) return; e.preventDefault(); const a = document.activeElement; if (a instanceof HTMLElement && ref.current!.contains(a)) a.blur(); };
  return <div ref={ref} className="shop" data-style={style} onMouseDown={press}>{b && <><Crates b={b} /><Wall b={b} /><Slip b={b} /></>}</div>;
}

function Crates({ b }: { b: Bounds }) {
  const open = counter.use((s) => s.crate), all = crates(), y = Math.min(815, b.low - 40), row = y < 750, at = apart(all.map((c) => LABEL[c]), b.left);
  const keys = (e: KeyboardEvent) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); const n = all[(all.indexOf(open) + d + all.length) % all.length]; openCrate(n); (e.currentTarget.children[all.indexOf(n)] as HTMLElement).focus(); };
  return <div className="on-paper shop-crates" role="radiogroup" aria-label="哪一箱" onKeyDown={keys}>{all.map((c, i) => <button key={c} type="button" role="radio" aria-checked={c === open} tabIndex={c === open ? 0 : -1} className={cx('slip', 'shop-label', c)} style={{ left: row ? ROW[c] : at[i], top: row ? 648 : y, width: LABEL[c].w }} onClick={() => openCrate(c)}><span>{NAME[c]}</span></button>)}</div>;
}
