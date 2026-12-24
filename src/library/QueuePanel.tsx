// 接下来: what is on and what follows, beside whatever page is open.
import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button, Icon, IconButton, cx, openMenu } from '../ui/index.tsx';
import { go, nav } from '../app/nav.ts';
import { clearUpcoming, jump, moveInQueue, player, removeAt } from '../player/index.ts';
import { toast } from '../lib/bus.ts';
import { mmss } from '../lib/format.ts';
import type { Track } from '../shared/types.ts';
import { Art, Level, link, People, reveal, Scroll, sleeveOf, useBox, useCursor, useWindow } from './kit.tsx';
import { toAlbum, toPlaylist, trackMenu, whyNot } from './actions.ts';
import { useReorder } from './reorder.ts';
import { How } from './How.tsx';
import { follows, heights, topsOf } from './rows.ts';
import { HEARTS } from './store.ts';

export function QueuePanel() {
  const s = player.use((p) => ({ queue: p.queue, index: p.index, from: p.from })), now = s.queue[s.index] as Track | undefined, next = useMemo(() => s.queue.slice(s.index + 1), [s.queue, s.index]), from = s.from;
  const visit = from?.id && (from.kind === 'album' ? () => toAlbum(from.id!) : from.kind === 'playlist' ? () => toPlaylist(from.id!) : undefined), named = !!from && (from.kind === 'album' || (from.kind === 'playlist' && from.id !== HEARTS));
  return (
    <div className="lib-queue">
      <header><h2>接下来</h2>{next.length > 0 && <Button kind="quiet" onClick={() => { const n = next.length, undo = clearUpcoming(); toast(`拿掉了 ${n} 首`, { label: '撤销', run: undo }); }}>清空</Button>}<IconButton icon="close" label="收起" size={18} onClick={() => nav.set({ panel: null })} /></header>
      {now ? <>
        {from && <p className="from clip">来自{from.kind === 'playlist' && from.id !== HEARTS && '歌单'}{named ? '《' : /^\w/.test(from.title) && ' '}{visit ? <span className="lib-link" {...link(visit)}>{from.title}</span> : from.title}{named && '》'}</p>}
        <div className="now" onContextMenu={(e) => openMenu(e, trackMenu(e, [now]))}><span className="pic" {...(now.albumId ? link(() => toAlbum(now.albumId!)) : {})}><Art {...sleeveOf(now)} px={384} eager /></span><div><b className="clip" title={now.title}>{now.title}</b><People names={now.artists} /></div><Level /></div>
      </> : null}
      <Scroll>{next.length ? <Upcoming tracks={next} above={now} base={s.index + 1} /> : <section className="end">{now && <p>后面没有了</p>}<Button onClick={() => go('shop')}>{now ? '再挑一张' : '挑一张放上去'}</Button></section>}</Scroll>
      {now && <How />}
    </div>
  );
}
function Upcoming({ tracks, above, base }: { tracks: Track[]; above?: Track; base: number }) {
  const tops = useMemo(() => topsOf(heights(tracks, above)), [tracks, above]), high = (i: number) => tops[i + 1] - tops[i];
  const host = useRef<HTMLDivElement>(null), box = useBox(), [a, b] = useWindow(host, tracks.length, tops, 5), [sel, setSel] = useState(-1);
  // The same song may wait twice, so the key counts its appearances.
  const keys = useMemo(() => { const n = new Map<string, number>(); return tracks.map((t) => { const k = n.get(t.id) ?? 0; n.set(t.id, k + 1); return `${t.id}#${k}`; }); }, [tracks]);
  const re = useReorder({ host, count: tracks.length, cols: 1, dx: 1, dy: 1, tops, keys, onMove: (f, t) => { moveInQueue(base + f, base + t); setSel(t); c.setCur(t); } });
  const c = useCursor({ count: tracks.length, cols: 1, show: (i) => reveal(box, host.current, tops[i], high(i), 8), open: (i) => jump(base + i), onMove: setSel }), drop = (i: number) => { removeAt(base + i); setSel(-1); };
  const index = (e: { target: EventTarget }) => { const v = (e.target as Element).closest<HTMLElement>('[data-i]')?.dataset.i; return v == null ? -1 : Number(v); }, off = (e: { target: EventTarget }) => !!(e.target as Element).closest('[data-act]');
  const key = (e: KeyboardEvent) => { if ((e.key === 'Backspace' || e.key === 'Delete') && c.cur >= 0) { e.preventDefault(); drop(c.cur); return; } if (e.altKey && c.cur >= 0 && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { const to = c.cur + (e.key === 'ArrowUp' ? -1 : 1); if (to >= 0 && to < tracks.length) { e.preventDefault(); moveInQueue(base + c.cur, base + to); c.setCur(to, true); setSel(to); } return; } c.onKeyDown(e); };
  const rows = Array.from({ length: b - a }, (_, k) => a + k); if (re.from != null && !rows.includes(re.from)) rows.push(re.from);
  return (
    <div ref={host} className={cx('lib-rows', re.from != null && 'lib-moving')} role="listbox" tabIndex={0} aria-label="接下来" aria-activedescendant={c.cur >= 0 ? `queue-${c.cur}` : undefined} style={{ height: tops[tracks.length] }} onKeyDown={key}
      onPointerDown={(e) => { const i = index(e); if (i >= 0 && !e.button && !off(e)) re.start(e, i); }} onClick={(e) => { const i = index(e); if (i < 0) return; if (off(e)) drop(i); else if (e.detail < 2) { setSel(-1); c.setCur(-1); jump(base + i); } }}
      onContextMenu={(e) => { const i = index(e) >= 0 ? index(e) : c.cur; if (i < 0) return; setSel(i); openMenu(e, [...trackMenu(e, [tracks[i]], { play: () => jump(base + i) }), { label: '', line: true }, { label: '不放这首', icon: 'minus', run: () => drop(i) }]); }}>
      {rows.map((i) => { const t = tracks[i], up = i ? tracks[i - 1] : above, same = t && follows(t, up), who = t && (whyNot(t) ?? (t.artists.join(' / ') || '未知歌手')); return t && <div key={keys[i]} id={`queue-${i}`} data-i={i} role="option" aria-selected={sel === i} className={cx('lib-slot', re.from === i && 'held')} style={{ top: tops[i], height: high(i), ...re.style(i) }}><div className={cx('lib-row small', same && 'same', sel === i && 'sel', c.mark === i && 'cur', whyNot(t) && 'no')}>{same ? <span className="no num">{i + 1}</span> : <Art {...sleeveOf(t)} />}<span className="two"><b className="clip">{t.title}</b>{(!same || whyNot(t) || t.artists.join() !== up!.artists.join()) && <span className="clip">{who}</span>}</span><span className="num len">{mmss(t.duration)}</span><span className="h x" data-act="drop" role="button" aria-label="不放这首"><Icon name="close" size={14} /></span></div></div>; })}
    </div>
  );
}
