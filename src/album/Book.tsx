// The album from the table, opened under her eyes: pages to turn, prints to pick up.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icon, cx } from '../ui/index.tsx';
import { effect } from '../ambience/index.ts';
import { paintDay, dayNow } from '../days/index.tsx';
import { dayOf, daysIn, isBlank, monthOf } from '../days/model.ts';
import { dayAt } from '../days/state.ts';
import { go } from '../app/nav.ts';
import { album, book, remove, takePhoto } from './state.ts';
import { PER, askew, pages, shots, spreadOf, yearOf, years, type Shot } from './model.ts';
import { bookAt, heldAt, printOn } from './place.ts';
import { Over, put, useRise, useSight } from './Over.tsx';
import { Line, Print, smallOn, wordsOn } from './Print.tsx';
import { savePrint } from './save.ts';

const close = () => { effect('page', .6); book.set({ open: false, held: null }); };
/** Where the print lay that was picked up. */
let picked: DOMRect | null = null;
const hold = (id: string | null, el?: Element | null) => { picked = el?.getBoundingClientRect() ?? null; book.set({ held: id }); };

export function Book() {
  const b = book.use(), a = album.use(), s = useSight(), every = useMemo(() => shots(a.photos, a.cats), [a.photos, a.cats]), now = yearOf(Date.now()), year = b.year ?? now, list = useMemo(() => every.filter((x) => yearOf(x.at) === year), [every, year]), others = useMemo(() => years(every).filter((y) => y !== year), [every, year]), all = useMemo(() => pages(list), [list]), last = all.length / 2 - 1, held = b.held ? list.findIndex((x) => x.id === b.held) : -1;
  const at = Math.min(b.spread, last), [turn, setTurn] = useState<{ to: number; n: number } | null>(null), box = bookAt(s), page = { w: box.w / 2 - 12, h: box.h - 22 }, roomy = page.h > 420, o = { padX: roomy ? 40 : 34, padY: roomy ? 26 : 20, gap: roomy ? 20 : 14, edge: 7, foot: roomy ? 30 : 25 }, width = Math.min(printOn({ w: page.w, h: page.h - 14 }, o), 340);
  const step = (d: 1 | -1) => { const from = turn ? turn.to : at, to = from + d; if (to < 0 || to > last) return; if (turn) book.set({ spread: from }); effect('page'); setTurn((t) => ({ to, n: (t?.n ?? 0) + 1 })); };
  useEffect(() => { if (held >= 0 && !turn) book.set({ spread: spreadOf(held) }); }, [held]); // eslint-disable-line
  if (!b.open) return null; const show = { width, o, list, page, year, others };
  const on = turn && turn.to > at, L = turn ? (on ? at * 2 : turn.to * 2) : at * 2, R = turn ? (on ? turn.to * 2 + 1 : at * 2 + 1) : at * 2 + 1;
  return (
    <>
      <Over label="相册" onClose={close} onStep={step}>
        <div className="al-book" style={put(box)}>
          <div className="al-cover"><i /><i /><i /><i /><s /></div>
          <Page side="l" n={L} prints={all[L]} {...show} /><Page side="r" n={R} prints={all[R]} {...show} />
          {turn && <div key={turn.n} className={cx('al-leaf', on ? 'on' : 'back')} onAnimationEnd={(e) => { if (e.target === e.currentTarget) { book.set({ spread: turn.to }); setTurn(null); } }}><Page side="r" n={on ? at * 2 + 1 : turn.to * 2 + 1} prints={all[on ? at * 2 + 1 : turn.to * 2 + 1]} {...show} /><Page side="l" n={on ? turn.to * 2 : at * 2} prints={all[on ? turn.to * 2 : at * 2]} {...show} /></div>}
          {(turn?.to ?? at) > 0 && <button type="button" className="al-turn l" aria-label="往前翻" onClick={() => step(-1)}><Icon name="chevron" size={20} /></button>}{(turn?.to ?? at) < last && <button type="button" className="al-turn r" aria-label="往后翻" onClick={() => step(1)}><Icon name="chevron" size={20} /></button>}
          <button type="button" className="al-shut" aria-label="合上相册" onClick={close}><Icon name="close" size={18} /></button>
        </div>
      </Over>
      {held >= 0 && <Large list={list} at={held} />}
    </>
  );
}
interface Show { width: number; o: { padX: number; padY: number; gap: number; edge: number; foot: number }; list: Shot[]; page: { w: number; h: number }; year: number; /** The books of the other years. */ others: number[] }
function Page({ side, n, prints = [], width, o, list, page, year, others }: { side: 'l' | 'r'; n: number; prints?: Shot[] } & Show) {
  const t = prints[0] && monthOf(dayOf(prints[0].at)), beside = side === 'r' ? list[(n - 2) * PER] : undefined, same = !!t && !!beside && monthOf(dayOf(beside.at)) === t; // one word for both pages when they are of one month
  return (
    <div className={cx('al-page', side)}>
      {n === 0 ? <First size={Math.round(Math.min(page.h * .56, page.w * .5, 340))} year={year} others={others} /> : n === 1 && !list.length ? <div className="al-none"><p>还没有照片</p><button type="button" className="do" onClick={() => void takePhoto()}>拍一张</button></div>
        : <div className="al-four" style={{ gap: o.gap, gridTemplateColumns: `repeat(2, ${width + o.edge * 2}px)`, paddingBottom: 14, '--foot': `${o.foot}px` } as React.CSSProperties}>{prints.map((s) => <Print key={s.id} shot={s} width={width} style={{ rotate: `${askew(s.id)}deg` }} onPick={(el) => { effect('page', .5); hold(s.id, el); }} foot={<b className="clip">{wordsOn(s)}</b>} />)}</div>}
      {t && !same && <em className="al-month num">{Number(t.slice(0, 4))} 年 {Number(t.slice(5))} 月</em>}
    </div>
  );
}
const MONTHS = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
/** The first page: the record of today and the month it lies in. The book of an old year has the last month of that year, and the books of the other years stand beside it. */
function First({ size, year, others }: { size: number; year: number; others: number[] }) {
  const ref = useRef<HTMLCanvasElement>(null), today = dayOf(Date.now()), old = year !== Number(today.slice(0, 4)), at = useMemo(() => { if (!old) return today; for (let m = 12; m > 0; m--) { const d = daysIn(`${year}-${String(m).padStart(2, '0')}`).filter((k) => !isBlank(dayAt(k))).at(-1); if (d) return d; } return `${year}-12-31`; }, [year, today]), month = monthOf(at), n = daysIn(month).filter((k) => (k === today ? !isBlank(dayNow()) : k < today && !isBlank(dayAt(k)))).length;
  useLayoutEffect(() => { if (ref.current) paintDay(ref.current, at === today ? dayNow() : dayAt(at), { size }); }, [size, at]);
  return (
    <div className="al-first"><button type="button" onClick={() => go('journal', { tab: month })}><canvas ref={ref} style={{ width: size, height: size }} aria-hidden="true" /><span>看这个月</span></button><p>{MONTHS[Number(month.slice(5)) - 1]}{n > 0 && `，来过 ${n} 天`}</p>
      {others.length > 0 && <nav aria-label="别的年份">{others.map((y) => <button key={y} type="button" className="num" aria-label={`${y} 年的相册`} onClick={() => { effect('page', .8); book.set({ year: y === Number(today.slice(0, 4)) ? null : y, spread: 0, held: null }); }}>{y}</button>)}</nav>}</div>
  );
}

/** One print held up beside her. */
function Large({ list, at }: { list: Shot[]; at: number }) {
  const s = list[at], ref = useRef<HTMLDivElement>(null), way = useRef(0), sees = useSight(), shape = s.kind === 'cat' ? 4 / 3 : 1.6, r = heldAt(sees, shape, { most: s.kind === 'cat' ? 760 : 1180, edge: 14, foot: 72, under: 48 });
  useRise(ref, () => { const p = picked; picked = null; return p; }, null);
  const step = (d: 1 | -1) => { const n = list[at + d]; if (!n) return; effect('page', .5); way.current = d; book.set({ held: n.id }); };
  const away = () => { const el = document.querySelector(`.al-book [data-shot="${CSS.escape(s.id)}"]`), a = ref.current, b = el?.getBoundingClientRect(), c = a?.getBoundingClientRect(); if (!a || !b || !c) { hold(null); return; } a.animate([{ transform: 'none' }, { transform: `translate(${b.left + b.width / 2 - c.left - c.width / 2}px, ${b.top + b.height / 2 - c.top - c.height / 2}px) scale(${b.width / c.width})` }], { duration: 280, easing: 'cubic-bezier(.4, 0, .3, 1)', fill: 'forwards' }).onfinish = () => hold(null); };
  const drop = () => { const n = list[at + 1] ?? list[at - 1]; remove(s); hold(n ? n.id : null); };
  return (
    <Over label="照片" dim onClose={away} onStep={step}>
      <div ref={ref} className="al-large" style={put(r)}>
        <div key={s.id} className={cx('al-in', way.current > 0 && 'next', way.current < 0 && 'prev')}><Print shot={s} width={r.pic.w} shape={shape} className={cx('big', r.w < 400 && 'slim')} foot={<><div><Line shot={s} /><small className="num">{smallOn(s)}</small></div><button type="button" className="say" onClick={() => void savePrint(s)}>存成图片</button><button type="button" className="say" onClick={drop}>拿掉</button></>} /></div>
      </div>
      <nav className="al-under" style={{ left: r.x, top: r.y + r.h + 12, width: r.w }}><button type="button" disabled={at === 0} aria-label="上一张" onClick={() => step(-1)}><Icon name="chevron" size={20} /></button><button type="button" disabled={at === list.length - 1} aria-label="下一张" onClick={() => step(1)}><Icon name="chevron" size={20} /></button></nav>
    </Over>
  );
}
