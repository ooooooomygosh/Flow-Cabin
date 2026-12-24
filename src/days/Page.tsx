// The days on paper: a sheet that lies over the attic beside her, a day, a month or a year of it. Where we are lives in nav.tab: 2026 is a year, 2026-12 a month, 2026-12-23 a day,
// so leaving for an album and coming back finds the same day open.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Cover, Icon, cx } from '../ui/index.tsx';
import { toast } from '../lib/bus.ts';
import { createStore } from '../lib/store.ts';
import { dayTitle, minutes, names } from '../lib/format.ts';
import { bridge } from '../bridge/index.ts';
import { effect } from '../ambience/index.ts';
import { playTracks } from '../player/index.ts';
import { back, go, nav } from '../app/nav.ts';
import { askFocus } from '../app/ask.ts';
import { focus } from '../focus/index.tsx';
import { waits } from '../focus/machine.ts';
import { Over, put, useSight } from '../album/Over.tsx';
import { TERMS, startOf, termOn } from '../rooms/days/terms.ts';
import { addDays, addMonths, byAlbum, dayOf, daysIn, isBlank, leading, monthOf, replay, sleeveRows, summary, sums, type Day, type Heard } from './model.ts';
import { drawDay, stage } from './paint.ts';
import { dayAt, dayNow, days, firstDay, firstMonth, useLive, useRev } from './state.ts';
import { BigRecord, clock } from './Record.tsx';
import { savePoster } from './poster.ts';
import { dabOf, monthGrid, sheetAt, yearGrid } from './sheet.ts';
import './days.css';

const MONTHS = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
const WEEK = ['一', '二', '三', '四', '五', '六', '日'];
const monthName = (m: string) => MONTHS[Number(m.slice(5, 7)) - 1];
const open = (tab: string) => go('journal', { tab });
/** The record that was picked, so the big one can grow out of it, and the page it lay on: Escape goes back to that first. */
let picked: { key: string; rect: DOMRect } | null = null, from: string | null = null;

/** The present moment, a few times a minute, and only while the page can be seen. */
function useNow(): number { const [n, set] = useState(Date.now()); useEffect(() => { const see = () => { if (!document.hidden) set(Date.now()); }, t = setInterval(see, 15_000); document.addEventListener('visibilitychange', see); return () => { clearInterval(t); document.removeEventListener('visibilitychange', see); }; }, []); return n; }
/** Long sums are told in hours: nobody needs the minutes of a year. */
const span = (sec: number, end = '') => <span className="dy-keep">{sec >= 36_000 ? `${Math.round(sec / 3600)} 小时` : minutes(sec / 60)}{end}</span>;
const said = (d: Day) => { const { heard, focus: f } = sums(d); return [f >= 60 && `专注 ${minutes(f / 60)}`, heard >= 60 && `听了 ${minutes(heard / 60)}`, d.note && '写了日记'].filter(Boolean).join('　') || '安静的一天'; };

export function DaysPage() {
  const rev = useRev(), live = useLive(), tab = nav.use((s) => s.tab), clockNow = useNow(), now = Math.max(clockNow, Date.now() - 15_000), today = dayOf(now), first = firstDay(now), rect = sheetAt(useSight()), [, laid] = useState(false);
  // On the first day there is one record, so the sheet opens on it.
  const at = tab && /^\d{4}(-\d\d){0,2}$/.test(tab) ? (tab.length === 10 && tab > today ? today : tab) : !first || first === today ? today : monthOf(today);
  useEffect(() => laid(true), []); // the room it lies in is there from the second time on
  useEffect(() => tell(null), [at]); useEffect(() => () => { from = null; }, []);
  const view: ViewProps = { now, today, first: first ?? today, rev, live }, away = () => { effect('page', .5); back(); };
  const turn = (d: 1 | -1) => { const on = (document.activeElement as HTMLElement | null)?.dataset.day; if (on) { near(addDays(on, d)); return; } const t = reach(at, d, view); if (t) { effect('page', .5); open(t); } };
  const pad = rect.w > 680 ? 40 : 28, inner = { w: rect.w - 2 * pad, h: rect.h - 80 - (rect.w > 680 ? 30 : 22) };
  return (
    <Over label="记录" dim onClose={() => { if (at.length === 10 && from) open(from); else away(); }} onStep={turn}>
      <section className="dy" style={{ ...put(rect), '--side': `${pad}px` } as CSSProperties} onPointerLeave={() => tell(null)}>
        <Head at={at} view={view} onClose={away} />
        {at.length === 4 ? <YearView key={at} year={at} {...inner} {...view} /> : at.length === 7 ? <MonthView key={at} month={at} {...inner} {...view} /> : <DayView key={at} id={at} {...inner} {...view} />}
        <Hint />
      </section>
    </Over>
  );
}
interface ViewProps { now: number; today: string; first: string; /** Both only say that something changed. */ rev: number; live: unknown }
interface Room { /** What the sheet leaves below its head. */ w: number; h: number }
/** What a record says when it is pointed at. Kept outside the page, so pointing does not draw 366 records again. */
const hint = createStore<{ at: { x: number; y: number; text: string } | null }>({ at: null });
function tell(el: Element | null, text = ''): void { const r = el?.getBoundingClientRect(); hint.set({ at: r ? { x: r.left + r.width / 2, y: r.top - 6, text } : null }); }
function Hint() { const t = hint.use((s) => s.at); return t && createPortal(<div className="tip dy-tip" style={{ left: t.x, top: t.y }}>{t.text}</div>, document.body); }

/** The next day, month or year in that direction, as long as there is one. */
function reach(at: string, d: number, view: ViewProps): string | null {
  const low = firstMonth(view.now), here = monthOf(view.today), t = at.length === 4 ? String(Number(at) + d) : at.length === 7 ? addMonths(at, d) : addDays(at, d);
  return (at.length === 4 ? t >= low.slice(0, 4) && t <= here.slice(0, 4) : at.length === 7 ? t >= low && t <= here : t >= view.first && t <= view.today) ? t : null;
}
function Head({ at, view, onClose }: { at: string; view: ViewProps; onClose: () => void }) {
  const kind = at.length === 4 ? 'year' : at.length === 7 ? 'month' : 'day', here = monthOf(view.today), year = at.slice(0, 4), [, m, d] = at.split('-').map(Number), unit = { year: '年', month: '个月', day: '天' }[kind], to = [reach(at, -1, view), reach(at, 1, view)];
  const step = (i: 0 | 1) => <button type="button" className={cx('dy-turn', !i && 'back')} aria-label={`${i ? '下' : '上'}一${unit}`} disabled={!to[i]} onClick={() => { effect('page', .5); open(to[i]!); }}><Icon name="chevron" size={17} /></button>;
  return (
    <header>
      <h1>{kind === 'year' ? `${year} 年` : kind === 'month' ? <>{monthName(at)}<small className="num">{year}</small></> : <><span>{m} 月 {d} 日</span><small>{at === view.today ? '今天，' : ''}{dayTitle(at).split(' ').at(-1)}</small></>}</h1>{step(0)}{step(1)}
      <nav aria-label="翻看"><button type="button" className="say" aria-current={kind === 'month' || undefined} onClick={() => open(kind === 'year' ? (year === here.slice(0, 4) ? here : `${year}-12`) : monthOf(at))}>{kind === 'day' ? '翻看别的日子' : '月'}</button>{kind !== 'day' && <button type="button" className="say" aria-current={kind === 'year' || undefined} onClick={() => open(year)}>年</button>}</nav>
      <button type="button" className="dy-shut" aria-label="收起" onClick={onClose}><Icon name="close" size={18} /></button>
    </header>
  );
}

/** A day's record at any size. Painted again only when the day, the size or, for today, the time changes. */
const Disc = memo(function Disc({ day, size, now }: { day: Day; size: number; now: number | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => { const g = ref.current && stage(ref.current, size); if (g) drawDay(g, day, size / 2 - .5, { label: false, now }); }, [day, size, now]);
  return <canvas ref={ref} style={{ width: size, height: size }} />;
});
/** One day of the calendar. What was lived has its record there, or a dab of colour where there is no room for one; everything else is paper, and only a day that was here already can be opened. */
function Slot({ id, size, dab, view, children }: { id: string; size: number; dab?: boolean; view: ViewProps; children?: ReactNode }) {
  const isToday = id === view.today, day = id <= view.today && id >= view.first ? (isToday ? dayNow(view.now) : dayAt(id)) : null, blank = !day || (isBlank(day) && !day.note), what = cx('dy-slot', isToday && 'today', id > view.today && 'later', blank && 'blank');
  if (!day) return <div className={what} aria-hidden="true">{children}<i /></div>;
  const text = `${dayTitle(id)}　${isToday && blank ? '今天，刚开始' : said(day)}`, d = dab && !blank ? dabOf(day) : null;
  return (
    <button type="button" className={cx(what, day.note && 'noted')} data-day={id} aria-label={text} onPointerEnter={(e) => tell(e.currentTarget, text)} onPointerLeave={() => tell(null)}
      onClick={(e) => { const c = e.currentTarget.querySelector('canvas, .dab'); picked = c && { key: id, rect: c.getBoundingClientRect() }; from = nav.get().tab?.length === 4 ? id.slice(0, 4) : monthOf(id); tell(null); effect('page', .5); open(id); }}>
      {children}{d ? <i className="dab" style={{ width: size * d.size, height: size * d.size, background: d.colour }} /> : blank ? <i /> : isBlank(day) ? <i className="lines" /> : dab ? <i /> : <Disc day={day} size={size} now={isToday ? view.now : null} />}
    </button>
  );
}
const near = (id: string) => document.querySelector<HTMLElement>(`.dy [data-day="${id}"]`)?.focus();
/** Up and down by a week. Left and right come from the sheet, which has the arrows (`turn`). */
function walk(e: KeyboardEvent): void { const id = (e.target as HTMLElement).dataset.day, by = { ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!id || !by) return; e.preventDefault(); e.stopPropagation(); near(addDays(id, by)); }
/** The past has not changed, so the sum of a month is only made once per change. */
const collect = (keys: string[], view: ViewProps) => keys.filter((k) => k >= view.first && k <= view.today).map((k) => (k === view.today ? dayNow(view.now) : dayAt(k)));

/** What stands over a month or a year: its sum in one sentence. */
function told(list: Day[], empty: string): ReactNode {
  const s = summary(list), notes = list.filter((d) => d.note).length; if (s.heard < 60 && s.focus < 60) return notes ? `写了 ${notes} 篇日记。` : empty;
  return <>{s.focus >= 60 && <>专注了 {span(s.focus, s.top && s.heard >= 60 ? '，' : '。')}</>}{s.top && s.heard >= 60 && <>听得最多的是<span className="dy-keep">《{s.top.title}》。</span></>}</>;
}

const MonthView = memo(function MonthView({ month, w, h, ...view }: { month: string } & Room & ViewProps) {
  const keys = useMemo(() => daysIn(month), [month]), lead = leading(month), weeks = Math.ceil((lead + keys.length) / 7), { cell, disc } = monthGrid(w, h - 78, weeks), y = Number(month.slice(0, 4)), n = 2 * Number(month.slice(5)) - 1, terms = new Map([n, n + 1].map((no) => [startOf(y, no), TERMS[no - 1].name]));
  const list = useMemo(() => collect(keys, view), [month, view.rev, view.live, view.today, Math.floor(view.now / 60_000)]), top = useMemo(() => summary(list).albums.filter((a) => a.id).slice(0, w > 640 ? 6 : 4), [list, w > 640]);
  return (
    <div className="dy-month" onKeyDown={walk}>
      <div className="dy-told"><p>{told(list, month === monthOf(view.today) ? '这一页还空着。放首歌，或者坐下来做点事，那天就有了。' : '这个月很安静。')}</p>{top.map((a) => <button key={a.key} type="button" aria-label={`${a.title}，${names(a.artists)}`} title={a.title} onClick={() => go('album', { id: a.id! })}><Cover src={a.cover} title={a.title} artist={a.artists[0]} tint={a.tint} /></button>)}</div>
      <div className="dy-cal" style={{ '--w': `${cell[0]}px`, '--h': `${cell[1]}px` } as CSSProperties}>
        {WEEK.map((d) => <span key={d} className="dy-week" aria-hidden="true">{d}</span>)}
        {keys.map((k, i) => <div key={k} className={cx('dy-cell', (lead + i) % 7 > 4 && 'free')} style={i ? undefined : { gridColumnStart: lead + 1 }}><Slot id={k} size={disc} view={view}><em className="num">{i + 1}</em>{terms.has(k) && <small>{terms.get(k)}</small>}</Slot></div>)}
      </div>
    </div>
  );
});

const YearView = memo(function YearView({ year, w, h, ...view }: { year: string } & Room & ViewProps) {
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`), [year]), { gap, cell, disc } = yearGrid(w, h - 40);
  const list = useMemo(() => collect(months.flatMap(daysIn), view), [year, view.rev, view.live, view.today, Math.floor(view.now / 60_000)]);
  return (
    <div className="dy-yearly" onKeyDown={walk}>
      <div className="dy-told"><p>{told(list, '这一年很安静。')}</p></div>
      <div className="dy-year" style={{ '--w': `${cell}px`, '--h': `${cell}px`, columnGap: gap } as CSSProperties}>
        {months.map((m) => { const past = m <= monthOf(view.today) && m >= monthOf(view.first); return <section key={m}><button type="button" className="dy-name" disabled={!past} onClick={() => open(m)}>{monthName(m)}</button><div>{daysIn(m).map((k, i) => <div key={k} className="dy-cell" style={i ? undefined : { gridColumnStart: leading(m) + 1 }}><Slot id={k} size={disc} dab view={view} /></div>)}</div></section>; })}
      </div>
    </div>
  );
});

function AlbumTile({ a, on, begins, onPoint }: { a: Heard; on?: boolean; /** It sounds just now. */ begins: boolean; onPoint?: (id: string | null) => void }) {
  const id = a.id;
  return (
    <li className={cx('dy-tile', on && 'on')} onPointerEnter={() => onPoint?.(id ?? a.key)} onPointerLeave={() => onPoint?.(null)}>
      <button type="button" disabled={!id} aria-label={`${a.title}，${names(a.artists)}`} onClick={() => id && go('album', { id })}><Cover src={a.cover} title={a.title} artist={a.artists[0]} tint={a.tint} /></button>
      <b className="clip" title={a.title}>{a.title}</b><span className="num">{a.sec >= 60 ? minutes(a.sec / 60) : begins ? '刚开始' : '不到 1 分钟'}</span>
    </li>
  );
}

function DayView({ id, w, h, ...view }: { id: string } & Room & ViewProps) {
  const isToday = id === view.today, day = isToday ? dayNow(view.now) : dayAt(id), albums = useMemo(() => byAlbum(day.plays), [day]), { heard, focus: worked } = sums(day), [lit, setLit] = useState<string | null>(null), [busy, setBusy] = useState(false), [whole, setWhole] = useState(false);
  const [grown] = useState(() => { const p = picked; picked = null; return p?.key === id ? p.rect : null; }), size = Math.floor(Math.max(200, Math.min(460, h - 60, (w - 36) * .48))), wide = w - size - 36, cols = Math.max(2, Math.floor((wide + 14) / 112));
  const shown = whole ? albums : albums.slice(0, cols * sleeveRows(albums.length, cols, (wide + 14) / cols + 48, day.focus.length, h));
  const again = (i = 0) => { const r = replay(day.plays, i); if (r.tracks.length) void playTracks(r.tracks, r.index, { kind: 'day', id, title: dayTitle(id).split(' 星期')[0] }); };
  const save = async () => { setBusy(true); try { await savePoster(day); if (bridge.platform === 'web') toast('图片存进下载文件夹了'); } catch { toast('图片没能画出来，再试一次'); } finally { setBusy(false); } };
  const blank = isBlank(day), f = focus.get(), running = isToday && f.mode === 'focus' && !waits(f) ? f.startedAt : null, live = isToday ? days.get().live : null, sounds = live?.since != null ? live.at : null, term = termOn(id);
  return (
    <div className={cx('dy-day', blank && !day.note && 'none')}>
      <div className="dy-left" style={{ width: size }}>
        <BigRecord day={day} label={`${dayTitle(id)}，${said(day)}`} size={size} now={isToday ? view.now : null} lit={lit} from={grown} onPlay={again} onPoint={setLit} />
        {blank ? term.from === id && <p>{TERMS[term.no - 1].name}</p> : <footer>{day.plays.length > 0 && <button type="button" className="say" onClick={() => again()}>再放一遍这一天</button>}<button type="button" className="say" disabled={busy} onClick={() => void save()}>存成图片</button></footer>}
      </div>
      <div className="dy-side scroll">
        {blank && !day.note && (isToday ? <div className="dy-empty"><h2>今天刚开始</h2><p>放一首歌，或者坐下来做点事，这里就会记下来。唱片转一圈是一天，歌是它的颜色，专注是边上那道金。</p><div><button type="button" className="do" onClick={() => void askFocus()}>坐下来做点事</button><button type="button" className="say" onClick={() => go('shop')}>去挑张唱片</button></div></div> : <div className="dy-empty"><h2>安静的一天</h2></div>)}
        {day.focus.length > 0 && <><h2>{worked < 60 ? (running ? '刚坐下' : '坐了一小会儿') : `专注 ${minutes(worked / 60)}`}</h2><ul className="dy-notes">{day.focus.map((s) => <li key={s.at}><span className="num">{clock(s.at)}</span><b className="clip" title={s.note || undefined}>{s.note || '专注'}</b><span className="num">{s.at === running ? (f.pausedAt == null ? '正在做' : '停着') : minutes(Math.max(1, s.sec / 60))}</span></li>)}</ul></>}
        {albums.length > 0 && <><h2>{heard < 60 ? (sounds ? '正在听' : '听了一小会儿') : `听了 ${minutes(heard / 60)}`}</h2><ul className="dy-tiles" style={{ '--cols': cols } as CSSProperties}>{shown.map((a) => <AlbumTile key={a.key} a={a} begins={a.plays.some((p) => p.at === sounds)} on={lit != null && lit === (a.id ?? a.key)} onPoint={setLit} />)}</ul>{shown.length < albums.length && <button type="button" className="say more" onClick={() => setWhole(true)}>还有 {albums.length - shown.length} 张</button>}</>}
        {day.note && <><h2>日记</h2><p className="dy-wrote">{day.note}</p></>}
      </div>
    </div>
  );
}
