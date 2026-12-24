// The house seen from outside, cut open: every room is a way in. Rooms where something is going on have their lights on.
import { useEffect, useRef, useState } from 'react';
import type { SceneId } from '../../stage/types.ts';
import { SCENES, been, go, nav } from '../../app/nav.ts';
import { theStage, wake, shown } from '../../scene/look.ts';
import { every } from '../../scene/beat.ts';
import { hourNow, lightAt, scene } from '../../scene/state.ts';
import { Card } from '../../scene/pin.tsx';
import { effect } from '../../ambience/index.ts';
import { createStore } from '../../lib/store.ts';
import { isFirstStart } from '../../lib/persist.ts';
import type { Room, Thing } from '../types.ts';
import { ROOMS } from '../index.ts';
import { WAYS, floor, neighbour, type Outlines } from './ways.ts';
import './house.css';

/** The room pointed at: in the picture, with the arrows, or by its name in the strip. */
const near = createStore<{ at: SceneId | null }>({ at: null });
let leaving: ReturnType<typeof setTimeout> | undefined;
const isRoom = (id: string | null): id is SceneId => (SCENES as (string | null)[]).includes(id);
/** Between two rooms lies a beam: crossing it does not put the light out. */
export function hover(id: string | null): void {
  clearTimeout(leaving); if (!isRoom(id)) { if (near.get().at) leaving = setTimeout(() => point(null), 130); return; }
  point(id);
}
function point(at: SceneId | null): void {
  if (at === near.get().at) return; near.set({ at }); const st = theStage(); if (at) void st?.warm(at, shown.get().style);
  if (st && shown.get().at === 'house') house.live!(st); wake();
}

function View() {
  const at = near.use((s) => s.at), things = shown.use((s) => s.art?.things) as Outlines | undefined, first = isFirstStart() && !nav.use((s) => s.past).length, bright = scene.use((s) => lightAt(hourNow(s.hour)) === 'day');
  const doors = useRef<Partial<Record<SceneId, HTMLButtonElement | null>>>({}), [, again] = useState(0);
  useEffect(() => { if (at) return every(1000, () => again((n) => n + 1)); }, [at]); // clocks in the rooms go on
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const way = WAYS[e.key], art = shown.get().art, t = e.target as Element | null; if (!way || !art || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.menu,.dialog') || t?.closest?.('input,textarea,[role=slider],.strip nav,.panel')) return;
      e.preventDefault(); const from = near.get().at, to = from ? neighbour(SCENES, art.things, from, way) : been.get().room; hover(to); doors.current[to]?.focus({ preventScroll: true });
    };
    addEventListener('keydown', key, true); // before the keys of the app: here the arrows walk through the house
    return () => { removeEventListener('keydown', key, true); clearTimeout(leaving); near.set({ at: null }); };
  }, []);
  if (!things) return null;
  const tab = at ?? been.get().room;
  return (
    <>
      <nav className="hs-doors" aria-label="房间">{SCENES.map((id) => { const q = things[id]; if (!q) return null; const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]), x = Math.min(...xs), y = Math.min(...ys);
        return <button key={id} type="button" ref={(el) => { doors.current[id] = el; }} tabIndex={id === tab ? 0 : -1} aria-label={`${ROOMS[id].name}，${ROOMS[id].note}`} style={{ left: x, top: y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }} onFocus={() => hover(id)} onBlur={() => hover(null)} onClick={() => go(id)} />; })}</nav>
      {at && things[at] ? <Name id={at} at={floor(things[at])} /> : first && things.door && <Card at={[floor(things.door)[0], 668]} side="above" gap={0} quiet className="slip hs-hello">{bright ? '回来了，水刚烧开' : '到家了，灯给你留着'}</Card>}
    </>
  );
}
/** A paper label on the beam under the room, like the one on a shelf. */
function Name({ id, at: [x, y] }: { id: SceneId; at: [number, number] }) {
  const { name, note, now } = ROOMS[id], on = now?.() ?? '';
  return <Card key={id} at={[x, y + 17]} side="above" gap={0} quiet className="slip hs-name"><p><b>{name}</b><span>{note}</span></p>{on && <em className="num clip">{on}</em>}</Card>;
}

const way = (id: SceneId): Thing => ({ label: () => null, run: () => go(id) });
export const house: Room = {
  id: 'house', name: '小屋', note: '每一间都能进去', View,
  things: { ...Object.fromEntries(SCENES.map((s) => [s, way(s)])), door: { label: () => '进门', run: () => { effect('switch'); go(been.get().room); } } },
  live(stage) { const { room } = been.get(), at = near.get().at; stage.wish.rooms = Object.fromEntries(SCENES.map((s) => [s, s === at ? 1 : ROOMS[s].now?.() ? .86 : s === room ? .6 : .27])); },
};
