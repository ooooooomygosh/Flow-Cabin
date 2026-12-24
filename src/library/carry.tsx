// Songs picked up from a table: a small stack follows the pointer and the playlists come in from the right to take them.
import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from '../ui/index.tsx';
import { createStore } from '../lib/store.ts';
import type { Track } from '../shared/types.ts';
import { Art, Mosaic, sleeveOf } from './kit.tsx';
import { mosaic } from './model.ts';
import { queueUp } from './actions.ts';
import { HEARTS, addToPlaylist, library } from './store.ts';

const carry = createStore<{ tracks: Track[] | null }>({ tracks: null }); const at = { x: 0, y: 0 };
let paint: (() => void) | null = null;

export function pickUp(e: ReactPointerEvent, tracks: () => Track[]): void {
  if (e.button || e.shiftKey || e.metaKey || e.ctrlKey) return; const sx = e.clientX, sy = e.clientY; let live = false, over: Element | null = null;
  const mark = (el: Element | null) => { if (el === over) return; over?.classList.remove('over'); over = el; over?.classList.add('over'); };
  const move = (m: PointerEvent) => { at.x = m.clientX; at.y = m.clientY; if (!live) { if (Math.hypot(at.x - sx, at.y - sy) < 6) return; live = true; document.body.classList.add('lib-grabbing'); carry.set({ tracks: tracks() }); } paint?.(); mark(document.elementFromPoint(at.x, at.y)?.closest('[data-drop]') ?? null); };
  const end = (drop: boolean) => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel); removeEventListener('keydown', key, true); if (!live) return;
    document.body.classList.remove('lib-grabbing'); const to = over?.getAttribute('data-drop'), got = carry.get().tracks; mark(null); carry.set({ tracks: null });
    const swallow = (c: MouseEvent) => { c.stopPropagation(); c.preventDefault(); }; addEventListener('click', swallow, { capture: true, once: true }); setTimeout(() => removeEventListener('click', swallow, true), 60);
    if (drop && to && got?.length) { if (to === 'next') queueUp(got, 'next'); else addToPlaylist(to === 'new' ? null : to, got); }
  };
  const up = () => end(true), cancel = () => end(false), key = (k: KeyboardEvent) => { if (k.key === 'Escape' && live) { k.stopPropagation(); k.preventDefault(); end(false); } };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', cancel); addEventListener('keydown', key, true);
}

/** Mounted once by each page that has a table. */
export function Carry({ except }: { except?: string }) {
  const tracks = carry.use((s) => s.tracks), lists = library.use((s) => s.playlists), ghost = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!tracks) return; paint = () => { if (ghost.current) ghost.current.style.transform = `translate(${at.x + 14}px, ${at.y + 10}px)`; }; paint(); return () => { paint = null; }; }, [tracks]);
  if (!tracks) return null; const fixed: [string, string, IconName][] = [['next', '下一首放', 'next'], ['new', '新建歌单', 'plus'], ...(except === HEARTS ? [] : [[HEARTS, '喜欢的歌', 'heart'] as [string, string, IconName]])];
  return createPortal(<>
    <aside className="lib-tray scroll">{fixed.map(([id, label, icon]) => <div key={id} data-drop={id} className="slot"><span className="ic"><Icon name={icon} size={18} /></span><b className="clip">{label}</b></div>)}{lists.filter((p) => p.id !== except).map((p) => <div key={p.id} data-drop={p.id} className="slot"><Mosaic covers={mosaic(p.tracks)} title={p.title} px={96} /><b className="clip">{p.title}</b><span className="num">{p.tracks.length}</span></div>)}</aside>
    <div ref={ghost} className="lib-ghost"><Art {...sleeveOf(tracks[0])} /><b className="clip">{tracks.length > 1 ? `${tracks.length} 首歌` : tracks[0].title}</b></div>
  </>, document.body);
}
