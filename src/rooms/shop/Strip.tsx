// What hangs under the lowest ledge: a strip of paper to write on, and two brass arrows that turn the pages of the wall.
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { Icon, cx } from '../../ui/index.tsx';
import { go } from '../../app/nav.ts';
import { look } from '../../library/store.ts';
import { search } from '../../library/remote.ts';
import type { ShelfSort } from '../../library/model.ts';
import { door } from './door.ts';
import { counter, enter, find, start, type Crate } from './state.ts';
import type { Wall } from './wall.ts';

const HINT: Record<Crate, string> = { mine: '找一张', lists: '找歌单', online: '歌名或歌手' };
/** How the records stand, in the order the label goes through. */
const SORT: [ShelfSort, string][] = [['recent', '最近放上'], ['artist', '歌手'], ['year', '年份'], ['colour', '颜色']];
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** Held down, the arrow goes through the pages quickly. */
function useHeld(turn: (d: number) => void) {
  const run = useRef(turn), t = useRef<ReturnType<typeof setTimeout>>(undefined); useEffect(() => { run.current = turn; }); const stop = () => clearTimeout(t.current); useEffect(() => stop, []);
  return (d: number) => ({ onPointerDown: (e: PointerEvent<HTMLButtonElement>) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); const again = () => { run.current(d); t.current = setTimeout(again, 90); }; run.current(d); stop(); t.current = setTimeout(again, 380); }, onPointerUp: stop, onPointerCancel: stop, onClick: (e: MouseEvent) => { if (!e.detail) run.current(d); } }); // a click without a pointer comes from the keyboard
}

export function Strip({ w, page, pages, turn, order, pick }: { w: Wall; page: number; pages: number; turn: (d: number) => void; /** The order can be changed here. */ order: boolean; pick: () => void }) {
  const sort = look.use((l) => l.sort), ask = door.use((d) => d.ask), hold = useHeld(turn);
  const { q, crate } = counter.use((s) => ({ q: s.q, crate: s.crate })), ref = useRef<HTMLInputElement>(null), composing = useRef(false), [text, setText] = useState(q);
  useEffect(() => { if (!composing.current) setText(q); }, [q]);
  useEffect(() => { const key = (e: KeyboardEvent) => { if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return; e.preventDefault(); ref.current?.focus(); ref.current?.select(); }; addEventListener('keydown', key); return () => removeEventListener('keydown', key); }, []);
  // Somebody came in to look for something: the cursor is in the slip already.
  useEffect(() => { if (ask && enter()) { ref.current?.focus(); ref.current?.select(); } }, [ask]);
  const put = (v: string) => { setText(v); if (!composing.current) find(v); }, leave = () => ref.current?.blur();
  return (
    <>
      <div className="pin leaves shop-strip" style={{ left: w.left }}><div className="slip">
        <label className={cx(q && 'on')}><Icon name="search" size={20} />
          <input ref={ref} value={text} placeholder={HINT[crate]} aria-label={HINT[crate]} spellCheck={false} autoComplete="off" maxLength={60} onChange={(e) => put(e.target.value)} onCompositionStart={() => { composing.current = true; }} onCompositionEnd={(e) => { composing.current = false; put(e.currentTarget.value); }}
            onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === 'Escape') { e.preventDefault(); if (text) put(''); else leave(); } else if (e.key === 'ArrowDown') { e.preventDefault(); leave(); pick(); } else if (e.key === 'Enter') { e.preventDefault(); const c = counter.get(), words = c.q.trim().replace(/\s+/g, ' '); if (words && c.asked === words && c.kept) { leave(); void start(c.kept); } else if (words) search(words); else leave(); } }} />
          {text && <button type="button" className="say" aria-label="清空" onClick={() => { put(''); ref.current?.focus(); }}><Icon name="close" size={17} /></button>}</label>
        <button type="button" className="say all" onClick={() => go('library', { tab: 'shelf' })}>整理唱片架</button>
      </div></div>
      {(pages > 1 || order) && <div className="pin leaves shop-turn" style={{ left: w.right }}>
        {pages > 1 && <><button type="button" aria-label="上一页" disabled={!page} {...hold(-1)}><Icon name="chevron" size={26} style={{ transform: 'scaleX(-1)' }} /></button><span className="num">{page + 1} / {pages}</span><button type="button" aria-label="下一页" disabled={page === pages - 1} {...hold(1)}><Icon name="chevron" size={26} /></button></>}
        {order && <button type="button" className="slip shop-sort" title="换个顺序" onClick={() => { const n = SORT.findIndex(([id]) => id === sort); look.set({ sort: SORT[(n + 1) % SORT.length][0] }); counter.set({ first: 0, dir: 0 }); }}><span key={sort}>{SORT.find(([id]) => id === sort)![1]}</span></button>}
      </div>}
    </>
  );
}
