// Three brass ledges with sleeves on them. Only the page that hangs there is drawn.
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type WheelEvent } from 'react';
import { nav } from '../../app/nav.ts';
import { cx, openMenu, type MenuItem } from '../../ui/index.tsx';
import { Art, Mosaic } from '../../library/kit.tsx';
import { albumMenu } from '../../library/actions.ts';
import { playlistMenu } from '../../library/lists.ts';
import { more, sources } from '../../library/remote.ts';
import { thumb } from '../../lib/thumb.ts';
import { look, shelve } from '../../library/store.ts';
import { toneOf } from '../../library/tones.ts';
import { counter, inHand, keep, offer, onWall, play, point, release, start } from './state.ts';
import { divider, tilt, type Item } from './stock.ts';
import { LAMP, LEDGES, SIZE, glow, hang, holds, pageOf, seats, step, wallOf, type Seat } from './wall.ts';
import { Sign, useStock } from './Stock.tsx';
import { Strip } from './Strip.tsx';
import { Riffle } from './Riffle.tsx';
import type { Bounds } from './bounds.ts';

const px = (n: number) => `${n}px`;
/** One sleeve standing somewhere: its picture, the lamplight on it, its shadow, and the record that looks out when somebody points at it. What is written on it begins below the lamp in front of it. */
export const Sleeve = memo(function Sleeve({ item, x, y, size = SIZE, band, over, kept, order = 0, gone, id }: { item: Item; x: number; y: number; size?: number; /** Words on a paper band round the sleeve. */ band?: string; over?: boolean; kept?: boolean; /** Late or early in the row, for the page turning. */ order?: number; gone?: boolean; id?: string }) {
  const wall = size === SIZE, half = size / 2, lid = wall && Math.abs(x - LAMP) < 200 ? (y === LEDGES[2] ? 27 : y === LEDGES[1] ? 9 : 0) : 0, style = { '--x': px(x - half), '--y': px(y - size), '--s': px(size), '--o': order, '--tilt': `${tilt(item.key)}deg`, ...(lid && { '--lid': px(lid) }), ...(wall && { '--g': glow(x).toFixed(3), '--a': (1 - glow(x - half)).toFixed(3), '--b': (1 - glow(x + half)).toFixed(3), '--sx': px(Math.max(-7, Math.min(7, (x - LAMP) / 42))) }) } as CSSProperties;
  return (
    <div id={id} data-key={gone ? undefined : item.key} className={cx('shop-rec', over && 'over', kept && 'kept', gone && 'gone')} style={style} role={gone ? undefined : 'option'} aria-hidden={gone} aria-selected={gone ? undefined : !!kept} aria-label={gone ? undefined : [item.title, item.by].filter(Boolean).join('，')}>
      <div className="turn">
        <u className="foot" /><i className="disc" />
        <div className={cx('face', band && 'banded')}>
          {item.kind === 'list' && !item.cover && (item.covers?.length ?? 0) > 1 ? <Mosaic covers={item.covers!} title={item.title} /> : <Art src={item.cover ?? item.covers?.[0]} title={item.title} artist={item.kind === 'album' ? item.by : undefined} tint={item.album?.tint} eager />}
          {band && <span className="band" aria-hidden="true">{band}</span>}<i className="lit" />
        </div>
      </div>
    </div>
  );
});
const bandOf = (i: Item) => (i.kind === 'list' && (i.cover || i.covers?.length) ? i.title : undefined);
/** `more`: what can be done with everything that hangs there. */
export const menuOf = (e: MouseEvent, i: Item, more?: MenuItem[]): void => { if (i.album) albumMenu(e, i.album, more); else if (i.list) openMenu(e, playlistMenu(i.list)); };

/** The pointer has come to rest over a sleeve. One that only passes on its way elsewhere changes nothing, and while she keeps a record nothing does. */
export function useDwell() {
  const t = useRef<ReturnType<typeof setTimeout>>(undefined), was = useRef({ x: 0, y: 0, at: 0, v: 0 }), want = useRef<Item | null>(null);
  useEffect(() => () => clearTimeout(t.current), []);
  const arm = (ms: number) => { clearTimeout(t.current); t.current = setTimeout(() => { if (performance.now() - was.current.at < 40 && was.current.v > .7) { arm(50); return; } if (want.current) point(want.current); }, ms); };
  return {
    move(e: PointerEvent) { const w = was.current, d = Math.max(1, e.timeStamp - w.at); was.current = { x: e.clientX, y: e.clientY, at: performance.now(), v: Math.hypot(e.clientX - w.x, e.clientY - w.y) / Math.min(d, 60) }; },
    over(i: Item | null) { if (want.current === i) return; want.current = i; clearTimeout(t.current); if (i && !counter.get().kept) arm(120); },
    stop() { want.current = null; clearTimeout(t.current); },
  };
}
/** One click takes a record into her hands, a second one on the same record puts it on. A click that only closed a menu is neither. */
export function press(i: Item, again: { current: boolean }): void { const held = counter.get().kept?.key === i.key; if (held && again.current) void play(i); else keep(i); again.current = true; }

/** What stands there, on a tag at the rail like the ones in a shop. */
function Tag({ item, x, y }: { item: Item; x: number; y: number }) { return <div className="shop-tag" style={{ left: x, top: y }} aria-hidden="true"><span className="clip"><b>{item.title}</b>{item.by && <i>{item.by}</i>}</span></div>; }

interface Drawn { item: Item; seat: Seat; i: number }
export function Wall({ b }: { b: Bounds }) {
  const { items, own, inside, sign } = useStock(), s = counter.use((c) => ({ first: c.first, dir: c.dir, held: inHand(c)?.key, kept: c.kept?.key, crate: c.crate, words: c.q.trim() })), sort = look.use((l) => l.sort), w = useMemo(() => wallOf(b.left, b.right), [b.left, b.right]);
  const pages = useMemo(() => hang(own && own < items.length ? [own, items.length - own] : [items.length], w, sign ? 'sign' : s.words ? 'rows' : 'light'), [items.length, own, w, !!sign, !!s.words]), page = pageOf(s.first, pages), hung = pages[page]; // eslint-disable-line -- only whether there is a sign or a word
  const placed = useMemo(() => seats(hung.rows, w).map((seat, k): Drawn => ({ item: items[hung.from + k], seat, i: hung.from + k })).filter((d) => d.item), [items, hung, w]);
  const ref = useRef<HTMLDivElement>(null), dwell = useDwell(), roll = useRef({ sum: 0, turned: 0, at: 0, v: 0 }), again = useRef(true), [aim, setAim] = useState<string | null>(null);
  useEffect(() => { onWall(items); return () => onWall([]); }, [items]);
  // What was looked for lands in her hands, the first of it, open at the song if it was a song.
  useEffect(() => { if (s.words && items.length) offer(items[0], s.words, inside.has(items[0].key)); }, [s.words, items, inside]);

  // What was here a moment ago leaves while the new sleeves arrive.
  const [was, setWas] = useState(placed), [gone, setGone] = useState<{ list: Drawn[]; n: number } | null>(null);
  if (was !== placed) { const ids = new Set(placed.map((d) => d.item.key)), left = was.filter((d) => !ids.has(d.item.key)); setWas(placed); if (left.length) setGone({ list: left, n: (gone?.n ?? 0) + 1 }); }
  useEffect(() => { if (!gone) return; const t = setTimeout(() => setGone(null), 420); return () => clearTimeout(t); }, [gone]);
  // The neighbours' pictures are fetched ahead, so a page is never empty when it is turned.
  useEffect(() => { const t = setTimeout(() => { for (const p of [pages[page + 1], pages[page - 1]]) for (const i of p ? items.slice(p.from, p.from + holds(p)) : []) for (const c of i.cover ? [i.cover] : i.covers ?? []) { const im = new Image(); im.crossOrigin = 'anonymous'; im.src = thumb(c, 384); } }, 500); return () => clearTimeout(t); }, [items, pages, page]);
  // On the last page of what was found online, the next answers are asked for.
  useEffect(() => { if (s.crate !== 'lists' && items.length > own && page === pages.length - 1 && (s.crate === 'online' || page)) for (const x of sources()) more(x, 'album'); }, [s.crate, page, pages, items, own]);

  const open = (to: number) => { if (to !== page && pages[to]) counter.set({ first: pages[to].from, dir: to > page ? 1 : -1 }); }, turn = (d: number) => open(Math.max(0, Math.min(pages.length - 1, page + d)));
  const wheel = (e: WheelEvent) => {
    const r = roll.current, d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 30 : 1), v = Math.abs(d), now = performance.now(), soon = now - r.at < 80, dying = soon && v < 90 && v <= r.v; r.at = now; r.v = v;
    if (now - r.turned < 340 || dying) { r.sum = 0; return; } r.sum = (soon && Math.sign(r.sum) === Math.sign(d) ? r.sum : 0) + d; if (Math.abs(r.sum) < 60) return; r.turned = now; r.sum = 0; turn(Math.sign(d)); // the last breath of a swipe turns no second page
  };
  const hit = (e: { target: EventTarget }): Drawn | undefined => { const k = (e.target as Element).closest<HTMLElement>('[data-key]')?.dataset.key; return k ? placed.find((d) => d.item.key === k) : undefined; };
  const keys = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || nav.get().view !== 'shop' || document.querySelector('.menu, .dialog')) return;
    const a = document.activeElement, strip = !!a?.closest('.strip'); if (a && a !== document.body && a !== ref.current && !strip) return; const held = inHand(counter.get());
    if (e.key === 'Enter') { if (held && !strip) { e.preventDefault(); void start(held); } return; }
    const n = step(e.key, held ? items.findIndex((i) => i.key === held.key) : -1, page, pages, w); if (n == null) return; e.preventDefault(); if (e.repeat && e.key.startsWith('Page') && performance.now() - roll.current.turned < 90) return; roll.current.turned = performance.now(); dwell.stop(); setAim(null); const to = pageOf(n, pages); if (to !== page) counter.set({ dir: to > page ? 1 : -1 }); keep(items[n], pages[to].from);
  };
  // The arrows belong to the wall as soon as one comes in, unless something else has them. It takes no focus for that: a focused thing keeps the controls on the painting for ever.
  const latest = useRef(keys); useEffect(() => { latest.current = keys; });
  useEffect(() => { const f = (e: KeyboardEvent) => latest.current(e); document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f); }, []);
  const one = (d: Drawn, out = false) => <Sleeve key={out ? `${gone!.n} ${d.item.key}` : d.item.key} id={out ? undefined : `shop-${d.i}`} item={d.item} x={d.seat.x} y={LEDGES[d.seat.ledge]} band={bandOf(d.item)} order={d.seat.n + d.seat.ledge * .6} over={!out && d.item.key === s.held} kept={!out && d.item.key === s.kept} gone={out} />;
  /** Without a word asked, the last crate holds what the person's accounts have collected: all of it can be put on the shelf in one go. */
  const all: MenuItem[] | undefined = s.crate === 'online' && !s.words && items.length > 1 ? [{ label: `这 ${items.length} 张都放上唱片架`, icon: 'shelf', run: () => shelve(items.flatMap((i) => (i.album ? [i.album] : []))) }] : undefined;
  const cur = placed.find((d) => d.item.key === s.held), at = placed.find((d) => d.item.key === aim), far = own && own < items.length ? placed.find((d) => d.i >= own) : undefined;
  /** What the dividers in the crate say, page by page. */
  const says = (n: number) => { const i = items[pages[n].from]?.album; return i ? divider(i, sort, Date.now(), toneOf(i)) : ''; };
  return (
    <>
      <div ref={ref} className="shop-wall" data-dir={s.dir} role="listbox" tabIndex={0} aria-label="唱片" aria-activedescendant={cur && `shop-${cur.i}`} onWheel={wheel} onPointerMove={dwell.move} onPointerOver={(e) => { if (e.pointerType !== 'mouse') return; const d = hit(e); setAim(d?.item.key ?? null); dwell.over(d?.item ?? null); }} onPointerLeave={() => { setAim(null); dwell.stop(); }}
        onClick={(e) => { const d = hit(e); dwell.stop(); if (d) press(d.item, again); else release(); }} onContextMenu={(e) => { const d = hit(e); if (d) { again.current = false; keep(d.item); menuOf(e, d.item, all); } }}>
        {gone?.list.map((d) => one(d, true))}{placed.map((d) => one(d))}
        <i className="shop-shade one" /><i className="shop-shade two" /><i className="shop-shade three" /><i className="shop-lamp one" /><i className="shop-lamp two" /><i className="shop-lamp three" />
      </div>
      {far && <div className="slip shop-far" style={{ left: Math.max(66, b.left + 12), top: LEDGES[far.seat.ledge] + 2 }}>在线</div>}
      {at && <Tag key={at.item.key} item={at.item} x={at.seat.x} y={LEDGES[at.seat.ledge]} />}
      {sign && <Sign key={sign.id} sign={sign} />}
      {s.crate === 'mine' && pages.length > 1 && <Riffle pages={pages.length} says={says} open={open} onWheel={wheel} />}
      <Strip w={w} page={page} pages={pages.length} turn={turn} order={s.crate === 'mine' && !s.words && items.length > 1} pick={() => { if (items[0]) keep(items[0], 0); }} />
    </>
  );
}
