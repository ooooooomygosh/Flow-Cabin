// 唱片: every sleeve face out, or standing side by side with only the spines showing.
import { memo, useCallback, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { Icon, cx } from '../ui/index.tsx';
import { player, toggle } from '../player/index.ts';
import { readableOn, tintOf } from '../lib/tint.ts';
import { Art, Rail, reveal, useBox, useCursor, useHeight, useRestore, useTakeFocus, useWidth, useWindow } from './kit.tsx';
import { fit, hash, pack, type ShelfItem } from './model.ts';
import { albumMenu, playRecord, toAlbum, toArtist } from './actions.ts';
import { toFind } from '../rooms/shop/door.ts';
import { sources } from './remote.ts';
import { addFolder, know, library, look } from './store.ts';
import { toneOf, useTones } from './tones.ts';

/** Between two sleeves, for the rail and the names under it, and down to the next row. */
const GAP = 24, TEXT = 64, DROP = 26;

/** Open an album page. The sleeve that was clicked travels to its place on the page. */
export function openFrom(el: Element | null, a: ShelfItem): void {
  know([a]); const at = el?.querySelector('.lib-art')?.getBoundingClientRect(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!at || still || document.hidden) { toAlbum(a.id); return; }
  flushSync(() => toAlbum(a.id));
  // Only the sleeve is moved, and by its transform. A view transition would photograph the whole window first, a third of a second when the graphics card is cold.
  const big = document.querySelector<HTMLElement>('.lib-sleeve .big'), page = big?.closest<HTMLElement>('.page'); if (!big || !page) return;
  const to = big.getBoundingClientRect(), sleeve = big.parentElement!; page.style.animation = 'none'; sleeve.classList.add('fly');
  for (const x of page.querySelectorAll('.lib-open .right, .lib-open .left > :not(.lib-sleeve), .lib-more')) x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
  big.animate([{ transform: `translate(${at.left - to.left}px, ${at.top - to.top}px) scale(${at.width / to.width})` }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.22, .8, .24, 1)' }).onfinish = () => sleeve.classList.remove('fly');
}
/** The album whose record is on the deck now. */
export const useOnDeck = (): string | undefined => player.use((s) => s.queue[s.index]?.albumId);

const Sleeve = memo(function Sleeve({ a, size, end, on, live, mark, id }: { a: ShelfItem; size: number; end: boolean; on: boolean; live: boolean; mark: boolean; id: string }) {
  return (
    <div id={id} data-id={a.id} className={cx('lib-rec', end && 'end', on && 'on', mark && 'mark')} role="gridcell" aria-label={`${a.title}，${a.artists.join(' / ')}`} style={{ width: size }}>
      <div className="face" style={{ height: size }}>
        <i className="disc" /><span role="button" className="go" aria-label={`${live ? '暂停' : '播放'}《${a.title}》`}><Icon name={live ? 'pause' : 'play'} size={18} /></span>
        <Art src={a.cover} title={a.title} artist={a.artists[0]} tint={a.tint} />
      </div>
      <b className="clip">{a.title}</b><span className="clip"><span className="lib-link" data-artist={a.artists[0]}>{a.artists.join(' / ') || '未知歌手'}</span></span>
    </div>
  );
});
/** Clicks are read from the item under the pointer, so one handler serves thousands of sleeves. */
function pick(e: MouseEvent, items: ShelfItem[]): { a: ShelfItem; el: HTMLElement } | null { const el = (e.target as Element).closest<HTMLElement>('[data-id]'); const a = el && items.find((x) => x.id === el.dataset.id); return a ? { a, el } : null; }

/** A windowed grid of sleeves. Also used by the artist, album and search pages. */
export function Sleeves({ items, want = 200, name, focus, max }: { items: ShelfItem[]; want?: number; /** Remembers the scroll position under this name. */ name?: string; focus?: boolean; /** Show at most this many rows. */ max?: number }) {
  const host = useRef<HTMLDivElement>(null), box = useBox(), width = useWidth(host), { cols, size } = fit(width || 1360, want, GAP), row = size + TEXT + DROP;
  const rows = Math.min(max ?? Infinity, Math.ceil(items.length / cols)), count = Math.min(items.length, rows * cols), [a, b] = useWindow(host, rows, row, 2), deck = useOnDeck(), playing = player.use((s) => s.playing);
  useRestore(name ?? '', !!name && width > 0); useTakeFocus(host, focus && width > 0);
  const c = useCursor({ count, cols, show: (i) => reveal(box, host.current, Math.floor(i / cols) * row, row), open: (i) => openFrom(host.current!.querySelector(`[data-id="${CSS.escape(items[i].id)}"]`), items[i]) });
  const click = (e: MouseEvent) => {
    const hit = pick(e, items); if (!hit) return; const t = e.target as Element, artist = t.closest<HTMLElement>('[data-artist]')?.dataset.artist;
    if (t.closest('.go')) { if (hit.a.id === deck) toggle(); else void playRecord(hit.a); } else if (artist) toArtist(artist); else openFrom(hit.el, hit.a);
  };
  const uid = name ?? 'lib';
  return (
    <div ref={host} className="lib-grid" role="grid" tabIndex={0} aria-label="唱片" aria-rowcount={rows} aria-activedescendant={c.cur >= 0 ? `${uid}-${c.cur}` : undefined} style={{ height: width ? rows * row - DROP : undefined }} onKeyDown={c.onKeyDown} onClick={click} onPointerOver={(e) => { const hit = pick(e, items); if (hit) void tintOf(hit.a.cover); }}
      onContextMenu={(e) => { const hit = pick(e, items) ?? (c.cur >= 0 ? { a: items[c.cur] } : null); if (hit) albumMenu(e, hit.a); }}>
      {width > 0 && Array.from({ length: b - a }, (_, k) => a + k).map((r) => (
        <div key={r} className="row" role="row" aria-rowindex={r + 1} style={{ top: r * row, height: row - DROP, gap: GAP }}>
          <Rail style={{ top: size }} />{items.slice(r * cols, Math.min(count, (r + 1) * cols)).map((x, k) => <Sleeve key={x.id} id={`${uid}-${r * cols + k}`} a={x} size={size} end={cols > 1 && k === cols - 1} on={x.id === deck} live={playing && x.id === deck} mark={r * cols + k === c.mark} />)}
        </div>
      ))}
    </div>
  );
}

// ---- spines --------------------------------------------------------------------------------------------------------
const FOOT = 92;
/** A long album has a thicker sleeve. The small difference between equals keeps the row from looking printed. */
const thick = (a: ShelfItem) => 30 + Math.min(14, Math.round((a.trackCount ?? a.tracks?.length ?? 10) * .6)) + parseInt(hash(a.id).slice(-2), 36) % 5;

const Spine = memo(function Spine({ a, w, tall, x, left, tone, open, on, lean, id }: { a: ShelfItem; w: number; tall: number; x: number; left: boolean; tone?: string; open: boolean; on: boolean; lean: boolean; id: string }) {
  const paint = tone ?? '#2b2824';
  return (
    <div id={id} data-id={a.id} className={cx('lib-spine', open && 'open', left && 'left', on && 'on', lean && !open && 'lean')} role="gridcell" aria-label={`${a.title}，${a.artists.join(' / ')}`} style={{ left: x, width: w, height: tall }}>
      <div className="back" style={{ background: paint, color: tone ? readableOn(paint) : 'var(--text-2)' }}><b>{a.title}</b><i>{a.artists[0]}</i></div>
      {open && <div className="front" style={{ width: tall, height: tall }}><Art src={a.cover} title={a.title} artist={a.artists[0]} tint={paint} eager px={0} /></div>}
      {open && <p className="cap" style={{ width: tall }}><b className="clip">{a.title}</b><span className="clip">{[a.artists.join(' / '), a.year].filter(Boolean).join(' · ')}</span></p>}
    </div>
  );
});
export function Spines({ items, name, focus }: { items: ShelfItem[]; name: string; focus?: boolean }) {
  const host = useRef<HTMLDivElement>(null), box = useBox(), width = useWidth(host), widths = useMemo(() => items.map(thick), [items]), rows = useMemo(() => pack(widths, width || 1360), [widths, width]), deck = useOnDeck();
  // Whole shelves fill the view: one tall one for a small collection, two or three for a large one.
  const high = useHeight(box), per = Math.max(1, Math.min(rows.length - 1, Math.round((high || 700) / 370))), tall = Math.floor(Math.max(236, Math.min(372, ((high || 700) - 34) / per - FOOT)));
  const row = tall + FOOT, [a, b] = useWindow(host, rows.length - 1, row, 1); const [over, setOver] = useState<string | null>(null), last = useRef({ x: 0, y: 0 });
  useRestore(name, width > 0 && high > 0); useTakeFocus(host, focus && width > 0);
  const rowOf = (i: number) => { let r = 0; while (r + 2 < rows.length && rows[r + 1] <= i) r++; return r; };
  const openAt = (i: number) => openFrom(host.current!.querySelector(`[data-id="${CSS.escape(items[i].id)}"]`), items[i]);
  const c = useCursor({ count: items.length, cols: 1, show: (i) => { setOver(items[i].id); reveal(box, host.current, rowOf(i) * row, row, 0); }, open: openAt });
  // Left and right walk along the shelf, up and down change shelves.
  const keys = (e: KeyboardEvent) => {
    if (c.cur >= 0 && /^Arrow/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const r = rowOf(c.cur), side = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, up = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; let n = c.cur + side;
      if (up) { const to = r + up; if (to < 0 || to > rows.length - 2) n = c.cur; else n = Math.min(rows[to + 1] - 1, rows[to] + c.cur - rows[r]); }
      n = Math.max(0, Math.min(items.length - 1, n)); e.preventDefault(); c.setCur(n, true); setOver(items[n].id); reveal(box, host.current, rowOf(n) * row, row, 0); return;
    }
    if (e.key === 'ArrowRight' && c.cur < 0 && items.length) { e.preventDefault(); c.setCur(0, true); setOver(items[0].id); return; }
    c.onKeyDown(e);
  };
  return (
    <div ref={host} className="lib-spines" role="grid" tabIndex={0} aria-label="书脊" aria-activedescendant={c.cur >= 0 ? `${name}-${c.cur}` : undefined} style={{ height: (rows.length - 1) * row, /* a lone shelf hangs near the middle of the wall */ marginTop: rows.length === 2 && high ? Math.max(26, Math.round((high - row) * .36)) : undefined }} onKeyDown={keys}
      onPointerMove={(e) => { if (e.clientX === last.current.x && e.clientY === last.current.y) return; last.current = { x: e.clientX, y: e.clientY }; const id = (e.target as Element).closest<HTMLElement>('[data-id]')?.dataset.id ?? null; if (id !== over) setOver(id); }} onPointerLeave={() => setOver(null)} onBlur={() => setOver(null)}
      onClick={(e) => { const hit = pick(e, items); if (hit) openFrom(hit.el, hit.a); }} onContextMenu={(e) => { const hit = pick(e, items) ?? (c.cur >= 0 ? { a: items[c.cur] } : null); if (hit) albumMenu(e, hit.a); }}>
      {width > 0 && Array.from({ length: b - a }, (_, k) => a + k).map((r) => { let x = 0; return (
        <div key={r} className="lib-board" role="row" style={{ top: r * row, height: tall }}><Rail style={{ top: tall }} />
          {items.slice(rows[r], rows[r + 1]).map((it, k) => { const i = rows[r] + k, w = widths[i], at = x; x += w; const alone = i === items.length - 1 && k > 2 && x + 40 < width; return <Spine key={it.id} id={`${name}-${i}`} a={it} w={w} x={at} left={at + w + tall > width + 30} tall={tall} tone={toneOf(it)?.paint} open={over === it.id} on={it.id === deck} lean={alone} />; })}
        </div>
      ); })}
    </div>
  );
}

// ---- the tab -------------------------------------------------------------------------------------------------------
export function ShelfTab({ items, all, q }: { items: ShelfItem[]; all: number; q: string }) {
  const { view, sort } = look.use((s) => ({ view: s.view, sort: s.sort })), own = library.use((s) => s.local.folders.length + s.local.albums.length + s.shelf.length > 0), name = `shelf-${view}-${sort}-${q}`;
  useTones(items, view === 'spines');
  if (!items.length) return q ? <Nothing q={q} what="架上没有" /> : <Invite tall />;
  return <div className="lib-in">{!own && !q && all > 0 && <Invite />}{view === 'spines' ? <Spines key={sort} items={items} name={name} focus /> : <Sleeves key={sort} items={items} name={name} focus />}</div>;
}
/** The one thing to do on the first day, on a sheet of paper as in the shop. */
export function Invite({ tall }: { tall?: boolean }) {
  const [busy, setBusy] = useState(false), ask = useCallback(() => { setBusy(true); void addFolder().finally(() => setBusy(false)); }, []);
  return <section className={cx('lib-note', !tall && 'low')}><div className="slip"><h2>把你的音乐拖进来</h2><button type="button" className="do" onClick={ask} disabled={busy}>选文件夹</button></div></section>;
}
/** In the browser there is nowhere else to look, so nothing is offered. */
export function Nothing({ q, what }: { q: string; what: string }) {
  return <section className="lib-note"><div className="slip"><h2>{what}「{q}」</h2>{sources().length > 0 && <button type="button" className="do" onClick={() => toFind(q)}>去网上找</button>}</div></section>;
}
