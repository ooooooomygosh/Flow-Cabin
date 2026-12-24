// What hangs under the lowest ledge: a strip of paper with what one can do here besides choosing, and two brass arrows that turn the pages of the wall.
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { Icon } from '../../ui/index.tsx';
import { go } from '../../app/nav.ts';
import { Folders } from '../../library/Folders.tsx';
import { anyOne } from './state.ts';
import { below, type Wall } from './wall.ts';

/** Held down, the arrow goes through the pages quickly. */
function useHeld(turn: (d: number) => void) {
  const run = useRef(turn), t = useRef<ReturnType<typeof setTimeout>>(undefined); useEffect(() => { run.current = turn; }); const stop = () => clearTimeout(t.current); useEffect(() => stop, []);
  return (d: number) => ({ onPointerDown: (e: PointerEvent<HTMLButtonElement>) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); const again = () => { run.current(d); t.current = setTimeout(again, 90); }; run.current(d); stop(); t.current = setTimeout(again, 380); }, onPointerUp: stop, onPointerCancel: stop, onClick: (e: MouseEvent) => { if (!e.detail) run.current(d); } }); // a click without a pointer comes from the keyboard
}

export function Strip({ w, page, pages, turn, any }: { w: Wall; page: number; pages: number; turn: (d: number) => void; /** There is more than one to choose from. */ any: boolean }) {
  const hold = useHeld(turn), [adding, setAdding] = useState(false), room = below(w, pages);
  return (
    <>
      <div className="pin leaves shop-strip" style={{ left: w.left }}><div className="slip">
        <button type="button" className="say" onClick={() => go('library', { tab: 'shelf' })}>全部音乐</button>
        <button type="button" className="say" onClick={() => setAdding(true)}>添加音乐</button>
        {any && room.any && <button type="button" className="say" onClick={anyOne}>随便放一张</button>}
      </div></div>
      {adding && <Folders close={() => setAdding(false)} />}
      {pages > 1 && <div className="pin leaves shop-turn" style={{ left: w.right }}><button type="button" aria-label="上一页" disabled={!page} {...hold(-1)}><Icon name="chevron" size={26} style={{ transform: 'scaleX(-1)' }} /></button>{room.count && <span className="num">{page + 1} / {pages}</span>}<button type="button" aria-label="下一页" disabled={page === pages - 1} {...hold(1)}><Icon name="chevron" size={26} /></button></div>}
    </>
  );
}
