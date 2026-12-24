// The shelf of days. Where we are lives in nav.tab: 2026 is a year, 2026-12 a month, 2026-12-23 a day,
// so leaving for an album and coming back finds the same day open.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button, Cover, IconButton, Tabs, cx } from '../ui/index.tsx';
import { toast } from '../lib/bus.ts';
import { createStore } from '../lib/store.ts';
import { dayTitle, minutes, names } from '../lib/format.ts';
import { bridge } from '../bridge/index.ts';
import { playTracks } from '../player/index.ts';
import { go, nav } from '../app/nav.ts';
import { askFocus } from '../app/ask.ts';
import { focus } from '../focus/index.tsx';
import { addDays, addMonths, byAlbum, dayOf, daysIn, isBlank, leading, monthOf, replay, sleeveRows, summary, sums, type Day, type Heard } from './model.ts';
import { drawDay, stage } from './paint.ts';
import { dayAt, dayNow, firstDay, firstMonth, useLive, useRev } from './state.ts';
import { BigRecord, clock } from './Record.tsx';
import { savePoster } from './poster.ts';
import './days.css';

const MONTHS = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
const WEEK = ['一', '二', '三', '四', '五', '六', '日'];
const monthName = (m: string) => MONTHS[Number(m.slice(5, 7)) - 1];
const open = (tab: string) => go('journal', { tab });
/** The record that was picked, so the big one can grow out of it. */
let picked: { key: string; rect: DOMRect } | null = null;

/** The present moment, a few times a minute, and only while the page can be seen. */
function useNow(): number { const [n, set] = useState(Date.now()); useEffect(() => { const see = () => { if (!document.hidden) set(Date.now()); }, t = setInterval(see, 15_000); document.addEventListener('visibilitychange', see); return () => { clearInterval(t); document.removeEventListener('visibilitychange', see); }; }, []); return n; }
function useBox<T extends HTMLElement>() { const ref = useRef<T>(null), [b, set] = useState<[number, number]>([0, 0]); useLayoutEffect(() => { const el = ref.current!, see = () => set((p) => (p[0] === el.clientWidth && p[1] === el.clientHeight ? p : [el.clientWidth, el.clientHeight])); see(); const o = new ResizeObserver(see); o.observe(el); return () => o.disconnect(); }, []); return [ref, b[0], b[1]] as const; }
/** Long sums are told in hours: nobody needs the minutes of a year. */
const span = (sec: number, end = '') => <span className="dy-keep">{sec >= 36_000 ? `${Math.round(sec / 3600)} 小时` : minutes(sec / 60)}{end}</span>;
const said = (d: Day) => { const { heard, focus: f } = sums(d); return [heard >= 60 && `听了 ${minutes(heard / 60)}`, f >= 60 && `专注 ${minutes(f / 60)}`, d.note && '写了日记'].filter(Boolean).join('　') || '安静的一天'; };

export function DaysPage() {
  const rev = useRev(), live = useLive(), tab = nav.use((s) => s.tab), clockNow = useNow(), now = Math.max(clockNow, Date.now() - 15_000), today = dayOf(now), first = firstDay(now);
  // On the first day there is one record, so the page opens on it.
  const at = tab && /^\d{4}(-\d\d){0,2}$/.test(tab) ? (tab.length === 10 && tab > today ? today : tab) : !first || first === today ? today : monthOf(today);
  useEffect(() => tell(null), [at]);
  useEffect(() => { // Escape closes the day before it leaves the page. From a star it goes back to the star, as the arrow does
    if (at.length !== 10 || nav.get().past.at(-1)?.view === 'roof') return;
    const key = (e: globalThis.KeyboardEvent) => { if (e.key !== 'Escape' || document.querySelector('.menu,.dialog')) return; e.preventDefault(); open(monthOf(at)); };
    addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true);
  }, [at]);
  const view: ViewProps = { now, today, first: first ?? today, rev, live };
  return (
    <section className="dy" onPointerLeave={() => tell(null)}>
      <Head at={at} view={view} />
      {at.length === 4 ? <YearView key={at} year={at} {...view} /> : at.length === 7 ? <MonthView key={at} month={at} {...view} /> : <DayView key={at} id={at} {...view} />}
      <Hint />
    </section>
  );
}
interface ViewProps { now: number; today: string; first: string; /** Both only say that something changed. */ rev: number; live: unknown }
/** What a record says when it is pointed at. Kept outside the page, so pointing does not draw 366 records again. */
const hint = createStore<{ at: { x: number; y: number; text: string } | null }>({ at: null });
function tell(el: Element | null, text = ''): void { const r = el?.getBoundingClientRect(); hint.set({ at: r ? { x: r.left + r.width / 2, y: r.top - 6, text } : null }); }
function Hint() { const t = hint.use((s) => s.at); return t && createPortal(<div className="tip dy-tip" style={{ left: t.x, top: t.y }}>{t.text}</div>, document.body); }

function Head({ at, view }: { at: string; view: ViewProps }) {
  const kind = at.length === 4 ? 'year' : at.length === 7 ? 'month' : 'day', low = firstMonth(view.now), here = monthOf(view.today), year = at.slice(0, 4);
  const step = (n: number) => (kind === 'year' ? String(Number(at) + n) : kind === 'month' ? addMonths(at, n) : addDays(at, n));
  const can = (n: number) => { const t = step(n); return kind === 'year' ? t >= low.slice(0, 4) && t <= here.slice(0, 4) : kind === 'month' ? t >= low && t <= here : t >= view.first && t <= view.today; };
  const [, m, d] = at.split('-').map(Number), unit = { year: '年', month: '个月', day: '天' }[kind];
  return (
    <header className="dy-head">
      <h1>{kind === 'year' ? `${year} 年` : kind === 'month' ? <>{monthName(at)}<small className="num">{year}</small></> : <><button type="button" title={`回到${monthName(at)}`} onClick={() => open(monthOf(at))}>{m} 月</button> {d} 日<small>{dayTitle(at).split(' ').at(-1)}</small></>}</h1>
      <div className="dy-step"><IconButton icon="chevron" className="back" label={`上一${unit}`} size={18} disabled={!can(-1)} onClick={() => open(step(-1))} /><IconButton icon="chevron" label={`下一${unit}`} size={18} disabled={!can(1)} onClick={() => open(step(1))} /></div>
      <Tabs value={kind as 'year' | 'month'} items={[{ id: 'month', label: '月' }, { id: 'year', label: '年' }]} onChange={(k) => open(k === 'year' ? year : kind === 'year' ? (year === here.slice(0, 4) ? here : `${year}-12`) : monthOf(at))} />
    </header>
  );
}

/** A day's record at any size. Painted again only when the day, the size or, for today, the time changes. */
const Disc = memo(function Disc({ day, size, now }: { day: Day; size: number; now: number | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => { const g = ref.current && stage(ref.current, size); if (g) drawDay(g, day, size / 2 - .5, { label: false, now }); }, [day, size, now]);
  return <canvas ref={ref} style={{ width: size, height: size }} />;
});
/** One place on the shelf: a record, or the outline of one that has not been cut. */
function Slot({ id, size, view, children }: { id: string; size: number; view: ViewProps; children?: ReactNode }) {
  const real = id <= view.today && id >= view.first, isToday = id === view.today, day = real ? (isToday ? dayNow(view.now) : dayAt(id)) : null;
  if (!day) return <div className="dy-slot off" aria-hidden="true"><s style={{ width: size, height: size }} />{children}</div>;
  const text = `${dayTitle(id)}　${isToday && isBlank(day) ? '今天，刚开始' : said(day)}`;
  return (
    <button type="button" className={cx('dy-slot', isToday && 'today', day.note && 'noted')} data-day={id} aria-label={text} onPointerEnter={(e) => tell(e.currentTarget, text)} onPointerLeave={() => tell(null)}
      onClick={(e) => { picked = { key: id, rect: e.currentTarget.querySelector('canvas')!.getBoundingClientRect() }; tell(null); open(id); }}>
      <Disc day={day} size={size} now={isToday ? view.now : null} />{children}
    </button>
  );
}
/** Arrow keys walk over the shelf: left and right by a day, up and down by a row. */
function walk(e: KeyboardEvent, row: (id: string, n: number) => string): void {
  const id = (e.target as HTMLElement).dataset.day, by = { ArrowLeft: -1, ArrowRight: 1 }[e.key], up = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!id || (!by && !up)) return;
  e.preventDefault(); e.stopPropagation(); (e.currentTarget.querySelector(`[data-day="${by ? addDays(id, by) : row(id, up!)}"]`) as HTMLElement | null)?.focus();
}
/** The past has not changed, so the sum of a month is only made once per change. */
const collect = (keys: string[], view: ViewProps) => keys.filter((k) => k >= view.first && k <= view.today).map((k) => (k === view.today ? dayNow(view.now) : dayAt(k)));

function Told({ list, empty }: { list: Day[]; empty: string }) {
  const s = summary(list), notes = list.filter((d) => d.note).length; if (s.heard < 60 && s.focus < 60) return <p className="dy-told">{notes ? `写了 ${notes} 篇日记。` : empty}</p>;
  return <p className="dy-told">{s.top && s.heard >= 60 && <>听得最多的是<span className="dy-keep">《{s.top.title}》，</span>{span(s.top.sec, '。')}</>}{s.focus >= 60 && <>专注了 {span(s.focus, '。')}</>}</p>;
}

const MonthView = memo(function MonthView({ month, ...view }: { month: string } & ViewProps) {
  const [ref, w, h] = useBox<HTMLDivElement>(), keys = useMemo(() => daysIn(month), [month]), lead = leading(month);
  const side = Math.max(270, Math.min(480, w * .29)), rows = Math.max(5, Math.ceil((lead + keys.length) / 7)), cell = Math.floor(Math.max(44, Math.min(176, (h - 28) / rows, (w - side - 56) / 7))), size = cell - Math.max(24, Math.round(cell * .23));
  const list = useMemo(() => collect(keys, view), [month, view.rev, view.live, view.today, Math.floor(view.now / 60_000)]), top = useMemo(() => summary(list).albums.slice(0, h > 620 ? 6 : 3), [list, h > 620]);
  return (
    <div ref={ref} className="dy-month">
      {w > 0 && <div className="dy-cal" style={{ '--cell': `${cell}px` } as CSSProperties} onKeyDown={(e) => walk(e, (id, n) => addDays(id, n * 7))}>
        {WEEK.map((d) => <span key={d} className="dy-week" aria-hidden="true">{d}</span>)}
        {keys.map((k, i) => <div key={k} style={i ? undefined : { gridColumnStart: lead + 1 }}><Slot id={k} size={size} view={view}><em className="num">{i + 1}</em></Slot></div>)}
      </div>}
      {w > 0 && <aside style={{ width: side }}><Told list={list} empty={month === monthOf(view.today) ? '这个月还空着，放首歌就开始了。' : '这个月很安静。'} />{top.length > 0 && <ul className="dy-tops">{top.map((a) => <AlbumTile key={a.key} a={a} />)}</ul>}</aside>}
    </div>
  );
});

const YearView = memo(function YearView({ year, ...view }: { year: string } & ViewProps) {
  const [ref, w, h] = useBox<HTMLDivElement>(), months = useMemo(() => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`), [year]);
  const list = useMemo(() => collect(months.flatMap(daysIn), view), [year, view.rev, view.live, view.today, Math.floor(view.now / 60_000)]);
  const col = (w - 62) / 31, row = (h - 24) / 12, size = Math.max(14, Math.floor(Math.min(col - 4, row - 5, 54)));
  return (
    <>
      <Told list={list} empty="这一年很安静。" />
      <div ref={ref} className="dy-year" onKeyDown={(e) => walk(e, (id, n) => addMonths(monthOf(id), n) + id.slice(7))}>
        {w > 0 && <><div className="dy-row num top" aria-hidden="true"><span />{Array.from({ length: 31 }, (_, i) => <i key={i}>{i === 0 || (i + 1) % 5 === 0 ? i + 1 : ''}</i>)}</div>
          {months.map((m) => { const past = m <= monthOf(view.today) && m >= monthOf(view.first); return <div key={m} className="dy-row" style={{ height: row }}><button type="button" disabled={!past} onClick={() => open(m)}>{monthName(m)}</button>{daysIn(m).map((k) => <Slot key={k} id={k} size={size} view={view} />)}</div>; })}</>}
      </div>
    </>
  );
});

function AlbumTile({ a, on, onPoint, small }: { a: Heard; on?: boolean; onPoint?: (id: string | null) => void; small?: boolean }) {
  const id = a.id;
  return (
    <li className={cx('dy-tile', on && 'on', small && 'small')} onPointerEnter={() => onPoint?.(id ?? a.key)} onPointerLeave={() => onPoint?.(null)}>
      <button type="button" disabled={!id} aria-label={`${a.title}，${names(a.artists)}`} onClick={() => id && go('album', { id })}><Cover src={a.cover} title={a.title} artist={a.artists[0]} tint={a.tint} /></button>
      <b className="clip" title={a.title}>{a.title}</b><span className="num">{a.sec < 60 ? '刚开始' : minutes(a.sec / 60)}</span>
    </li>
  );
}

function DayView({ id, ...view }: { id: string } & ViewProps) {
  const [ref, w, h] = useBox<HTMLDivElement>(), isToday = id === view.today, day = isToday ? dayNow(view.now) : dayAt(id), albums = useMemo(() => byAlbum(day.plays), [day]), { heard, focus: worked } = sums(day), [lit, setLit] = useState<string | null>(null), [busy, setBusy] = useState(false), [whole, setWhole] = useState(false);
  const [from] = useState(() => { const p = picked; picked = null; return p?.key === id ? p.rect : null; }), size = Math.floor(Math.max(240, Math.min(860, h - 8, w * .52)));
  const [side, sw, sh] = useBox<HTMLDivElement>(), cols = Math.max(1, Math.floor((sw + 14) / (Math.max(84, Math.min(116, innerWidth * .058)) + 14)));
  const shown = whole ? albums : albums.slice(0, cols * sleeveRows(albums.length, cols, (sw + 14) / cols + 48, day.focus.length, sh - 61));
  const again = (i = 0) => { const r = replay(day.plays, i); if (r.tracks.length) void playTracks(r.tracks, r.index, { kind: 'day', id, title: dayTitle(id).split(' 星期')[0] }); };
  const save = async () => { setBusy(true); try { await savePoster(day); if (bridge.platform === 'web') toast('图片存进下载文件夹了'); } catch { toast('图片没能画出来，再试一次'); } finally { setBusy(false); } };
  const blank = isBlank(day), running = focus.get().mode === 'focus';
  return (
    <div ref={ref} className="dy-day">
      {w > 0 && <BigRecord day={day} label={`${dayTitle(id)}，${said(day)}`} size={size} now={isToday ? view.now : null} lit={lit} from={from} onPlay={again} onPoint={setLit} />}
      <div ref={side} className="dy-side">
        <div className="scroll">
          {blank && !day.note && (isToday ? <div className="dy-empty"><h2>今天的唱片正在刻</h2><p>放一首歌，它就多一道颜色。专注一会儿，外圈多一道金。</p><div><Button kind="main" onClick={() => go('library', { tab: 'shelf' })}>去挑一张</Button><Button kind="quiet" onClick={() => { go('desk'); void askFocus(); }}>专注一会儿</Button></div></div> : <div className="dy-empty"><h2>安静的一天</h2></div>)}
          {albums.length > 0 && <><h2>{heard < 60 ? '正在听' : `听了 ${minutes(heard / 60)}`}</h2><ul className="dy-tiles" style={{ '--cols': cols } as CSSProperties}>{shown.map((a) => <AlbumTile key={a.key} a={a} small on={lit != null && lit === (a.id ?? a.key)} onPoint={setLit} />)}</ul>{shown.length < albums.length && <Button kind="quiet" onClick={() => setWhole(true)}>还有 {albums.length - shown.length} 张</Button>}</>}
          {day.focus.length > 0 && <><h2 className="gold">{worked < 60 ? '专注中' : `专注 ${minutes(worked / 60)}`}</h2><ul className="dy-notes">{day.focus.map((f) => <li key={f.at}><span className="num">{clock(f.at)}</span><b className="clip" title={f.note || undefined}>{f.note || '专注'}</b><i style={{ width: `${Math.min(100, f.sec / 72)}px` }} /><span className="num">{running && isToday && f.at === focus.get().startedAt ? '正在刻' : minutes(Math.max(1, f.sec / 60))}</span></li>)}</ul></>}
          {day.note && <><h2>日记</h2><p className="dy-wrote">{day.note}</p></>}
        </div>
        {!blank && <footer>{day.plays.length > 0 && <Button kind="main" icon="play" onClick={() => again()}>再放一遍这一天</Button>}<Button icon="download" disabled={busy} onClick={() => void save()}>存成图片</Button></footer>}
      </div>
    </div>
  );
}
