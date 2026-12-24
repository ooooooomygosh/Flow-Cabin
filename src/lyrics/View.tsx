// The words on the wall: decides what there is to show and hands timed lyrics to the stage.
// Whoever shows it gives the size and the margins as custom properties: --ly-size, --ly-left, --ly-right (see lyrics.css).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx, openMenu } from '../ui/index.tsx';
import { bridge } from '../bridge/index.ts';
import { toast } from '../lib/bus.ts';
import { names } from '../lib/format.ts';
import { levels, play, player, seek, useCurrent } from '../player/index.ts';
import { fakeClock, goTo, isFake, onClock, running } from './clock.ts';
import { columnAt, columns } from './page.ts';
import { findLyrics, lyrics, reloadLyrics } from './state.ts';
import { ANCHOR, Stage } from './stage.ts';
import { part, sizeOf, whole } from './title.ts';
import type { Lyrics } from './types.ts';
import './lyrics.css';

/** `tail`: stands behind the names of artist and album. `onNamed`: whether the name of the song is standing large on the wall. `under`: from this height on something lies over the words. */
export function LyricsView({ className, tail, onNamed, under = null }: { className?: string; tail?: ReactNode; onNamed?: (on: boolean) => void; under?: number | null }) {
  const s = lyrics.use((l) => ({ status: l.status, data: l.data, size: l.size, font: l.font, translation: l.translation, roman: l.roman, failed: l.failed }));
  const [title] = useState(() => { const e = document.createElement('div'); e.className = 'ly-title'; return e; }), timed = s.status === 'ok' && !!s.data && s.data.kind !== 'plain', plain = s.status === 'ok' && s.data?.kind === 'plain';
  const tell = useRef(onNamed); tell.current = onNamed; useLayoutEffect(() => { if (!timed) tell.current?.(!plain); }, [timed, plain]);
  if (s.status === 'idle') return null;
  return (
    <section className={cx('ly', `ly-${s.font}`, !s.translation && 'ly-no-tr', !s.roman && 'ly-no-ro', className)} style={{ '--ly-scale': s.size } as CSSProperties} aria-label="歌词">
      {createPortal(<Name tail={tail} />, title)}
      {timed ? <Flow data={s.data!} title={title} look={`${s.size}${s.font}${s.translation}${s.roman}`} under={under} named={(on) => tell.current?.(on)} /> : s.status === 'ok' ? <Plain key={lyrics.get().trackId} data={s.data!} /> : <Still title={title}><Under status={s.status} failed={s.failed} /></Still>}
    </section>
  );
}

/** Title, artist and album, set large. It is one element that moves between the views, so nothing blinks when the words arrive. */
function Name({ tail }: { tail?: ReactNode }) {
  const t = useCurrent(), ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { ref.current?.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.22, .8, .24, 1)' }); }, [t?.id]);
  if (!t) return null; const [name, remark] = part(t.title), album = t.album && t.album !== t.title ? t.album : '';
  return <div ref={ref} style={{ '--n': sizeOf(name) } as CSSProperties}><h2 aria-label={name}>{whole(name)}</h2>{remark && <h3>{remark}</h3>}<p><span>{names(t.artists)}</span>{album && <i>{album}</i>}{tail}</p></div>;
}
function Still({ title, children }: { title: HTMLElement; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null); useLayoutEffect(() => { ref.current!.prepend(title); }, [title]);
  return <div className="ly-still" style={{ top: `${ANCHOR * 100}%` }}><div ref={ref}><div className="ly-under">{children}</div></div></div>;
}
function Under({ status, failed }: { status: string; failed?: boolean }) {
  if (status === 'loading') return <p className="ly-wait" role="status">正在找歌词</p>;
  if (failed) return <p className="leaves">歌词没取回来　<button type="button" onClick={reloadLyrics}>再试一次</button></p>;
  return <><Wave /><p className="ly-none leaves">{status === 'none' ? <>还没有这首的歌词　<button type="button" onClick={findLyrics}>找找看</button></> : '这首没有词'}</p></>;
}

/** The voice begins a breath after the needle is down, so the first sound of the line is never cut. */
const BREATH = .06;
export function Flow({ data, title, look, under = null, named }: { data: Lyrics; /** Stands over the first line. */ title?: HTMLElement; look: string; under?: number | null; named?: (on: boolean) => void }) {
  const host = useRef<HTMLDivElement>(null), stage = useRef<Stage>(null), /** The look the stage was last measured in. */ drawn = useRef(look);
  useLayoutEffect(() => {
    const s = new Stage(host.current!, data, {
      pick(i) { const at = Math.max(0, data.lines[i].start - lyrics.get().offset - BREATH); if (isFake()) fakeClock(at, true); else if (!goTo(at)) { seek(at); if (!player.get().playing) play(); } }, named,
      menu(e, i) { const l = data.lines[i]; openMenu(e, [{ label: '复制这一句', run: () => copy([l.text, l.translation].filter(Boolean).join('\n')) }, { label: '复制整首歌词', run: () => copy(data.lines.map((x) => x.text).join('\n')) }]); },
    }, title);
    stage.current = s; drawn.current = look; const off = bridge.window.onVisible((v) => s.show(v));
    return () => { off(); s.destroy(); stage.current = null; };
  }, [data, title]); // eslint-disable-line
  useLayoutEffect(() => { if (drawn.current === look) return; drawn.current = look; stage.current?.restyle(); }, [look]); useLayoutEffect(() => stage.current?.cover(under), [under, data]);
  return <div ref={host} className="ly-stage" />;
}
const copy = (text: string) => void navigator.clipboard.writeText(text).then(() => toast('复制好了'), () => toast('没能复制，剪贴板被占用了，再试一次'));

/** Words that nobody has timed: a booklet of columns, two of them open. It keeps pace with the song until a hand turns it. */
const COLUMN = [15, 18], GUTTER = 2.4, ROW = 1.7; // in em: a column may be a little narrower, so that two are open in a small window as well
export function Plain({ data }: { data: Lyrics }) {
  const ref = useRef<HTMLDivElement>(null), draft = useRef<HTMLDivElement>(null), [page, setPage] = useState<{ cols: [number, number][]; shown: number }>({ cols: [], shown: 2 }), [turned, turn] = useState<number | null>(null), wheel = useRef({ sum: 0, still: 0 });
  const rows = useMemo(() => [...data.lines.map((l) => ({ text: l.text, small: false })), ...(data.credits?.length ? [{ text: '', small: false }, ...data.credits.map((c) => ({ text: c.replace(/\s*[:：]\s*/, '　'), small: true }))] : [])], [data]);
  const last = Math.max(0, page.cols.length - page.shown), sung = player.use((s) => columnAt(s.time / s.duration, page.cols.length, page.shown)), at = Math.min(last, turned ?? sung);
  useLayoutEffect(() => {
    const el = ref.current!, lay = () => {
      const look = getComputedStyle(el), px = (n: string) => parseFloat(look.getPropertyValue(n)) || 0, room = el.clientWidth - px('--ly-left'), base = Math.max(16, Math.min(Math.max(20, px('--ly-size') * .385), room / (COLUMN[0] * 2 + GUTTER))), size = Math.round(base * (Number(look.getPropertyValue('--ly-scale')) || 1) * 2) / 2, half = (room - GUTTER * size) / 2, shown = half >= COLUMN[0] * size - 8 ? 2 : 1;
      el.style.setProperty('--p', `${size}px`); el.style.setProperty('--c', `${Math.floor(Math.min(COLUMN[1] * size, shown > 1 ? half : room))}px`); const h = [...draft.current!.children].map((c) => (c as HTMLElement).offsetHeight), high = Math.max(1, Math.floor(el.clientHeight / (size * ROW))) * size * ROW; setPage({ cols: columns(h, rows.map((r) => !r.text), high), shown });
    };
    lay(); const ro = new ResizeObserver(lay); ro.observe(el); ro.observe(draft.current!); document.fonts.addEventListener('loadingdone', lay); return () => { ro.disconnect(); document.fonts.removeEventListener('loadingdone', lay); };
  }, [rows]);
  const by = (n: number) => turn(Math.max(0, Math.min(last, at + n)));
  const roll = (d: number, now: number) => { const w = wheel.current; if (now < w.still) return; w.sum = Math.sign(d) === Math.sign(w.sum) ? w.sum + d : d; if (Math.abs(w.sum) < 40) return; by(Math.sign(w.sum)); w.sum = 0; w.still = now + 340; }; // one column at a time, also for a flick of the trackpad
  const key = (e: KeyboardEvent) => { const n = { ArrowRight: 1, ArrowDown: 1, PageDown: page.shown, End: page.cols.length, ArrowLeft: -1, ArrowUp: -1, PageUp: -page.shown, Home: -page.cols.length }[e.key]; if (!n) return; e.preventDefault(); e.stopPropagation(); by(n); };
  const say = (r: { text: string; small: boolean }, i: number) => <p key={i} className={r.small ? 'small' : undefined}>{r.text}</p>;
  return (
    <div ref={ref} className="ly-plain" tabIndex={0} role="group" aria-label={page.cols.length > page.shown ? `歌词，第 ${at + 1} 栏，共 ${page.cols.length} 栏` : undefined} onKeyDown={key} onWheel={(e) => { if (!e.ctrlKey) roll(Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY, e.timeStamp); }} onContextMenu={(e) => openMenu(e, [{ label: '复制整首歌词', run: () => copy(data.lines.map((l) => l.text).join('\n')) }])}>
      <div ref={draft} className="ly-draft" aria-hidden="true">{rows.map(say)}</div>
      <div className="ly-sheet" style={{ transform: `translateX(calc(${-at} * (var(--c) + ${GUTTER}em)))` }}>{page.cols.map(([a, b], i) => <div key={i} className={cx('ly-col', i >= at && i < at + page.shown && 'on')} style={{ left: `calc(${i} * (var(--c) + ${GUTTER}em))` }}>{rows.slice(a, b).map(say)}</div>)}</div>
    </div>
  );
}

/** No words: a pen draws the last seconds of the music along the wall. */
function Wave() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const STEP = 1.5, SPEED = 38, c = ref.current!, g = c.getContext('2d')!, calm = matchMedia('(prefers-reduced-motion: reduce)'), a = [0, 0, 0], ys: number[] = [];
    let raf = 0, last = 0, d = 0, w = 0, h = 0, ink = '', dyed = -1e9;
    // The height of the pen after `x` of paper: slow swing for the bass, quick for the voices, a tremor for the top.
    const pen = (x: number, l: number[]) => Math.sin(x / 11.7 + 1.4 * Math.sin(x / 53)) * l[0] + Math.sin(x / 4.6 + 1.7 * Math.sin(x / 31)) * l[1] + Math.sin(x / 1.9 + Math.sin(x / 13)) * l[2];
    const fit = () => {
      const px = devicePixelRatio, n = Math.ceil((w = c.clientWidth) / STEP) + 2; h = c.clientHeight; c.width = w * px; c.height = h * px; g.setTransform(px, 0, 0, px, 0, 0); ys.length = Math.min(ys.length, n);
      while (ys.length < n) { const x = -ys.length * STEP, k = calm.matches ? .2 + .16 * Math.sin(x / 47) : .012; ys.push(pen(x, [k, k * .5, k * .2])); }
    };
    const draw = (now: number) => {
      raf = 0; const dt = Math.min(.05, (now - last) / 1000 || .016), on = running() && !calm.matches; last = now; if (now - dyed > 400) { dyed = now; ink = getComputedStyle(c).color; } // the light of the room changes slowly
      if (on) {
        const l = levels(), to = [.02 + l.low * .56, .01 + l.mid * .32, .005 + l.high * .2]; for (let i = 0; i < 3; i++) a[i] += (to[i] - a[i]) * (1 - Math.exp(-dt * (to[i] > a[i] ? 14 : 4)));
        const n = Math.floor((d + SPEED * dt) / STEP) - Math.floor(d / STEP); for (let i = 1; i <= n; i++) { ys.unshift(pen((Math.floor(d / STEP) + i) * STEP, a)); ys.pop(); } d += SPEED * dt;
      }
      const tip = w - 4, slip = d % STEP, y = (i: number) => h / 2 + Math.max(-1, Math.min(1, ys[i])) * h * .46, end = Math.min(ys.length - 1, Math.floor(tip / STEP));
      g.clearRect(0, 0, w, h); g.lineWidth = 1.4; g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = ink; // older ink is fainter: a mask in lyrics.css
      g.beginPath(); g.moveTo(tip, y(0)); for (let i = 0; i <= end; i++) g.lineTo(tip - slip - i * STEP, y(i)); g.stroke(); g.beginPath(); g.arc(tip, y(0), 2.4, 0, 7); g.fill();
      if (on && !document.hidden) raf = requestAnimationFrame(draw);
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(draw); }; const ro = new ResizeObserver(() => { fit(); wake(); }); ro.observe(c); const off = onClock(wake), shown = bridge.window.onVisible((v) => { if (v) wake(); });
    return () => { cancelAnimationFrame(raf); ro.disconnect(); off(); shown(); };
  }, []);
  return <canvas ref={ref} className="ly-wave" aria-hidden="true" />;
}
