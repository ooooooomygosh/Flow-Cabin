// The words of the song on the desktop. There is no window to be seen, only the words; what lies between them belongs to whatever is below. When the hand comes near a bar appears over them,
// and they can be taken elsewhere. Locked, they let everything through but the lock itself.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { Cover, Icon, cx, type IconName } from '../ui/index.tsx';
import { bridge } from '../bridge/index.ts';
import { thumb } from '../lib/thumb.ts';
import { INK_TINT, hexToLch, lchToHex } from '../lib/tint.ts';
import { Flow, Sung, lyricTime, onClock, running, useActiveLine, type LyricLine } from '../lyrics/index.tsx';
import { ask, connect, link, share, tune } from './link.ts';
import { BAR, DYES, FLOATS, LAYS, roomFor, sizeBy, type Dye, type Floats, type Lay, type Spot } from './shape.ts';
import { Run } from './Things.tsx';
import './desk.css';

const DYED: Record<Exclude<Dye, 'cover'>, string> = { cream: '#fff6e3', gold: '#f3d08e' };
/** The colour of the cover, as light as letters on a desktop have to be. */
const dyeOf = (d: Dye, accent: string): string => { if (d !== 'cover') return DYED[d]; const [, C, h] = hexToLch(accent); return lchToHex(.87, Math.min(.105, C), h); };
const spotNow = (): Spot => ({ x: window.screenX, y: window.screenY, width: innerWidth, height: innerHeight });
/** Where a way of lying goes that has no place yet: a line over the lower edge, a column and a wall at the right. */
function firstSpot(lay: Lay, size: number): Spot {
  const r = roomFor(lay, size), s = window.screen as Screen & { availLeft?: number; availTop?: number }, l = s.availLeft ?? 0, t = s.availTop ?? 0, tall = lay === 'column' || lay === 'wall';
  return { ...r, x: Math.round(l + (tall ? s.availWidth - r.width - 48 : (s.availWidth - r.width) / 2)), y: Math.round(t + (tall ? (s.availHeight - r.height) / 2 : s.availHeight - r.height - 24)) };
}
const within = (el: Element | null, x: number, y: number, air = 0): boolean => { const r = el?.getBoundingClientRect(); return !!r && r.width > 0 && x >= r.left - air && x <= r.right + air && y >= r.top - air && y <= r.bottom + air; };

export function DeskWords() {
  const { s, more, sheet, alive } = link.use((l) => ({ s: l.s, more: l.more, sheet: l.sheet, alive: l.alive })), f = more?.floats ?? FLOATS, { lay, size, locked } = f, [near, setNear] = useState(false), [picks, setPicks] = useState(false), held = useRef(false), bar = useRef<HTMLDivElement>(null), body = useRef<HTMLDivElement>(null);
  useEffect(() => connect('words'), []);

  // The pointer is told of wherever it is. Over the words or the bar the window takes presses, everywhere else they fall through.
  useEffect(() => {
    let gone: ReturnType<typeof setTimeout> | undefined, solid: boolean | null = null, on = false; const let2 = (v: boolean) => { if (v !== solid) { solid = v; bridge.window.through(!v); } };
    const off = bridge.window.onPointer(({ x, y }) => {
      if (held.current) return; const over = within(body.current, x, y, on ? 10 : 0), at = within(bar.current, x, y, 4), inside = over || (on && at);
      let2(locked ? on && at : inside); if (inside) { clearTimeout(gone); gone = undefined; if (!on) { on = true; setNear(true); } } else if (on && !gone) gone = setTimeout(() => { gone = undefined; on = false; setNear(false); setPicks(false); }, 420);
    });
    let2(false); return () => { off(); clearTimeout(gone); };
  }, [locked]);

  // Another way of lying goes to its own place; other letters need another room, and the lower edge (or the right one) stays where it is.
  const was = useRef<{ lay: Lay; size: number } | null>(null);
  useEffect(() => {
    if (!more) return; const old = was.current; was.current = { lay, size }; if (old && old.lay === lay && old.size === size) return;
    if (!old || old.lay !== lay) { const kept = f.spots[lay]; if (old || kept || lay !== 'line') { const to = kept ?? firstSpot(lay, size); bridge.window.place({ ...to, ...roomFor(lay, size, to) }); } else { const r = roomFor(lay, size, { width: innerWidth, height: innerHeight }); bridge.window.place({ ...r, x: window.screenX, y: window.screenY + innerHeight - r.height }); } return; }
    const n = spotNow(), r = roomFor(lay, size, n); bridge.window.place({ ...r, x: lay === 'column' ? n.x + n.width - r.width : n.x, y: lay === 'column' ? n.y : n.y + n.height - r.height });
  }, [lay, size, !!more]); // eslint-disable-line
  const keep = (set: Partial<Floats> = {}) => tune({ ...set, spots: { ...f.spots, [lay]: spotNow() } });

  const take = (e: PointerEvent, how: 'move' | 'size') => {
    if (e.button || locked) return; e.preventDefault(); e.stopPropagation(); const el = e.currentTarget as HTMLElement, id = e.pointerId, from = spotNow(), sx = e.screenX, sy = e.screenY; let raf = 0, to: Parameters<typeof bridge.window.place>[0] | null = null; el.setPointerCapture(id); held.current = true; bridge.window.place({ grab: true });
    const move = (m: globalThis.PointerEvent) => { const dx = m.screenX - sx, dy = m.screenY - sy; to = how === 'move' ? { dx, dy } : { width: lay === 'column' ? from.width : Math.max(280, from.width + dx), height: lay === 'column' || lay === 'wall' ? Math.max(280, from.height + dy) : from.height }; raf ||= requestAnimationFrame(() => { raf = 0; bridge.window.place(to!); }); };
    const up = () => { cancelAnimationFrame(raf); if (to) bridge.window.place(to); held.current = false; el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); setTimeout(() => keep(), 80); }; el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };

  const t = s?.track ?? null, dye = dyeOf(f.dye, (s?.tint ?? INK_TINT).accent), font = sheet?.font ?? 'serif', ours = sheet && sheet.trackId === t?.id ? sheet : null, timed = ours?.status === 'ok' && !!ours.data && ours.data.kind !== 'plain';
  const name: LyricLine | null = t && { start: 0, end: 0, text: t.title, translation: t.artist }, shown = { name, second: ours?.translation !== false, font };
  if (!alive || !t) return <div className="dw" />;
  return (
    <div className={cx('dw', `dw-${lay}`, near && 'near', locked && 'locked', `ly-${font}`)} style={{ '--size': `${size}px`, '--dye': dye, '--bar': `${BAR}px` } as CSSProperties}>
      <div ref={bar} className="dw-bar" role="toolbar" aria-label="桌面歌词">{locked ? <Tool icon="unlock" label="解开，能拖能点" run={() => tune({ locked: false })} />
        : picks ? <>{LAYS.map((l) => <button key={l.id} type="button" className={cx('dw-word', l.id === lay && 'on')} aria-pressed={l.id === lay} onClick={() => { setPicks(false); if (l.id !== lay) keep({ lay: l.id }); }}>{l.name}</button>)}</>
        : <><Tool icon="prev" label="上一首" run={() => ask('prev')} /><Tool icon={s?.playing ? 'pause' : 'play'} label={s?.playing ? '暂停' : '播放'} run={() => ask('toggle')} /><Tool icon="next" label="下一首" run={() => ask('next')} /><hr />
          <button type="button" className="dw-word" title="换个样式" onClick={() => setPicks(true)}>{LAYS.find((l) => l.id === lay)!.name}</button><Tool icon="minus" label="小一点" off={sizeBy(size, -1) === size} run={() => tune({ size: sizeBy(size, -1) })} /><Tool icon="plus" label="大一点" off={sizeBy(size, 1) === size} run={() => tune({ size: sizeBy(size, 1) })} />
          <span className="dw-dyes" role="radiogroup" aria-label="颜色">{DYES.map((d) => <button key={d.id} type="button" role="radio" aria-checked={d.id === f.dye} aria-label={d.name} title={d.name} className={cx(d.id === f.dye && 'on')} style={{ '--d': dyeOf(d.id, (s?.tint ?? INK_TINT).accent) } as CSSProperties} onClick={() => tune({ dye: d.id })} />)}</span>
          {timed && ours!.data!.lines.some((l) => l.translation) && <button type="button" className={cx('dw-word', ours!.translation && 'on')} aria-pressed={ours!.translation} title={ours!.translation ? '收起翻译' : '附上翻译'} onClick={() => ask('translate')}>译</button>}<hr />
          <Tool icon="lock" label="锁住，点击会穿过去" run={() => { tune({ locked: true }); setPicks(false); }} /><Tool icon="close" label="关掉" run={() => bridge.window.close()} /></>}
      </div>
      <div ref={body} className="dw-body" onPointerDown={(e) => take(e, 'move')} onDoubleClick={() => { if (!locked) ask('show'); }}>
        {lay === 'line' && <One {...shown} />}{lay === 'pair' && <Two {...shown} />}{lay === 'column' && <Upright {...shown} />}
        {lay === 'wall' && (timed ? <div key={t.id} className={cx(`dw-song ly ly-${font}`, !ours!.translation && 'ly-no-tr', !ours!.roman && 'ly-no-ro')}><Flow data={ours!.data!} look={`${font}${ours!.translation}${ours!.roman}${size}`} /></div> : <One {...shown} />)}
        {lay === 'glass' && <Strip cover={<Cover src={thumb(t.cover, 384)} title={t.album ?? t.title} artist={t.artist} />} run={<Run track={t} on />}><One {...shown} short /></Strip>}
        {!locked && <i className="dw-grip" onPointerDown={(e) => take(e, 'size')} aria-hidden="true" />}
      </div>
    </div>
  );
}
function Tool({ icon, label, off, run }: { icon: IconName; label: string; off?: boolean; run: () => void }) { return <button type="button" className="dw-tool" aria-label={label} title={label} disabled={off} onClick={run}><Icon name={icon} size={16} strokeWidth={1.6} /></button>; }

interface Shown { /** Stands there while nobody sings. */ name: LyricLine | null; second: boolean; font: string }
/** One line, and what it means below it. The one that leaves stays for its fade while the next arrives. */
function One({ name, second, font, short }: Shown & { short?: boolean }) {
  const { line: sung, next } = useActiveLine(), line = sung ?? name, n = useRef(0), key = line === name ? name?.text : line, [items, setItems] = useState<{ key: number; line: LyricLine; out: boolean }[]>([]);
  useLayoutEffect(() => { setItems((a) => [...a.slice(-1).map((x) => ({ ...x, out: true })), ...(line ? [{ key: ++n.current, line, out: false }] : [])]); const t = setTimeout(() => setItems((a) => (a.some((x) => x.out) ? a.filter((x) => !x.out) : a)), 340); return () => clearTimeout(t); }, [key]); // eslint-disable-line
  const under = (l: LyricLine, out: boolean) => (l.start === 0 && l.end === 0 ? l.translation : (second && l.translation) || (short && !out ? next?.text : undefined));
  return <div className="dw-one ly-sub">{items.map((x) => <Sung key={x.key} line={x.line} out={x.out} under={under(x.line, x.out)} font={font} />)}</div>;
}
/** Two lines that take turns, one at the left and one at the right: the eye goes back and forth, and one always sees what comes. */
function Two({ name, font }: Shown) {
  const { index, line, next } = useActiveLine(), all = link.use((l) => l.sheet?.data?.lines), up = next && all ? all.indexOf(next) : -1, now = line ? index : up >= 0 ? up - 1 : 0, rows: (LyricLine | null)[] = [null, null];
  const first = line ?? name, a = ((now % 2) + 2) % 2; rows[a] = first; rows[1 - a] = next ?? null;
  return <div className="dw-two ly-sub">{rows.map((l, i) => <div key={i} className={cx(i !== a && 'next')}>{l && <Sung key={l === name ? 'name' : `${l.start}/${l.text}`} line={l} out={false} font={font} under={l === name ? name?.translation : undefined} />}</div>)}</div>;
}
/** Upright, as on a scroll: from top to bottom, the next line to the left of it. The light goes from one character to the next. */
function Upright({ name, second }: Shown) {
  const { line, next } = useActiveLine(), now = line ?? name, under = now && (now === name ? now.translation : second ? now.translation : undefined);
  return <div className="dw-up">{now && <p key={now === name ? now.text : `${now.start}/${now.text}`} className="now"><Glow line={now} />{under && <small>{under}</small>}</p>}{next && <p key={`${next.start}/${next.text}`} className="next">{next.text}</p>}</div>;
}
function Glow({ line }: { line: LyricLine }) {
  const ref = useRef<HTMLSpanElement>(null), parts = line.words?.flatMap((w) => { const cs = /[a-z\d]/i.test(w.text) ? [w.text] : [...w.text], d = (w.end - w.start) / Math.max(1, cs.length); return cs.map((text, i) => ({ text, at: w.start + i * d, long: d })); });
  useEffect(() => { if (!parts) return; let raf = 0, shut = false; const put = () => { raf = 0; const t = lyricTime(); let left = false; [...ref.current!.children].forEach((c, i) => { const on = t >= parts[i].at; if (c.classList.contains('on') !== on) c.classList.toggle('on', on); left ||= !on; }); if (left && running() && !shut) raf = requestAnimationFrame(put); }; put(); const off = onClock(() => { if (!raf) put(); }); return () => { shut = true; cancelAnimationFrame(raf); off(); }; }, [line]); // eslint-disable-line
  return parts ? <span ref={ref} className="glow">{parts.map((p, i) => <b key={i} style={{ transitionDuration: `${Math.max(.12, Math.min(.9, p.long)).toFixed(2)}s` }}>{p.text}</b>)}</span> : <span>{line.text}</span>;
}
/** A strip of glass that has taken on the colours of the cover, and the desktop still comes through it. */
function Strip({ cover, run, children }: { cover: ReactNode; run: ReactNode; children: ReactNode }) {
  const line = useRef<HTMLElement>(null), s = link.use((l) => l.s); useEffect(() => { const put = () => line.current?.style.setProperty('transform', `scaleX(${share().toFixed(4)})`); put(); if (!s?.playing) return; const t = setInterval(put, 500); return () => clearInterval(t); }, [s]);
  return <div className="dw-strip"><div className="dw-stuff">{run}</div>{cover}{children}<u><i ref={line} /></u></div>;
}
