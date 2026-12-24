// The sheet of paper on the wall is the plan of a day. What is written here stands on the painted paper itself.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { nav } from '../../app/nav.ts';
import { focus } from '../../focus/index.tsx';
import { mapNow, onMap } from '../../scene/look.ts';
import { Pin } from '../../scene/pin.tsx';
import { cx } from '../../ui/index.tsx';
import { toast } from '../../lib/bus.ts';
import { dayWord, type Said } from '../../plan/read.ts';
import { leftovers, nextOf, ofDay, open, weekOf, type Item } from '../../plan/model.ts';
import { bring, initPlan, move, place, plan, putDown, useRunningItem, write } from '../../plan/state.ts';
import { useCarry } from './drag.ts';
import { Head, to } from './Head.tsx';
import { Box } from './ink.tsx';
import { Line } from './Line.tsx';
import { reveal, useFold, usePages } from './pages.ts';
import { Row } from './Row.tsx';
import { leaf, pen, reset, sheet, writeHere } from './sheet.ts';
import './plan.css';

/** Where the writing stands on the paper: clear of the clips, the pens and the twig. */
const LEFT = 146, RIGHT = 860, TOP = 134, LOW = 790, MARGIN = 30, PANEL = 372;
/** So long a thing just ticked stays where it is before it makes room. */
const LINGER = 1400;
/** Said at the foot of a day that is done, a different one every day. */
const DONE = ['都做完了，剩下的时间是你的。', '写下的都做到了，歇着吧。', '一件不剩，去听张唱片吧。', '今天到这里就很好。', '都划掉了，起来走走。'];

export function Sheet() {
  useState(() => { initPlan(); reset(); });
  const box = useRef<HTMLDivElement>(null), list = useRef<HTMLUListElement>(null), slip = useRef<HTMLDivElement>(null), line = useRef<HTMLInputElement>(null);
  const day = sheet.use((s) => s.day), today = sheet.use((s) => s.today), all = plan.use((s) => s.items), settled = plan.use((s) => s.settled), week = sheet.use((s) => s.week), running = useRunningItem()?.id ?? null, busy = focus.use((f) => f.mode === 'focus'), [stop, setStop] = useState<string | null>(null);
  const mine = ofDay(all, day), [born] = useState(Date.now), [unfolded, setUnfolded] = useState<string | null>(null), [tight, setTight] = useState(false), [, later] = useState(0), seen = (i: Item) => open(i) || (i.doneAt! > born && Date.now() - i.doneAt! < LINGER), items = tight && unfolded !== day ? mine.filter(seen) : mine, away = mine.length - items.length, ticked = mine.filter((i) => !open(i));
  const ids = items.map((i) => i.id), left = day === today ? leftovers(all, settled, today) : [], next = day === today && !running ? nextOf(all, Date.now(), putDown())?.id : null, todo = mine.filter(open).length, hours = items.some((i) => i.time), tab = stop && ids.includes(stop) ? stop : ids[0];
  const carry = useCarry({ sheet: box, list, slip, ids, onOrder: place, onDay: (id, d) => { const to = document.querySelectorAll<HTMLElement>('.pl-week [data-day]')[d]?.dataset.day; if (to && to !== day) move(id, to); }, onLeaf: leaf }), held = carry.held && items.find((i) => i.id === carry.held!.id);

  // Beside an open panel in a small window the left of the paper is out of sight: the writing moves in.
  useLayoutEffect(() => { const put = (m = mapNow()) => { const el = box.current!, right = innerWidth - (nav.get().panel ? PANEL : 0), l = Math.max(0, -m.ox / m.k + MARGIN - LEFT), r = Math.max(0, RIGHT - (right - m.ox) / m.k + MARGIN), v = `0 ${r.toFixed(0)}px 0 ${l.toFixed(0)}px`; if (el.dataset.at !== v) { el.dataset.at = v; el.style.padding = v; el.style.setProperty('--pl-in', `${l.toFixed(0)}px`); } }; put(); return onMap(put); }, []);
  useEffect(() => { const el = (pen.line = line.current!); return () => { pen.line = null; pen.left = el.value; }; }, []);
  useEffect(() => { // Enter with nothing in hand takes up the pen
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' && !e.defaultPrevented && !e.isComposing && e.target === document.body) { e.preventDefault(); writeHere(); } }; addEventListener('keydown', key); return () => removeEventListener('keydown', key);
  }, []);
  const pages = usePages(list, [all, day, ids.join()]), full = useFold(list, ticked.map((i) => i.id), [all, day, ids.join()]); if (full !== tight) setTight(full);
  const wait = tight ? Math.min(...ticked.filter((i) => i.doneAt! > born).map((i) => i.doneAt! + LINGER - Date.now()).filter((ms) => ms > 0)) : Infinity; useEffect(() => { if (!Number.isFinite(wait)) return; const t = setTimeout(() => later((n) => n + 1), wait + 10); return () => clearTimeout(t); }); // the tick is drawn first, then the row goes
  const byKey = useRef(false), spot = useRef(0); useLayoutEffect(() => { const n = stop ? ids.indexOf(stop) : -1; if (n >= 0) { spot.current = n; return; } if (stop && byKey.current && document.activeElement === document.body) (list.current!.children[Math.min(spot.current, ids.length - 1)]?.querySelector<HTMLElement>('.pl-title') ?? line.current)?.focus({ preventScroll: true }); }, [ids.join(), stop]); // eslint-disable-line react-hooks/exhaustive-deps -- the keys go on with the row that takes its place

  const say = (s: Said, by: 'enter' | 'leave'): boolean => {
    if (by === 'leave' || !s.title) return false; const x = write({ title: s.title, day: s.day ?? day, time: s.time, want: s.want }); sheet.set({ fresh: x.id }); if (x.day !== day) toast(`记在${dayWord(x.day, today)}了`, { label: '翻过去看', run: () => to(x.day) });
    else requestAnimationFrame(() => reveal(list.current?.querySelector<HTMLElement>(`[data-id="${x.id}"]`))); return true;
  };
  return (
    <Pin box={[LEFT, TOP, RIGHT - LEFT, LOW - TOP]} className="on-paper still pl-pin">
      <div ref={box} className={cx('pl', carry.held && 'carrying')}>
        <Head aim={carry.held?.day ?? null} />
        <div className="pl-day-of" key={day}>
          <ul ref={list} className="pl-list" aria-label="要做的事" onScroll={pages.onScroll} onKeyDownCapture={() => { byKey.current = true; }} onPointerDownCapture={() => { byKey.current = false; }}>{items.map((i, n) => <Row key={i.id} item={i} today={today} stop={i.id === tab} next={i.id === next} running={i.id === running} busy={busy} hours={hours} held={carry.held?.id === i.id} style={carry.style(n)} onHold={carry.start} onStop={setStop} />)}</ul>
        </div>
        <div className={cx('pl-line', pages.low && 'low')} onClick={writeHere}>
          <Line field={line} text={pen.left} label="写下一件要做的事" day={day} hint={mine.length ? (day < today ? '补一笔' : '还有什么') : day < today ? '补一笔' : day === today ? '今天做些什么？' : `${dayWord(day, today)}做些什么？`} onSay={say} onKey={(e, text) => { if (e.key === 'ArrowUp' && !text) { e.preventDefault(); list.current?.querySelector<HTMLElement>('li:last-child .pl-title')?.focus(); } }}>{pages.below + pages.above > 0 && <button type="button" className="say pl-more" onClick={(e) => { e.stopPropagation(); pages.turn(); }}>{pages.below ? `下面还有 ${pages.below} 件` : `上面还有 ${pages.above} 件`}</button>}</Line>
        </div>
        <footer className="pl-foot">
          {tight && ticked.length > 0 && <p key="done"><button type="button" className="say pl-fold" aria-expanded={!away} onClick={() => { const show = unfolded !== day; setUnfolded(show ? day : null); if (show) setTimeout(() => reveal(list.current?.querySelector<HTMLElement>('.done'), 'smooth'), 60); }}>{unfolded === day ? '收起做完的' : `做完 ${ticked.length} 件`}</button></p>}
          {day === today && mine.length > 0 && !todo && <p className="warm">{DONE[Number(today.slice(8)) % DONE.length]}</p>}
          {left.length > 0 ? <p><span>{left.every((i) => i.day === left[0].day) ? dayWord(left[0].day, today) : '前几天'}还有 {left.length} 件没做完</span><button type="button" className="say" onClick={() => bring(true)}>带过来</button><button type="button" className="say" onClick={() => bring(false)}>算了</button></p>
            : !weekOf(week).includes(today) ? <p><button type="button" className="say" onClick={() => to(today)}>回今天</button></p> : null}
        </footer>
        {held && <div ref={slip} className={cx('slip pl-slip', carry.held!.day != null && 'over')}><Box /><span className="clip">{held.title}</span></div>}
      </div>
    </Pin>
  );
}
