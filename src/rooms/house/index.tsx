// The yard: one sits out here before the house, and window after window lights up while one works. She is in; one sees the light she sits in.
// Every room of it is a way in: it lights up under the pointer and says its name, and a click goes there.
import { useEffect, useRef } from 'react';
import type { SceneId } from '../../stage/types.ts';
import { SCENES, go, nav } from '../../app/nav.ts';
import { NAMES } from '../../app/places.ts';
import { shown, theStage, wake } from '../../scene/look.ts';
import { Card } from '../../scene/pin.tsx';
import { createStore } from '../../lib/store.ts';
import { share } from '../../focus/share.ts';
import type { Room, Thing } from '../types.ts';
import { home, lit } from './windows.ts';
import { WAYS, neighbour, plate, type Outlines } from './ways.ts';
import './house.css';

/** While somebody comes home (src/app/arrive.ts) the windows follow that instead. */
export const coming: { k: number | null } = { k: null };
const INSIDE = SCENES.filter((id) => id !== 'house'), isRoom = (n: string | null): n is SceneId => (INSIDE as (string | null)[]).includes(n);

/** The room pointed at, in the picture or with the arrows. */
const near = createStore<{ at: SceneId | null }>({ at: null });
let leaving: ReturnType<typeof setTimeout> | undefined;
function point(at: SceneId | null): void {
  clearTimeout(leaving); if (at === near.get().at) return; near.set({ at }); const st = theStage(); if (at) void st?.warm(at, shown.get().style);
  if (st && shown.get().at === 'house') house.live!(st); wake();
}
/** Between two rooms lies a beam: crossing it does not put the light out. */
const over = (name: string | null): void => { if (isRoom(name)) point(name); else if (near.get().at) { clearTimeout(leaving); leaving = setTimeout(() => point(null), 130); } };

function View() {
  const at = near.use((s) => s.at), things = shown.use((s) => s.art?.things) as Outlines | undefined, last = useRef<SceneId>('desk'), doors = useRef<Partial<Record<SceneId, HTMLButtonElement | null>>>({}); if (at) last.current = at;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const way = WAYS[e.key], art = shown.get().art, here = document.activeElement; if (!way || !art || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || !here?.closest('.hs-doors')) return; // the arrows belong to the song until one has come to a room with Tab
      e.preventDefault(); e.stopPropagation(); const to = neighbour(INSIDE, art.things, last.current, way); doors.current[to]?.focus({ preventScroll: true }); point(to);
    };
    addEventListener('keydown', key, true); return () => { removeEventListener('keydown', key, true); clearTimeout(leaving); near.set({ at: null }); };
  }, []);
  if (!things) return null; const q = at && things[at];
  return (
    <>
      <nav className="hs-doors" aria-label="房间">{INSIDE.map((id) => { const o = things[id]; if (!o) return null; const xs = o.map((p) => p[0]), ys = o.map((p) => p[1]), x = Math.min(...xs), y = Math.min(...ys);
        return <button key={id} type="button" ref={(el) => { doors.current[id] = el; }} tabIndex={id === last.current ? 0 : -1} aria-label={NAMES[id]} style={{ left: x, top: y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) point(id); }} onBlur={() => over(null)} onClick={() => go(id)} />; })}</nav>
      {q && <Card key={at} at={plate(q)} side="above" gap={-15} quiet className="slip hs-name">{NAMES[at]}</Card>}
    </>
  );
}
const way = (id: SceneId): Thing => ({ label: () => null, can: () => !nav.get().arriving, run: () => go(id) });
export const house: Room = {
  id: 'house', name: '院子', note: '窗子一扇一扇亮起来，每一间都能进去', View, over,
  // The cat on the steps is a small one: she looks on, and no hand says that there is something to be had.
  things: { ...Object.fromEntries(INSIDE.map((s) => [s, way(s)])), door: { ...way('desk'), label: () => '进门' }, cat: { label: () => null, can: () => false } },
  live(stage) { const { at } = near.get(); stage.wish.rooms = { ...(coming.k == null ? lit(share()) : home(coming.k)), ...(at && { [at]: 1 }) }; },
};
