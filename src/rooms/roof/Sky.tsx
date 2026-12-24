// The sky over the roof. The stars are drawn on one canvas (draw.ts); over it lie real buttons, the writing and the slips of paper.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { paintDay } from '../../days/index.tsx';
import { byAlbum, dayOf, daysIn, isBlank, monthOf, replay, summary, sums, type Day } from '../../days/model.ts';
import { dayAt, dayNow, firstDay, firstMonth, useLive, useRev } from '../../days/state.ts';
import { addMonths } from '../../days/model.ts';
import { focus } from '../../focus/index.tsx';
import { player, playTracks } from '../../player/index.ts';
import { dayTitle, minutes } from '../../lib/format.ts';
import { go, nav } from '../../app/nav.ts';
import { Cover, cx } from '../../ui/index.tsx';
import { Card } from '../../scene/pin.tsx';
import { mapNow, onMap, onSnap, shown, theStage } from '../../scene/look.ts';
import { every } from '../../scene/beat.ts';
import { album, write } from '../../album/state.ts';
import { hourNow, lightAt, scene } from '../../scene/state.ts';
import { createPainter, type Dot, type Painter, type Sky as Drawn } from './draw.ts';
import { AREA, TITLE, amount, bright, canRead, clear, colourOf, constellation, darkness, fieldOf, floorAt, fromSky, monthName, places, radius, restOf, seen, slipIn, speck, toSky, told, wishesIn, yearName, yearOn, type Field, type P, type Wish } from './sky.ts';
import { backToNow, begin, canStep, flown, letClockGo, letGo, make, month as monthNow, roof, step, turnTo, waitForDark, waited, wishes } from './state.ts';
import './roof.css';

const at = (x: number, y: number): CSSProperties => ({ transform: `translate(${x}px, ${y}px)` });

/** The free sky in this window. */
function useField(): Field { const panel = nav.use((s) => s.panel != null), [w, set] = useState(() => [innerWidth, innerHeight]); useEffect(() => { const f = () => set([innerWidth, innerHeight]); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []); return useMemo(() => fieldOf(w[0], w[1], panel), [w, panel]); }
/** The present, three times a minute: the light changes and today grows. */
function useNow(): number { const [n, set] = useState(() => Date.now()); useEffect(() => every(20_000, () => { set(Date.now()); letClockGo(); }), []); return n; }

/** The dust: every day kept in the last two years that is not in the month overhead. */
function dustOf(month: string, today: string, first: string): Drawn['dust'] {
  const out: Drawn['dust'] = []; for (let m = monthOf(today), i = 0; m >= first && i < 26; m = addMonths(m, -1), i++) if (m !== month) for (const k of daysIn(m)) if (k < today) { const d = dayAt(k); if (!isBlank(d)) out.push({ ...speck(k, bright(d)), hex: colourOf(d) }); } return out;
}
const spoken = (d: Day) => { const s = sums(d); return told(s.heard, s.focus); };

export function Sky() {
  begin(); const now = useNow(), rev = useRev(), live = useLive(), today = dayOf(now), month = roof.use((s) => s.month) ?? monthOf(today), f = useField(), list = wishes.use((s) => s.list), ask = roof.use((s) => s.ask), fall = roof.use((s) => s.fall);
  const { hour, lamp, rain, snow } = scene.use((s) => ({ hour: s.hour, lamp: s.lamp, rain: Math.round(s.rain * 10) / 10, snow: Math.round(s.snow * 10) / 10 })), h = hourNow(hour), dark = darkness(h), night = dark > 0;
  const days = useMemo(() => daysIn(month).filter((k) => k <= today).map((k) => (k === today ? dayNow(Date.now()) : dayAt(k))).filter((d) => !isBlank(d) || d.key === today || d.note), [month, today, rev, live, now]); // eslint-disable-line
  const spots = useMemo(() => places(month, f), [month, f]), begins = firstDay(now), alone = !begins || begins === today, dust = useMemo(() => dustOf(month, today, firstMonth(now)), [month, today, rev]); // eslint-disable-line
  const river = useMemo((): P[] => [...spots, ...spots.slice(1).map((p, i): P => [(p[0] + spots[i][0]) / 2, (p[1] + spots[i][1]) / 2])], [spots]); // the stars and the lines between them
  const wished = useMemo(() => { const taken = [...river]; return wishesIn(list, month).map((w) => { const p = clear(toSky(f, w.at), taken, f, 34); taken.push(p); return { w, x: p[0], y: p[1], lit: canRead(w, today) }; }); }, [list, month, river, f, today]);
  const stars = useMemo(() => { const most = Math.max(0, ...days.map(amount)), full = new Set([...days].filter((d) => amount(d) >= 1800).sort((a, b) => amount(b) - amount(a)).slice(0, 3).map((d) => d.key)); return days.map((d): Dot => { const [x, y] = spots[Number(d.key.slice(8)) - 1], b = alone ? .9 : bright(d, most), mine = d.key === today; return { key: d.key, x, y, r: Math.max(radius(d), mine ? 2.6 : 0), hex: colourOf(d), a: seen(mine ? Math.max(b, .7) : b, dark), rays: mine || full.has(d.key) }; }); }, [days, spots, alone, today, dark]);
  const model = useMemo((): Drawn => { const i = new Map(stars.map((s, n) => [s.key, n])), links: [number, number][] = []; stars.forEach((s, n) => { const next = i.get(`${month}-${String(Number(s.key.slice(8)) + 1).padStart(2, '0')}`); if (next != null) links.push([n, next]); }); const [y, m] = month.split('-').map(Number); return { id: month, stars, links, today, dust, turn: -((y - 2020) * 12 + m) / 12, dark, wishes: [...wished.map((q) => ({ id: q.w.id, x: q.x, y: q.y, lit: q.lit })), ...(ask ? [{ id: 1, x: ask[0], y: ask[1], lit: true }] : [])] }; }, [stars, month, today, dust, wished, ask, dark]);
  const awake = player.use((p) => p.playing), working = focus.use((s) => s.mode === 'focus' && s.pausedAt == null), art = shown.use((s) => s.art), style = shown.use((s) => s.style);

  // ── the canvas ──
  const canvas = useRef<HTMLCanvasElement>(null), hand = useRef<Painter | null>(null), drawn = useRef(month);
  useLayoutEffect(() => { const p = (hand.current = createPainter(canvas.current!)); if (import.meta.env.DEV) Object.assign(window, { roof, wishes, sky: p }); return () => { p.stop(); hand.current = null; const s = theStage(); if (s) Object.assign(s.wish, { steam: 1, near: false, free: null }); }; }, []);
  useEffect(() => { if (art) void hand.current?.mask(style, art); }, [art, style]);
  useLayoutEffect(() => { const clearness = Math.max(.3, 1 - .5 * rain - .4 * Math.max(0, snow - .4)); hand.current?.light({ stars: .45 + .55 * clearness, dust: (dark >= 1 ? (lamp ? .8 : 1) : dark > .5 ? .22 * dark : 0) * clearness }); }, [night, dark, lamp, rain, snow]);
  useLayoutEffect(() => { hand.current?.set(model, drawn.current === month ? 0 : roof.get().way); drawn.current = month; }, [model]); // eslint-disable-line
  useEffect(() => hand.current?.pulse(awake || working), [awake, working]);

  // ── what is pointed at ── the slip follows the pointer; a click makes it stay, and a day grows into a sheet
  const [over, setOver] = useState<string | null>(null), [kept, keep] = useState<string | null>(null), later = useRef<ReturnType<typeof setTimeout>>(undefined), group = useRef<HTMLDivElement>(null), land = useRef<'first' | 'last' | null>(null);
  const point = (k: string | null, wait = 0) => { clearTimeout(later.current); if (wait) later.current = setTimeout(() => setOver(k), wait); else setOver(k); }, told1 = kept ?? over;
  const open = (k: string, el: HTMLElement) => { const again = kept === k; point(again ? k : null); keep(again ? null : k); if (!again && el.matches(':focus-visible')) requestAnimationFrame(() => document.querySelector<HTMLElement>('.rf-slip.kept button')?.focus()); };
  const shut = () => { const k = kept; keep(null); if (document.activeElement?.closest('.rf-slip')) group.current?.querySelector<HTMLElement>(`[data-day="${k}"], [data-wish="${k}"]`)?.focus(); };
  useEffect(() => () => clearTimeout(later.current), []); useEffect(() => { point(null); keep(null); }, [month]); useEffect(() => hand.current?.point(told1), [told1]);
  useEffect(() => { if (!kept) return; const key = (e: globalThis.KeyboardEvent) => { if (e.key !== 'Escape' || document.querySelector('.menu,.dialog')) return; e.preventDefault(); e.stopPropagation(); shut(); }, away = (e: PointerEvent) => { if (!(e.target as Element).closest?.('.rf-slip, .rf-star, .strip, .dock, .panel')) keep(null); }; addEventListener('keydown', key, true); addEventListener('pointerdown', away); return () => { removeEventListener('keydown', key, true); removeEventListener('pointerdown', away); }; }, [kept]); // eslint-disable-line
  const lit = told1 && stars.find((s) => s.key === told1), wish = told1 && wished.find((q) => `w${q.w.id}` === told1), tab = stars.some((s) => s.key === today) ? today : stars.at(-1)?.key, rest = restOf(f);
  const walk = (e: KeyboardEvent) => { // from day to day, and over the edge into the next month
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0, k = (e.target as HTMLElement).dataset.day; if (!d || !k) return; e.preventDefault(); e.stopPropagation(); const next = stars[stars.findIndex((s) => s.key === k) + d];
    if (next) (group.current!.querySelector(`[data-day="${next.key}"]`) as HTMLElement).focus(); else if (canStep(d as 1 | -1)) { land.current = d < 0 ? 'last' : 'first'; step(d as 1 | -1); } };
  useEffect(() => { const to = land.current; land.current = null; if (to) { const all = group.current?.querySelectorAll<HTMLElement>('[data-day]'); (to === 'last' ? all?.[all.length - 1] : all?.[0])?.focus(); } }, [month]);

  // ── falling stars ──
  useEffect(() => {
    if (dark < .6) return; const since = Date.now(); return every(1000, () => { // one for every finished session, and now and then one for nobody
      if (roof.get().fall || roof.get().ask) return; const owed = wishes.get().owed > 0; if (owed ? Date.now() - since < 2600 : Math.random() > 1 / 560) return; send(f, owed); });
  }, [dark < .6, f]); // eslint-disable-line
  useEffect(() => { if (fall) hand.current?.fall(fall, FLIGHT); }, [fall?.id]); // eslint-disable-line
  const caught = (p: P) => { hand.current?.hold(); point(null); roof.set({ fall: null, ask: clear([Math.min(Math.max(p[0], f.l), f.r), p[1]], [...river, ...wished.map((q): P => [q.x, q.y])], f, 34) }); };

  const s = useMemo(() => summary(days), [days]), name = useMemo(() => constellation(days), [days]), line = told(s.heard, s.focus), me = stars.find((x) => x.key === today), far = yearName(month, today);
  // ── a photo of this sky ── with its stars on it, and its name written underneath
  const says = name ? `${far}${monthName(month)}，「${name}」座` : '', sky = useRef({ night, says }); sky.current = { night, says };
  useEffect(() => { const seenPics = new Set(album.get().photos.map((p) => p.id)), offs = [onSnap((g) => { if (sky.current.night) hand.current?.photo(g); }), album.subscribe((a) => { for (const p of a.photos) if (!seenPics.has(p.id)) { seenPics.add(p.id); if (sky.current.night && sky.current.says && p.room === 'roof' && !p.text && !p.song && Date.now() - p.at < 4000) queueMicrotask(() => write({ kind: 'photo', ...p }, sky.current.says)); } })]; return () => { for (const f of offs) f(); }; }, []);
  const back = !!(lit || wish) && !ask && (rest.over || (!!kept && !!lit && rest.r - SHEET / mapNow().k < f.l + 300)); // the slip lies on the name: the writing steps back for a moment
  return (
    <>
      <canvas ref={canvas} className="rf-sky" style={{ width: AREA[0], height: AREA[1] }} aria-hidden="true" />
      {!alone && <div className={cx('rf-title', back && 'back', dark < .5 && 'chalk')} style={{ ...at(f.l, f.t - 6), width: TITLE[0] }}><div key={month}><h2>{far && <small>{far}</small>}{monthName(month)}</h2>{name && <p>「{name}」座</p>}<span className={cx(name && 'leaves')}>{line || (month === monthOf(today) && today.slice(8) < '08' ? '才刚开始' : '这个月很安静')}</span></div></div>}
      {alone && me && !lit && !ask && <p className={cx('rf-first', dark < .5 && 'chalk')} style={at(Math.max(f.l - 8, Math.min(1046 - 206, me.x - 103)), me.y + (me.y > 250 ? -66 : 32))}>第一颗星，是今天</p>}
      <button type="button" className="rf-scope" aria-label={`望远镜，${telescopeSays()}`} onBlur={(e) => { delete e.currentTarget.dataset.hand; }} onClick={() => step(-1)} onKeyDown={(e) => { const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (d) { e.preventDefault(); e.stopPropagation(); step(d as 1 | -1); } }} />
      <Tag dark={dark} month={month} today={today} />
      <div ref={group} role="group" aria-label={`${monthName(month)}的星星`} onKeyDown={walk}>
        {stars.map((s) => { const d = days.find((x) => x.key === s.key)!; return <button key={s.key} type="button" className="rf-star" data-day={s.key} data-hold="" tabIndex={s.key === tab ? 0 : -1} style={at(s.x, s.y)} aria-expanded={kept === s.key} aria-label={`${s.key === today ? '今天，' : ''}${dayTitle(s.key)}，${spoken(d) || '还空着'}`} onPointerEnter={() => point(s.key)} onPointerLeave={() => point(null)} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) point(s.key); }} onBlur={() => point(null)} onClick={(e) => open(s.key, e.currentTarget)} />; })}
        {wished.map((q) => { const k = `w${q.w.id}`; return <button key={k} type="button" className="rf-star" data-wish={k} data-hold="" style={at(q.x, q.y)} aria-label={q.lit ? `愿望：${q.w.text}` : `${dayTitle(q.w.day)}许的愿`} onPointerEnter={() => point(k)} onPointerLeave={() => point(null)} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) point(k); }} onBlur={() => point(null)} onClick={(e) => open(k, e.currentTarget)} />; })}
      </div>
      {lit && !ask && <DaySlip key={lit.key} star={lit} day={days.find((d) => d.key === lit.key)!} today={today} f={f} hand={hand} open={kept === lit.key} />}
      {wish && !ask && <WishSlip key={wish.w.id} w={wish.w} star={{ x: wish.x, y: wish.y, r: 7 }} today={today} f={f} hand={hand} open={!!kept} />}
      {fall && <Falling key={fall.id} from={fall.from} to={fall.to} onCatch={caught} />}
      {ask && <Ask at={ask} f={f} done={(w) => { point(`w${w.id}`); point(null, 5200); }} />}
      <Crumbs />
    </>
  );
}

// ---- the telescope -------------------------------------------------------------------------------------------------
/** A tag on a string at the telescope: the way back, or the way into the evening. */
function Tag({ dark, month, today }: { dark: number; month: string; today: string }) {
  scene.use((s) => s.hour); const kept = wishes.use((s) => s.waited), here = monthOf(today), past = month !== here, was = waited() ? lightAt(hourNow(kept ?? null)) : null;
  const words: [string, () => void][] = past ? [...(addMonths(month, 1) < here ? [['晚一个月', () => step(1)] as [string, () => void]] : []), [`回到${monthName(here)}`, () => turnTo(here)]] : dark < 1 ? [['等天黑', waitForDark]] : was ? [[was === 'day' ? '回到白天' : was === 'dusk' ? '回到傍晚' : '回到现在', backToNow]] : [];
  if (!words.length) return null;
  return <div className="rf-tag leaves" key={past ? 'past' : words[0][0]}><svg viewBox="0 0 60 40" width="60" height="40" aria-hidden="true"><path d="M30 0 C26 12 27 26 30 38 M30 0 C35 11 34 25 30 38" /></svg><div className="slip">{words.map(([t, run]) => <button key={t} type="button" className="say" onClick={run}>{t}</button>)}</div></div>;
}
export const useTelescope = () => { step(-1); const el = document.querySelector<HTMLElement>('.rf-scope'); if (el) { el.dataset.hand = ''; el.focus({ preventScroll: true }); } }; // from here on the arrow keys turn it too
export const telescopeSays = (): string => (canStep(-1) ? `看看${monthName(addMonths(monthNow(), -1))}` : '更早还没有星星');

// ---- slips ---------------------------------------------------------------------------------------------------------
/** The width of an opened day, in window pixels. */
const SHEET = 520;
type Tied = { star: { x: number; y: number; r: number; rays?: boolean }; f: Field; hand: RefObject<Painter | null>; open: boolean };
/** Every slip lies in the same place beside her, where no star ever stands, and a thread leads from it to the star it speaks of. */
function Rest({ star, f, hand, open, className, style, children }: Tied & { className: string; style?: CSSProperties; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), q = restOf(f);
  useLayoutEffect(() => {
    const el = ref.current!, area = el.closest<HTMLElement>('.pins')!.parentElement!;
    const put = () => { // as Card does it, but hung by its upper corner
      const m = mapNow(), w = el.offsetWidth, h = el.offsetHeight, s = getComputedStyle(area), num = (n: string) => parseFloat(s.getPropertyValue(n)) || 0, l = Math.max(12, Math.min(area.clientWidth - num('--room-side') - w - 12, q.over ? m.ox + q.l * m.k : m.ox + q.r * m.k - w)), t = Math.max(num('--room-top') + 12, Math.min(area.clientHeight - num('--room-low') - h - 12, m.oy + q.t * m.k)), L = (l - m.ox) / m.k, T = (t - m.oy) / m.k, R = L + w / m.k, B = T + h / m.k, e = 16 / m.k, in3 = 3 / m.k;
      el.style.transform = `translate(${L}px, ${T}px) scale(${1 / m.k})`;
      const { x, y } = star, from: P | null = y > B ? [Math.max(L + e, Math.min(R - e, x)), B - in3] : x < L ? [L + in3, Math.max(T + e, Math.min(B - e, y))] : x > R ? [R - in3, Math.max(T + e, Math.min(B - e, y))] : null, d = from ? Math.hypot(from[0] - x, from[1] - y) : 0, off = (star.rays ? star.r * 2.3 : star.r) + 4;
      hand.current?.thread(from && d > off + 6 ? from : null, from ? [x + (from[0] - x) / d * off, y + (from[1] - y) / d * off] : undefined);
    };
    put(); const off = onMap(put), size = new ResizeObserver(put); size.observe(el); return () => { off(); size.disconnect(); hand.current?.thread(null); };
  }, [star.x, star.y, star.r, open, f]); // eslint-disable-line
  return <div ref={ref} className={cx('card on-paper rf-slip', open && 'kept', q.over && 'over', className)} style={style}><i className="slip" />{children}</div>;
}
const clock = (t: number) => { const d = new Date(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
function DaySlip({ day, today, ...tied }: { day: Day; today: string } & Tied) {
  const disc = useRef<HTMLCanvasElement>(null), was = useRef<DOMRect | null>(null), { open } = tied, all = byAlbum(day.plays), top = all[0], [date, week] = dayTitle(day.key).split(' 星期'), mine = day.key === today, note = day.note?.trim() || [...day.focus].sort((a, b) => b.sec - a.sec).find((x) => x.note)?.note, s = sums(day), room = Math.min(SHEET, Math.floor((restOf(tied.f).r - tied.f.l + 24) * tied.f.k)), slim = room < 480, small = !open && slipIn(tied.f)[0] < 300, side = open ? (slim ? 116 : 200) : small ? 62 : 76, r = replay(day.plays, 0);
  useLayoutEffect(() => { paintDay(disc.current!, day, { size: side, label: false }); }, [day, side]);
  useLayoutEffect(() => { // the paper unfolds from its corner and the record comes along
    const c = disc.current!, sheet = c.closest('.rf-slip')!.querySelector('i')!, a = was.current, b = sheet.getBoundingClientRect(), ease = { duration: 340, easing: 'cubic-bezier(.22, .8, .24, 1)' }, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (a && open && !still) { sheet.animate([{ transform: `scale(${a.width / b.width}, ${a.height / b.height})` }, { transform: 'none' }], ease); c.animate([{ transform: `translate(${small ? 4 : 14}px, -40px) scale(.38)` }, { transform: 'none' }], ease); } was.current = b;
  }, [open]);
  const said = s.heard < 60 && s.focus < 60 ? (note && !open ? '' : '才刚开始') : <>{s.heard >= 60 && <span>听了 {minutes(s.heard / 60)}</span>}{s.focus >= 60 && <span>专注 {minutes(s.focus / 60)}</span>}</>, head = <p className="d"><b>{mine ? '今天' : date}</b><span>{mine ? date : `星期${week}`}</span></p>;
  return (
    <Rest {...tied} className={cx('rf-day', !top && 'bare', slim && 'slim', small && 'small')} style={open ? { width: room } : undefined}>
      <div className="rec"><canvas ref={disc} style={{ width: side, height: side }} />{top && !open && <Cover src={top.cover} title={top.title} artist={top.artists[0]} tint={top.tint} size={side} />}</div>
      {!open ? <div className="txt">{head}{top && <p className="t clip">{top.title}</p>}<p className="n num">{said}</p>{note && !small && <p className="w clip">{note}</p>}</div>
        : <div className="txt">{head}{all.length > 0 && <div className="covers">{all.slice(0, slim ? 3 : 4).map((a) => <Cover key={a.key} src={a.cover} title={a.title} artist={a.artists[0]} tint={a.tint} size={slim ? 44 : 52} />)}</div>}<p className="n num">{said}</p>
          {day.focus.length > 0 ? <ul className="num">{day.focus.slice(0, 3).map((x) => <li key={x.at}><span>{clock(x.at)}</span><b className="clip">{x.note || '专注'}</b><span>{minutes(Math.max(1, x.sec / 60))}</span></li>)}</ul> : day.note && <p className="w long">{day.note}</p>}
          <footer>{r.tracks.length > 0 && <button type="button" className="do" onClick={() => void playTracks(r.tracks, r.index, { kind: 'day', id: day.key, title: date })}>再放一遍这一天</button>}<button type="button" className="say" onClick={() => go('journal', { tab: day.key })}>翻到这一天</button></footer></div>}
    </Rest>
  );
}
function WishSlip({ w, today, ...tied }: { w: Wish; today: string } & Tied) {
  const date = dayTitle(w.day).split(' 星期')[0], again = yearOn(w.day), read = canRead(w, today);
  return (
    <Rest {...tied} className="rf-wish"><div>
      <p className="w">{read ? w.text : `${date}许的愿`}</p>
      <p className="n"><span>{today === w.day ? '明年今天，它会再亮一次' : read ? (today === again ? '去年今天许的' : `${w.day.slice(0, 4)} 年 ${date}许的`) : `${again.slice(0, 4) === today.slice(0, 4) ? '今年' : '明年'}这一天再打开`}</span>{tied.open && <button type="button" className="say" onClick={() => letGo(w)}>放它走</button>}</p>
    </div></Rest>
  );
}

// ---- falling stars -------------------------------------------------------------------------------------------------
const FLIGHT = 1500;
/** Always from the right to the left, the way she is looking. */
export function send(f: Field, due = false): void { const w = f.r - f.l, x = f.r - w * (.04 + .22 * Math.random()), y = f.t + 8 + 50 * Math.random(), len = Math.min(470, w * .5), a = (155 + 9 * Math.random()) * Math.PI / 180, to: P = [x + Math.cos(a) * len, y + Math.sin(a) * len]; to[1] = Math.min(to[1], floorAt(to[0]) + 30); roof.set({ fall: { id: Date.now(), from: [x, y], to }, due }); }
function Falling({ from, to, onCatch }: { from: P; to: P; onCatch: (p: P) => void }) {
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]), a = Math.atan2(to[1] - from[1], to[0] - from[0]), timer = useRef<ReturnType<typeof setTimeout>>(undefined), leave = (ms: number) => { clearTimeout(timer.current); timer.current = setTimeout(flown, ms); };
  useEffect(() => { leave(FLIGHT * 2.2); return () => clearTimeout(timer.current); }, []); // a hand already on it still gets it
  return <button type="button" className="rf-fall" aria-label="流星，许个愿" style={{ width: len + 120, transform: `translate(${from[0]}px, ${from[1]}px) rotate(${a}rad) translate(-60px, -65px)` }} onPointerDown={() => leave(900)} onClick={(e) => onCatch(e.detail ? theStage()?.toPicture(e.clientX, e.clientY) ?? to : [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2])} />;
}
function Ask({ at: p, f, done }: { at: P; f: Field; done: (w: Wish) => void }) {
  const [text, set] = useState(''), box = useRef<HTMLDivElement>(null), now = useRef(''), close = () => { now.current = ''; flown(); }, keep = () => { if (!text.trim()) { box.current?.querySelector('input')?.focus(); return; } const w = make(text, fromSky(f, p)); close(); done(w); };
  useLayoutEffect(() => { now.current = text; }, [text]); useEffect(() => () => { if (now.current.trim()) { make(now.current, fromSky(f, p)); flown(); } }, []); // eslint-disable-line -- walked away in mid-sentence: the words go up all the same
  useEffect(() => { box.current?.querySelector('input')?.focus({ preventScroll: true }); const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node) && !box.current?.querySelector('input')?.value.trim()) close(); }; addEventListener('pointerdown', away); return () => removeEventListener('pointerdown', away); }, []); // eslint-disable-line
  return (
    <div className="pin still rf-ask"><Card at={p} side={p[1] > 250 ? 'above' : 'below'} gap={18} className="slip rf-wish"><div ref={box} className="ask" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }}>
      <input value={text} maxLength={60} placeholder="许个愿" aria-label="许个愿" spellCheck={false} onChange={(e) => set(e.target.value)} onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); keep(); } }} />
      <button type="button" className="say" onClick={close}>算了</button><button type="button" className="do" onClick={keep}>放上去</button>
    </div></Card></div>
  );
}

// ---- berries -------------------------------------------------------------------------------------------------------
const SNOW: P[] = [[34, 672], [70, 690], [88, 716], [112, 742], [150, 736], [170, 752], [198, 776], [226, 772], [246, 748], [262, 816], [300, 744], [318, 838], [40, 812], [76, 822], [18, 690], [140, 858], [205, 790], [118, 726]];
/** Snow that comes off the branches when they are touched. */
function Crumbs() {
  const n = roof.use((s) => s.shaken); if (!n) return null;
  return <div className="rf-crumbs" key={n} aria-hidden="true">{SNOW.map(([x, y], i) => <i key={i} style={{ left: x, top: y, width: 4 + (i * 7) % 6, height: 4 + (i * 7) % 6, '--dx': `${((i * 37 + n * 11) % 34) - 17}px`, '--dy': `${70 + (i * 53) % 80}px`, animationDelay: `${(i * 29) % 190}ms`, animationDuration: `${780 + (i * 71) % 420}ms` } as CSSProperties} />)}</div>;
}
