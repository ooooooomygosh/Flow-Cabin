// What lies on the painting of the shop: sleeves on the ledges, names on the crates, one record by itself on the counter, a slip for the one she holds.
import { useEffect, useMemo, useRef, type KeyboardEvent, type MouseEvent } from 'react';
import { library } from '../../library/store.ts';
import { scene } from '../../scene/state.ts';
import { cx } from '../../ui/index.tsx';
import { useBounds, type Bounds } from './bounds.ts';
import { Slip } from './Slip.tsx';
import { ORDER, counter, inHand, keep, loosen, openCrate, play, refresh, release, rummage, tonightItem, type Crate } from './state.ts';
import { Sleeve, Wall, menuOf, press as take, useDwell } from './Wall.tsx';
import './shop.css';

const NAME: Record<Crate, string> = { mine: '我的唱片', lists: '歌单', online: '在线' };
/** They stand in the crates before the first record, as dividers do, and end at the rim: there the glass of the player does not reach them even when it is open. In a flat window the crates are out of sight: then they lie side by side in the row under the wall. */
const LABEL: Record<Crate, { x: number; w: number }> = { mine: { x: 252, w: 96 }, lists: { x: 602, w: 70 }, online: { x: 947, w: 70 } }, ROW: Record<Crate, number> = { mine: 452, lists: 560, online: 642 };

export function View() {
  const ref = useRef<HTMLDivElement>(null), b = useBounds(ref), style = scene.use((s) => s.style);
  // Whoever leaves with a record in her hands finds it there when coming back.
  useEffect(() => { loosen(); refresh(); }, []);
  // Escape puts the record back on the wall before it leads out of the shop. It has to come before the keys of the whole window.
  useEffect(() => { const key = (e: globalThis.KeyboardEvent) => { if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing || !counter.get().kept || document.querySelector('.menu, .dialog') || (e.target as Element).closest?.('input, .panel')) return; e.preventDefault(); if (counter.get().songs) counter.set({ songs: false }); else release(); }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, []);
  // A click leaves the focus where it was, so the arrows stay with the wall. Only writing and the open songs want it.
  const press = (e: MouseEvent) => { if ((e.target as Element).closest('label, .songs')) return; e.preventDefault(); const a = document.activeElement; if (a instanceof HTMLElement && ref.current!.contains(a)) a.blur(); };
  return <div ref={ref} className="shop" data-style={style} onMouseDown={press}>{b && <><Crates b={b} /><Wall b={b} />{b.right > 1600 && <Tonight />}<Slip b={b} /></>}</div>;
}

function Crates({ b }: { b: Bounds }) {
  const open = counter.use((s) => s.crate), y = Math.min(815, b.low - 40), row = y < 750;
  const keys = (e: KeyboardEvent) => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); const n = ORDER[(ORDER.indexOf(open) + d + 3) % 3]; openCrate(n); (e.currentTarget.children[ORDER.indexOf(n)] as HTMLElement).focus(); };
  return <div className="on-paper shop-crates" role="radiogroup" aria-label="哪一箱" onKeyDown={keys}>{ORDER.map((c) => <button key={c} type="button" role="radio" aria-checked={c === open} tabIndex={c === open ? 0 : -1} className={cx('slip', 'shop-label', c)} style={{ left: row ? ROW[c] : Math.max(LABEL[c].x, b.left + 12), top: row ? 648 : y, width: LABEL[c].w }} onClick={() => (c === open ? rummage() : openCrate(c))}><span>{NAME[c]}</span></button>)}</div>;
}

/** 今晚听这张: chosen by the day among what has not been heard for long. It leans on the books under the lamp. */
function Tonight() {
  const lib = library.use((s) => [s.shelf, s.local.albums, s.cabin]), item = useMemo(tonightItem, [lib]), s = counter.use((c) => ({ on: inHand(c)?.key, kept: c.kept?.key })), dwell = useDwell(), again = useRef(true); if (!item) return null;
  return <div className="shop-tonight" role="button" tabIndex={0} title={item.title} aria-label={`今晚听这张：${item.title}`} onPointerMove={dwell.move} onPointerEnter={(e) => { if (e.pointerType === 'mouse') dwell.over(item); }} onPointerLeave={dwell.stop} onClick={() => { dwell.stop(); take(item, again); }} onContextMenu={(e) => { again.current = false; keep(item); menuOf(e, item); }} onKeyDown={(e) => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); if (counter.get().kept?.key === item.key) void play(item); else keep(item); }}><Sleeve item={item} x={1550} y={752} size={102} band="今晚听这张" over={s.on === item.key} kept={s.kept === item.key} /></div>;
}
