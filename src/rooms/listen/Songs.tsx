// The songs of the record that is on, on a slip above its sleeve.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { openAlbum, trackMenu } from '../../library/index.tsx';
import { jump, play, playAlbum, player, useCurrent } from '../../player/index.ts';
import type { Album } from '../../shared/types.ts';
import { cx, openMenu } from '../../ui/index.tsx';
import { goesOn, sheet } from '../../library/rows.ts';
import { mapNow, onMap } from '../../scene/look.ts';
import { songsAt } from './place.ts';

/** Between the songs and the edge of the slip, above and below together. */
const RIM = 14, roomNow = () => Math.floor(songsAt(mapNow()).h - RIM);

export function Songs() {
  const now = useCurrent(), queue = player.use((s) => s.queue), index = player.use((s) => s.index), [album, setAlbum] = useState<Album | null>(null), list = useRef<HTMLOListElement>(null);
  useEffect(() => { let on = true; setAlbum(null); if (now?.albumId) void openAlbum(now.albumId).then((a) => { if (on) setAlbum(a); }); return () => { on = false; }; }, [now?.albumId]);
  const whole = !!album?.tracks?.some((t) => t.id === now?.id), songs = whole ? album!.tracks! : now?.albumId ? queue.filter((t) => t.albumId === now.albumId) : queue, at = whole || now?.albumId ? songs.findIndex((t) => t.id === now?.id) : index;
  const [room, setRoom] = useState(roomNow), [more, setMore] = useState(false), { row, high } = sheet(songs.length, room, 33, 30); useEffect(() => onMap(() => setRoom(roomNow())), []); useLayoutEffect(() => setMore(goesOn(list.current!)), [songs.length, high]);
  useEffect(() => { const b = list.current?.children[Math.max(0, at)] as HTMLElement | undefined; b?.scrollIntoView({ block: 'nearest' }); }, [at, songs.length]);
  useEffect(() => { list.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true }); }, []);
  const put = (i: number) => { if (i === at) { play(); return; } const q = queue.findIndex((t) => t.id === songs[i].id); if (q >= 0) jump(q); else if (whole) void playAlbum(album!, i); };
  const key = (e: KeyboardEvent) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); const b = [...list.current!.querySelectorAll('button')], i = b.indexOf(document.activeElement as HTMLButtonElement); b[Math.max(0, Math.min(b.length - 1, i + d))]?.focus(); };
  return <ol ref={list} className={cx('scroll', more && 'more')} style={{ height: high, '--row': `${row}px` } as CSSProperties} aria-label="曲目" onKeyDown={key} onScroll={(e) => setMore(goesOn(e.currentTarget))}>{songs.map((t, i) => <li key={`${t.id}${i}`}><button type="button" className={cx(i === at && 'on', t.playable === false && 'off')} aria-current={i === at || undefined} tabIndex={i === Math.max(0, at) ? 0 : -1} onClick={() => put(i)} onContextMenu={(e) => openMenu(e, trackMenu(e, [t], { hideAlbum: true }))}><i className="num">{whole ? t.no ?? i + 1 : i + 1}</i><b className="clip">{t.title}</b></button></li>)}</ol>;
}
