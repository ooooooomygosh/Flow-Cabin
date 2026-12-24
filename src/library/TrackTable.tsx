// The long list of songs. Drawn as a window over any number of rows; one handler each for clicks, keys and drags.
import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { Icon, cx, openMenu } from '../ui/index.tsx';
import { player, toggle, type PlayerState } from '../player/index.ts';
import { mmss } from '../lib/format.ts';
import type { Track } from '../shared/types.ts';
import { Art, Level, link, People, reveal, sleeveOf, useBox, useCursor, useRestore, useTakeFocus, useWindow } from './kit.tsx';
import { pickRows, type TrackSort } from './model.ts';
import { playList, toAlbum, trackMenu, whyNot } from './actions.ts';
import { pickUp } from './carry.tsx';
import { useReorder } from './reorder.ts';
import { toggleHeart, useHearted } from './store.ts';

const ROW = 48;
interface RowProps { t: Track; i: number; sel: boolean; cur: boolean; on: boolean; album: boolean; uid: string; /** While songs are picked for a list: is it in there? */ inside?: boolean }
const Row = memo(function Row({ t, i, sel, cur, on, album, uid, inside }: RowProps) {
  const heart = useHearted(t.id), no = whyNot(t);
  return (
    <div id={`${uid}-${i}`} className={cx('lib-row', sel && 'sel', cur && 'cur', on && 'on', no && 'no')} role="row" aria-selected={sel}>
      <span className="pic"><Art {...sleeveOf(t)} />{on ? <Level /> : !no && <span className="p"><Icon name="play" size={16} /></span>}</span>
      <b className="clip" title={t.title}>{t.title}</b>
      {no ? <span className="clip why">{no}</span> : <People names={t.artists} />}
      {album && <span className="clip">{t.album && (t.albumId ? <span className="lib-link" title={t.album} {...link(() => toAlbum(t.albumId!))}>{t.album}</span> : t.album)}</span>}
      {inside != null ? <span className={cx('h plus', inside && 'on')} data-act="pick" role="button" aria-pressed={inside} aria-label={inside ? `拿出《${t.title}》` : `加进《${t.title}》`}><Icon name={inside ? 'check' : 'plus'} size={17} /></span>
        : <span className={cx('h', heart && 'on')} data-act="heart" role="button" aria-label={heart ? '取消喜欢' : '喜欢'}><Icon name={heart ? 'heartFull' : 'heart'} size={16} /></span>}
      <span className="num len">{mmss(t.duration)}</span>
    </div>
  );
});

export interface TableProps {
  tracks: Track[]; from: PlayerState['from']; name: string; album?: boolean; focus?: boolean; /** Remember the scroll position under `name`. */ keep?: boolean;
  sort?: { by: TrackSort; desc: boolean; set: (by: TrackSort) => void };
  /** The playlist this table shows, when the person may change it. */
  list?: { id: string; move?: (from: number, to: number) => void; remove?: (ids: string[]) => void };
  /** Songs are being picked for a playlist: what is in it already, and putting more in. */
  pick?: { inside: ReadonlySet<string>; put: (tracks: Track[]) => void };
}
const COLS: [TrackSort, string][] = [['title', '歌名'], ['artist', '歌手'], ['album', '专辑'], ['duration', '时长']];
const NONE: ReadonlySet<number> = new Set();

export function TrackTable({ tracks, from, name, album = true, focus, keep = true, sort, list, pick }: TableProps) {
  const host = useRef<HTMLDivElement>(null), box = useBox(), [a, b] = useWindow(host, tracks.length, ROW, 6), now = player.use((s) => s.queue[s.index]?.id);
  const [sel, setSel] = useState<ReadonlySet<number>>(NONE), anchor = useRef(-1); useRestore(name, keep); useTakeFocus(host, focus);
  useEffect(() => { setSel(NONE); anchor.current = -1; }, [tracks]);
  const chosen = useCallback((i: number) => (sel.has(i) ? [...sel].sort((x, y) => x - y).map((k) => tracks[k]).filter(Boolean) : [tracks[i]]), [sel, tracks]);
  /** One click plays, and on the song that is on it pauses and goes on. Rows are marked with shift or cmd, with the arrows, and by taking hold of one. */
  const hear = (i: number) => { if (tracks[i].id === now) toggle(); else playList(tracks, i, from); }, open = (i: number) => { if (sel.size > 1 && sel.has(i)) playList(chosen(i), 0, { kind: 'tracks', title: '选中的歌' }); else hear(i); }, marks = (e: MouseEvent) => e.shiftKey || e.metaKey || e.ctrlKey;
  const c = useCursor({ count: tracks.length, cols: 1, show: (i) => reveal(box, host.current, i * ROW, ROW, 40), open, onMove: (i, e) => { const r = pickRows(sel, anchor.current, i, { shift: e.shiftKey, cmd: false }); anchor.current = r.anchor; setSel(r.sel); } });
  const move = list?.move, re = useReorder({ host, count: tracks.length, cols: 1, dx: 1, dy: ROW, onMove: (f, t) => move?.(f, t) });
  const index = (e: { target: EventTarget }) => { const v = (e.target as Element).closest<HTMLElement>('[data-i]')?.dataset.i; return v == null ? -1 : Number(v); }, act = (e: MouseEvent) => (e.target as Element).closest<HTMLElement>('[data-act]')?.dataset.act;
  const choose = (i: number, e: MouseEvent) => { const r = pickRows(sel, anchor.current, i, { shift: e.shiftKey, cmd: e.metaKey || e.ctrlKey }); anchor.current = r.anchor; setSel(r.sel); c.setCur(i); };
  const hold = (i: number) => { if (!sel.has(i)) { setSel(new Set([i])); anchor.current = i; c.setCur(i); } return chosen(i); };
  const drop = (ids: string[]) => { list?.remove?.(ids); setSel(NONE); };
  const keys = (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); setSel(new Set(tracks.keys())); return; }
    if (e.key === 'Escape' && sel.size) { e.preventDefault(); setSel(NONE); c.setCur(-1); return; }
    if ((e.key === 'Backspace' || e.key === 'Delete') && list?.remove && sel.size) { e.preventDefault(); drop([...sel].map((i) => tracks[i].id)); return; }
    if (e.altKey && move && c.cur >= 0 && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { const to = c.cur + (e.key === 'ArrowUp' ? -1 : 1); if (to >= 0 && to < tracks.length) { e.preventDefault(); move(c.cur, to); c.setCur(to, true); } return; }
    c.onKeyDown(e);
  };
  const rows = useMemo(() => { const r = Array.from({ length: b - a }, (_, k) => a + k); if (re.from != null && (re.from < a || re.from >= b)) r.push(re.from); return r; }, [a, b, re.from]);
  return (
    <div className={cx('lib-table', !album && 'three', re.from != null && 'lib-moving')}>
      {sort && <div className="lib-cols"><span />{COLS.map(([k, label]) => <button key={k} type="button" className={cx(k, sort.by === k && 'on')} tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => sort.set(k)} aria-label={`按${label}排`}>{label}{sort.by === k && <Icon name="down" size={12} style={{ transform: sort.desc ? undefined : 'rotate(180deg)' }} />}</button>)}</div>}
      <div ref={host} className="lib-rows" role="grid" aria-multiselectable="true" aria-label="歌曲" aria-rowcount={tracks.length} tabIndex={0} aria-activedescendant={c.cur >= 0 ? `${name}-${c.cur}` : undefined} style={{ height: tracks.length * ROW }} onKeyDown={keys}
        onPointerDown={(e) => { const i = index(e); if (i < 0 || e.button) return; if (move) re.start(e, i); else pickUp(e, () => hold(i)); }}
        onClick={(e) => { const i = index(e); if (i < 0) return; const w = act(e); if (w === 'heart') toggleHeart(tracks[i]); else if (w === 'pick') pick?.put(chosen(i)); else if (marks(e)) choose(i, e); else if (e.detail < 2) { setSel(NONE); anchor.current = i; c.setCur(i); hear(i); } /* the second half of a double click would pause it again */ }}
        onContextMenu={(e) => { const i = index(e) >= 0 ? index(e) : c.cur; if (i < 0) return; if (!sel.has(i)) { setSel(new Set([i])); anchor.current = i; c.setCur(i); } const t = chosen(i); openMenu(e, trackMenu(e, t, { play: () => (t.length > 1 ? playList(t, 0, { kind: 'tracks', title: '选中的歌' }) : playList(tracks, i, from)), list: list?.id, more: list?.remove ? [{ label: '', line: true }, { label: t.length > 1 ? `拿出这 ${t.length} 首` : '从歌单里拿出', icon: 'minus', run: () => drop(t.map((x) => x.id)) }] : undefined })); }}>
        {rows.map((i) => { const t = tracks[i]; return t && <div key={t.id} data-i={i} className={cx('lib-slot', re.from === i && 'held')} style={{ top: i * ROW, height: ROW, ...re.style(i) }}><Row t={t} i={i} sel={sel.has(i)} cur={c.mark === i} on={now === t.id} album={album} uid={name} inside={pick?.inside.has(t.id)} /></div>; })}
      </div>
    </div>
  );
}
