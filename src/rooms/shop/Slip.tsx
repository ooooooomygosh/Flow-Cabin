// The slip that belongs to the record in her hands: what it is, its songs, and the way to the turntable.
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Card } from '../../scene/pin.tsx';
import { Icon, cx, openMenu } from '../../ui/index.tsx';
import { Level } from '../../library/kit.tsx';
import { explain, trackMenu, whyNot } from '../../library/actions.ts';
import { loadAlbum, loadPlaylist, peekAlbum, peekPlaylist, toggleShelf, useKept } from '../../library/store.ts';
import { mmss } from '../../lib/format.ts';
import { player, toggle } from '../../player/index.ts';
import type { Track } from '../../shared/types.ts';
import { counter, findArtist, inHand, isOn, keep, openSongs, play, playFrom } from './state.ts';
import { facts, named, songAt, type Item } from './stock.ts';
import { menuOf } from './Wall.tsx';
import type { Bounds } from './bounds.ts';

const known = (i: Item): Track[] | undefined => { const t = i.album ? peekAlbum(i.key)?.tracks : i.list ? i.list.tracks ?? peekPlaylist(i.list.id)?.tracks : undefined; return t?.length || i.list?.tracks ? t : undefined; };
/** Her hands end at HANDS, the record on the counter at COUNTER, the name on the last crate at CRATE, and the counter's record begins at EDGE: the slip stays below and to the right of them. */
const HANDS = 612, COUNTER = 758, CRATE = 1028, EDGE = 1486;
/** Height of the closed slip in window pixels. */
const LOW = 84;

/** Width of a line, in letters. */
const ems = (t: string): number => [...t].reduce((n, c) => n + (c > '\u2e80' ? 1 : .55), 0);

export function Slip({ b }: { b: Bounds }) {
  const s = counter.use((c) => ({ item: inHand(c), kept: !!c.kept, open: c.songs, words: c.q.trim() })), i = s.item, on = player.use((p) => !!i && isOn(i, p)), heart = useKept(i?.album && i.key);
  const [got, setGot] = useState<{ key: string; tracks?: Track[]; error?: string } | null>(null), tracks = useMemo(() => (i ? known(i) ?? (got?.key === i.key ? got.tracks : undefined) : undefined), [i, got]);
  // What comes from far away is only asked for once somebody keeps the record or opens its songs.
  useEffect(() => { if (!i || tracks || !(s.kept || s.open)) return; let live = true; const t = setTimeout(() => { const job = i.album ? loadAlbum(i.key) : i.list ? loadPlaylist(i.list.id) : null; job?.then((a) => { if (live) setGot({ key: i.key, tracks: a.tracks ?? [] }); }, (e: unknown) => { if (live) setGot({ key: i.key, error: explain(e, (i.album ?? i.list)!.source) }); }); }, 200); return () => { live = false; clearTimeout(t); }; }, [i, tracks, s.kept, s.open]);
  if (!i || (!i.album && !i.list)) return null;
  const z = Math.max(1, 1.3 * b.k), high = s.open || b.low - (LOW * z + 12) / b.k >= COUNTER, edge = high ? b.right - 12 / b.k : Math.min(EDGE, b.right - 12 / b.k), free = Math.floor((edge - CRATE) * b.k), flat = !s.open && free >= 390 * z, room = Math.floor((b.low - HANDS) * b.k) - 12, width = s.open ? Math.max(400, Math.min(530 * z, free)) : flat ? Math.min(430 * z, free) : Math.max(214, Math.min(326 * z, free));
  const line = facts(i, flat && free < 430 * z ? undefined : tracks), all = i.album?.artists.slice(0, 3) ?? [], people = s.open || ems(all.join(' / ')) <= 10 ? all : all.slice(0, 1), row = Math.round(ROW * z), mark = s.words && !named(i, s.words) ? songAt(tracks, s.words) : -1;
  const songs = s.open && (got?.key === i.key && got.error ? <p className="wait">{got.error}</p> : !tracks ? <p className="wait">正在翻曲目</p> : tracks.length ? <Songs key={i.key} i={i} tracks={tracks} row={row} mark={mark} /> : <p className="wait">{i.list ? '还没有歌' : '没找到歌'}</p>);
  return (
    <Card at={[high ? 3000 : EDGE, 3000]} side="left" gap={0} quiet className={cx('slip shop-slip', s.open && 'open', flat && 'flat')} style={{ '--z': z, width, height: s.open ? tall(room, tracks?.length ?? 0, row, 14 * z) : undefined } as CSSProperties}>
      {songs}
      <div className="in" onPointerEnter={() => { const c = counter.get(); if (!c.kept && c.over) keep(c.over); }} onContextMenu={(e) => menuOf(e, i)}>
        <header><h2 title={i.title}>{i.title}</h2>{i.album && <button type="button" className={cx('heart', heart && 'on')} aria-pressed={heart} aria-label={heart ? '取消收藏' : '收藏'} title={heart ? '取消收藏' : '收藏'} onClick={() => toggleShelf(i.album!)}><Icon name={heart ? 'heartFull' : 'heart'} size={Math.round(18 * z)} /></button>}</header>
        <p className="by">{people.length > 0 && <span className="who">{people.map((n, k) => <Fragment key={n}>{k > 0 && <s>/</s>}<button type="button" className="say clip" onClick={() => findArtist(n)}>{n}</button></Fragment>)}</span>}{line && <span className="num">{line}</span>}</p>
        <footer><button type="button" className="say" aria-expanded={s.open} onClick={() => openSongs(!s.open)}>{s.open ? '收起' : '看曲目'}</button><button type="button" className="do" onClick={() => void play(i)}>{on ? '去唱机' : '放上唱机'}</button></footer>
      </div>
    </Card>
  );
}

const ROW = 28;
/** As many whole rows as there is room for, never fewer than five. */
const tall = (room: number, n: number, row: number, rim: number) => row * Math.max(5, Math.min(Math.floor((room - rim) / row), Math.max(6, n))) + rim;
/** Rows of one height, and only the ones in view: a playlist may hold thousands. `mark` is the song that was looked for. */
function Songs({ i, tracks, row, mark }: { i: Item; tracks: Track[]; row: number; mark: number }) {
  const ref = useRef<HTMLDivElement>(null), now = player.use((p) => p.queue[p.index]?.id), [top, setTop] = useState(0), [cur, setCur] = useState(-1), a = Math.max(0, Math.floor(top / row) - 4), z = Math.min(tracks.length, a + 24);
  useLayoutEffect(() => { const n = mark >= 0 ? mark : tracks.findIndex((t) => t.id === now); if (n > 3) ref.current!.scrollTop = (n - 1) * row; }, [mark]); // eslint-disable-line -- when it opens, and for the next word that is looked for
  const run = (n: number) => { if (tracks[n].id === now) toggle(); else playFrom(i, tracks, n); };
  const keys = (e: KeyboardEvent) => { const d = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (e.key === 'Enter' && cur >= 0) { e.preventDefault(); run(cur); return; } if (!d) return; e.preventDefault(); const n = Math.max(0, Math.min(tracks.length - 1, cur + d)), el = ref.current!; setCur(n); if (n * row < el.scrollTop) el.scrollTop = n * row; else if ((n + 1) * row > el.scrollTop + el.clientHeight) el.scrollTop = (n + 1) * row - el.clientHeight; };
  const at = (e: { target: EventTarget }) => Number((e.target as Element).closest<HTMLElement>('[data-n]')?.dataset.n ?? -1);
  return (
    <div ref={ref} className="songs scroll" role="listbox" tabIndex={0} aria-label="曲目" aria-activedescendant={cur >= 0 ? `shop-song-${cur}` : undefined} onKeyDown={keys} onScroll={(e) => setTop(e.currentTarget.scrollTop)}
      onClick={(e) => { const n = at(e); if (n >= 0 && e.detail < 2) { setCur(-1); run(n); } }} onContextMenu={(e) => { const n = at(e); if (n >= 0) openMenu(e, trackMenu(e, [tracks[n]], { play: () => run(n) })); }}>
      <div style={{ height: tracks.length * row }}>{tracks.slice(a, z).map((t, k) => { const n = a + k, no = whyNot(t), live = t.id === now; return (
        <div key={`${n} ${t.id}`} id={`shop-song-${n}`} data-n={n} role="option" aria-selected={live} className={cx('song', live && 'on', n === cur && 'cur', n === mark && 'mark', no && 'no')} style={{ top: n * row, height: row }} title={no ?? undefined}><span className="n num">{live ? <Level /> : i.album ? t.no ?? n + 1 : n + 1}</span><b className="clip">{t.title}</b><span className="num">{mmss(t.duration)}</span></div>); })}</div>
    </div>
  );
}
