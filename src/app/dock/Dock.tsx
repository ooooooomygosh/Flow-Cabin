// The player: a bar of clear glass, a paperweight, at the foot of the painting. The song is a line cast into it. At rest it says what is on and how far it has come, and holds the
// button for it. When the hand comes it rises and shows the rest: one back, one on, the heart, how loud, and what comes next. That is all of it, and nothing that lay there before moves for it. How the songs follow each other and when they end is set in 接下来. The glass is drawn in glass.ts and moved in body.ts.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type MouseEvent, type PointerEvent, type ReactNode, type WheelEvent } from 'react';
import { Cover, Icon, Slider, cx, openMenu, type IconName } from '../../ui/index.tsx';
import { next, player, prev, setVolume, toggle, toggleMute, useCurrent } from '../../player/index.ts';
import { toArtist, toggleHeart, trackMenu, useHearted } from '../../library/index.tsx';
import { putSomethingOn } from '../../rooms/listen/start.ts';
import type { Camera } from '../../scene/camera.ts';
import { mapNow, onMap, pane, theStage, type Map2 } from '../../scene/look.ts';
import { besideSleeve } from '../../rooms/listen/place.ts';
import { useMoon } from '../../rooms/listen/sleep.ts';
import { clockSeen, slipAt } from '../../focus/place.ts';
import { useStays } from '../../focus/told.ts';
import { mmss, names } from '../../lib/format.ts';
import { recordId } from '../../shared/loose.ts';
import type { Track } from '../../shared/types.ts';
import { go, isPlace, isScene, nav, roomOf, seen, sideNow, togglePanel, type View } from '../nav.ts';
import { dock, hold } from './body.ts';
import { Lens } from './Lens.tsx';
import { FOOT, formOf, stays, type Need, type Slip } from './shape.ts';
import { Thread } from './thread/index.tsx';
import './dock.css';

/** One thing on the glass. A bead of glass goes with the hand from one to the next, and after a moment its name stands over it. */
function Key({ icon, label, says = label, on, size = 19, half, run, children }: { icon: IconName; label: string; /** What stands over it, if that is not its name. */ says?: string; on?: boolean; size?: number; /** Half as wide as the bead under it, if there is more than the mark. */ half?: number; run: (e: MouseEvent) => void; children?: ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null), over = () => { dock.hover(ref.current!, half); dock.say(ref.current, says); }, out = () => { dock.unhover(); dock.say(null); };
  useEffect(() => { if (ref.current?.matches(':hover, :focus-visible')) dock.say(ref.current, says); }, [says]); // only another word is news
  return <button ref={ref} type="button" className={cx('dk-key', on && 'on', half != null && 'more')} aria-label={label} aria-pressed={on} onClick={run} onPointerEnter={over} onPointerLeave={out} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) over(); }} onBlur={out}><Icon name={icon} size={size} strokeWidth={1.4} />{children}</button>;
}

export function Dock() {
  const t = useCurrent(), s = player.use((p) => ({ playing: p.playing, loading: p.loading, error: p.error, index: p.index })), view = nav.use((n) => n.view), beside = nav.use(sideNow), queue = nav.use((n) => n.panel === 'queue'), idle = nav.use((n) => n.idle), drawn = pane.use((p) => p.drawn);
  const hearted = useHearted(t?.id), held_ = useRef<{ cx: number; w: number; slip?: Slip; until?: number; view?: View; wall?: boolean }>({ cx: 0, w: 0 }), lie = useCallback((s: Slip) => (dock.open && held_.current.w === innerWidth ? stays(held_.current.slip, s, innerWidth - sideNow()) : s), []), room = useRoom(view, lie), scene = isScene(view), plain = !seen(view) || !drawn, rows = isPlace(view), tells = useStays() && rows, quiet = scene && idle && !beside && !tells, [near, setNear] = useState(false), [keyed, setKeyed] = useState(false), [w, setW] = useState(innerWidth), loud = useLoud(), moon = useMoon(), held = useRef(false);
  const [text, setText] = useState(80), [tail, setTail] = useState(28); // as wide as it is written
  const open = (near || keyed) && !quiet, shut = useRef<ReturnType<typeof setTimeout>>(undefined), hand = useRef(0), words = useRef<HTMLDivElement>(null);
  const from = held_.current, wall = (open && view === 'listen' && from.view === view && from.w === w ? from.wall! /* the queue pushes the wall aside: what was on it does not come into the glass under the hand */ : room.wall) && !!t && !s.error, slip = room.slip && open && from.w === w ? stays(from.slip, room.slip, w - beside) : room.slip, need: Need = { w, beside, open, wall, bare: !t, text, stay: open && from.slip?.w === slip?.w ? from.cx + (slip ? slip.x - from.slip!.x : 0) : undefined, tail, moon: moon != null, slip, until: open && from.w === w ? from.until : room.until }, form = formOf(need), top = FOOT + form.h; if (!open) held_.current = { cx: form.cx, w, slip, until: room.until, view, wall: room.wall };
  useEffect(() => { if (!open || beside || from.view === view) return; const n = setTimeout(() => { held_.current = { ...held_.current, view, wall: room.wall }; }, 400); return () => clearTimeout(n); }, [open, beside, view, room.wall]); // eslint-disable-line -- the hand was on the glass already when this room came: what the wall says counts from when its picture lies still

  useLayoutEffect(() => { dock.here(true); return () => dock.here(false); }, []);
  useLayoutEffect(() => { const size = () => { setW(innerWidth); dock.size(innerWidth, innerHeight); }; size(); addEventListener('resize', size); return () => removeEventListener('resize', size); }, []);
  useLayoutEffect(() => { dock.want({ ...need, hand: hand.current }); }, [w, beside, open, wall, !t, text, tail, moon != null, slip?.x, slip?.w, need.until]); // eslint-disable-line -- `need` is made of these
  useEffect(() => { if (!open) { dock.unhover(); dock.say(null); } }, [open]);
  useLayoutEffect(() => { const el = words.current; if (!el) return; const read = () => setText(Math.ceil(Math.max(...[...el.querySelectorAll<HTMLElement>('.in > :not(.gone) > *, .in > :is(b, button)')].map(wide), 30))); read(); void document.fonts.ready.then(read); }, [t, s.error, wall]);
  // Another song goes through the glass as a wave, in the direction one has turned. And if it starts or stops without the hand, it answers all the same.
  const was = useRef({ id: t?.id, n: s.index, plays: s.playing }), way = t?.id === was.current.id ? 1 : s.index >= was.current.n ? 1 : -1; useEffect(() => { const { id, n, plays } = was.current; was.current = { id: t?.id, n: s.index, plays: s.playing }; if (id !== t?.id) { if (id) dock.wave(s.index >= n ? 1 : -1); } else if (plays !== s.playing && dock.since > 700 && !document.hidden) dock.ring(s.playing ? 1 : .6); }, [t?.id, s.index, s.playing]);

  /** The hand is on the glass, or something that belongs to it is still open. Gone from there to the row over the song it finds that standing still, also if it leaves it for a moment. */
  const rests = useRef(false), rowed = useRef(0), busy = () => { if (document.querySelector('.desk-slip:hover')) rowed.current = performance.now(); return performance.now() - rowed.current < 700 || held.current || rests.current || !!document.querySelector('.menu, .dock .sl.drag'); };
  const come = (e: PointerEvent) => { clearTimeout(shut.current); hand.current = e.clientX; setNear(true); }, leave = () => { clearTimeout(shut.current); shut.current = setTimeout(function wait() { if (busy()) shut.current = setTimeout(wait, 300); else setNear(false); }, 380); };
  const inner = useRef<HTMLDivElement>(null); useEffect(() => { const el = inner.current!; el.addEventListener('pointerleave', leave); return () => { el.removeEventListener('pointerleave', leave); clearTimeout(shut.current); }; }, []); // eslint-disable-line -- asked of the page itself: React does not hear of it when a slip goes away under the hand, and the glass would stay open
  /** Where it is pressed it gives; let go, a ring runs through it from there. The line has an answer of its own. */
  const press = (e: PointerEvent) => {
    const el = (e.target as Element).closest<HTMLElement>('button, label'), first = el?.classList.contains('pp'), q = (el ?? (e.target as Element)).getBoundingClientRect(), [x, y] = el && q.width < 80 ? [q.left + q.width / 2, Math.min(q.top + q.height / 2, q.top + 22)] : [e.clientX, e.clientY]; if (e.button || (e.target as Element).closest('.dk-line, .sl')) return; dock.press(x, y); if (first) dock.bead(true);
    const up = (u: globalThis.PointerEvent) => { dock.release(); dock.bead(false); if (u.type === 'pointerup' && (!el || el.contains(u.target as Node))) dock.ring(first ? (player.get().playing ? .62 : 1) : el ? .5 : .34, x, y); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); }; addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  };
  const turn = (e: WheelEvent) => { if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return; const p = player.get(); if (p.muted && e.deltaY < 0) toggleMute(); setVolume(Math.max(0, Math.min(1, p.volume - e.deltaY / (e.deltaMode ? 40 : 900)))); };
  /** Where there is little room the panel pushes the glass away from under the hand that has opened it. As long as that rests, a second click closes it all the same, whatever lies there now. */
  const list = (e: MouseEvent) => {
    togglePanel('queue'); if (!e.detail || !nav.get().panel) return; const { clientX: x, clientY: y } = e, far = (m: { clientX: number; clientY: number }) => Math.hypot(m.clientX - x, m.clientY - y) > 8;
    const off = () => { rests.current = false; removeEventListener('pointermove', move, true); removeEventListener('click', again, true); }, move = (m: globalThis.PointerEvent) => { if (far(m)) off(); }, again = (c: globalThis.MouseEvent) => { off(); if (far(c)) return; c.stopPropagation(); togglePanel('queue'); }; rests.current = true; addEventListener('pointermove', move, true); addEventListener('click', again, true);
  };
  /** The menu stands on the glass, flush with the sleeve: the name it belongs to stays in sight. */
  const menu = (e: MouseEvent<HTMLElement>) => { if (!t) return; const at = { clientX: form.cx - form.l + 8, clientY: innerHeight - top - 8, currentTarget: e.currentTarget, preventDefault: () => e.preventDefault(), stopPropagation: () => e.stopPropagation() }; openMenu(at, trackMenu(at, [t])); };

  return (
    <footer ref={hold('root')} className={cx('dock', open && 'open', !t && 'dk-empty', plain && 'dk-plain', quiet && 'away', s.playing && 'plays')} aria-label="播放器" style={{ '--way': way } as React.CSSProperties}
      onFocus={(e: FocusEvent) => { if ((e.target as Element).matches(':focus-visible')) setKeyed(true); }} onBlur={(e: FocusEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setKeyed(false); }}>
      {plain && <Lens />}
      <div className="dk-in" ref={inner} onPointerEnter={come} onPointerDown={press} onPointerMove={(e) => dock.hand(e.clientX, e.clientY)} onWheel={turn} onContextMenu={menu}>
        <div className="dk-hit" style={{ left: -form.l - 10, width: form.l + form.r + 20, height: top + (rows ? 0 : 8) }} /> {/* over it stands a row of its own, which the glass does not take away from under a hand */}
        {!wall && <div className="dk-song" ref={hold('song')}>
          {t ? <button type="button" id="dk-sleeve" className="dk-sleeve" aria-label={view === 'listen' && t.album ? `打开《${t.album}》` : '去唱机'} onClick={() => (view === 'listen' && t.albumId ? go('album', { id: t.albumId }) : go('listen'))}><i className="disc" /><Swap id={recordId(t) ?? t.cover ?? t.id}><Cover src={t.cover} title={t.album ?? t.title} size={36} /></Swap></button>
            : <button type="button" className="dk-sleeve none" aria-label="去唱片架" onClick={() => go('shop')} />}
          <div className="dk-words" ref={words} style={{ width: form.text }}><Song t={t} error={s.error?.message} room={form.text} /></div>
        </div>}
        <div className="dk-keys" ref={hold('keys')}>
          <div className="prev" ref={hold('prv')} inert={!t}><Key icon="prev" label="上一首" run={prev} /></div>
          <Play playing={s.playing} loading={s.loading} run={t ? toggle : () => void putSomethingOn()} />
          <div className="next" ref={hold('nxt')} inert={!t}><Key icon="next" label="下一首" run={next} /></div>
          {t && <div className="dk-heart" ref={hold('heart')} inert={!form.heart}><Key icon={hearted ? 'heartFull' : 'heart'} on={hearted} label={hearted ? '取消喜欢' : '喜欢'} size={17} run={() => toggleHeart(t)} /></div>}
        </div>
        <Tail on={!!t} loud={loud && !open} moon={moon} wide={setTail} />
        {t && <Line open={open} drag={held} />}
        <div className="dk-side" ref={hold('side')}>
          <Volume line={form.loud} loud={loud} />
          {form.moon && <Key icon="moon" label={`${moon} 分钟后停`} size={16} half={24} run={list}><b className="num">{moon}</b></Key>}
          <Key icon="queue" label="接下来" on={queue} run={list} />
        </div>
        <div className="dk-say num" ref={hold('say')} aria-hidden="true" />
      </div>
    </footer>
  );
}

/** What the room asks of the glass. In the listening room the song stands on the wall already, unless its small words find no room beside the sleeve; where one sits down to work a row of its own stands over the song, and the glass is as long as that needs;
 *  on the seat in the train the cat sleeps, from this pixel of the painting on. Beside the settings there is no such row, but the clock still stands there: as long as it can be seen the glass keeps to the place right of it. */
const CAT = 1313;
function useRoom(view: View, lie: (s: Slip) => Slip): { wall: boolean; slip?: Slip; until?: number } {
  const [is, set] = useState({ told: true, x: 0, w: 500, cat: 0 }), aside = view === 'settings' && roomOf(view) === 'desk', desk = aside || isPlace(view); useLayoutEffect(() => {
    if (view !== 'listen' && view !== 'train' && !desk) return; let last = is, n: ReturnType<typeof setTimeout> | undefined; const see = (now: Map2) => { const m = (aside && (theStage() as Camera | null)?.rests()) || now, told = besideSleeve(now).w >= 76, { x, w } = aside && !clockSeen(m) ? { x: 0, w: 0 } : slipAt(m, innerWidth, sideNow(), isPlace(view) ? view : undefined), cat = Math.round(m.ox + CAT * m.k); if (last.told === told && last.x === x && last.w === w && last.cat === cat) return; last = { told, x, w, cat }; if (desk) { const s = { x, w }, to = lie(s); if (to === s) dock.want({ slip: w ? s : undefined, stay: undefined }); } clearTimeout(n); n = setTimeout(() => set(last), 90); }; // while a panel pushes the picture aside the glass goes with it, unless a hand is on it, and is only told again once it lies still
    see(mapNow()); clearTimeout(n); set(last); const off = onMap(see); return () => { off(); clearTimeout(n); };
  }, [view]); // eslint-disable-line -- `is` is only where it begins
  return useMemo(() => ({ wall: view === 'listen' && is.told, slip: desk && is.w ? { x: is.x, w: is.w } : undefined, until: view === 'train' ? is.cat : undefined }), [view, is]); // eslint-disable-line
}
/** The volume has just been changed, by whatever: its number shows for a moment. */
function useLoud(): boolean {
  const [on, set] = useState(false); useEffect(() => { let n: ReturnType<typeof setTimeout> | undefined; const off = player.subscribe((s, p) => { if (s.volume === p.volume && s.muted === p.muted) return; set(true); clearTimeout(n); n = setTimeout(() => set(false), 1100); }); return () => { off(); clearTimeout(n); }; }, []); return on;
}
const loudness = (v: number, muted: boolean) => (muted ? '静音' : `音量 ${Math.round(v * 100)}`);

/** What is on. The name of the song belongs to the sleeve: pressing one is pressing the other. The old name leaves, then the new one comes. A few pixels more than its room and it still stands whole, in the air after it. */
const SPARE = 8;
/** How long the words are, not the room they are given; not rounded down. */
/** 0 for what is not on the page just now: that has no width, only the word auto. */
const wide = (e: HTMLElement) => Math.ceil(parseFloat(getComputedStyle(e).width)) || 0;
function Song({ t, error, room }: { t?: Track; error?: string; room: number }) {
  const ref = useRef<HTMLDivElement>(null), [over, setOver] = useState([0, 0]); useLayoutEffect(() => { const long = (q: string) => { const e = ref.current?.querySelector<HTMLElement>(q); return e ? Math.max(0, wide(e) - room) : 0; }; setOver([long('.in:first-child > .now > *'), long('.in:nth-child(2) > .now > *')]); }, [t?.id, error, room]);
  const whole = [over[0] > SPARE && t?.title, over[1] > SPARE && t && (error ?? names(t.artists))].filter(Boolean).join('\u2003'), say = (now = false) => { if (whole) dock.say(ref.current, whole, now, true); }, hush = () => dock.say(null); // what is cut off stands whole over the words while the hand is on them
  useEffect(() => { if (ref.current?.matches(':hover')) { if (whole) say(true); else hush(); } }, [whole]); // eslint-disable-line -- only other words are news
  return <div ref={ref} className="dk-name" onPointerEnter={() => say()} onPointerLeave={hush} onFocus={(e) => { if (e.target.matches(':focus-visible')) say(); }} onBlur={hush}>
    {t ? <><Swap id={t.id} className="in" cut={over[0] > SPARE}><b><label htmlFor="dk-sleeve">{t.title}</label></b></Swap><Swap id={error ?? names(t.artists)} className="in" cut={over[1] > SPARE}>{error ? <span className="bad" role="alert">{error}</span> : <button type="button" onClick={() => t.artists[0] && toArtist(t.artists[0])}>{names(t.artists)}</button>}</Swap></>
      : <><div className="in"><b>唱机空着</b></div><div className="in"><button type="button" onClick={() => go('shop')}>去挑一张</button></div></>}
  </div>;
}
/** Shows its child, and for a moment the one before it on its way out. `cut`: it is too long and runs out softly, also while it leaves. */
function Swap({ id, children, className, cut = false }: { id: string; children: ReactNode; className?: string; cut?: boolean }) {
  const last = useRef({ id, child: children, cut }), [gone, setGone] = useState<{ id: string; child: ReactNode; cut: boolean } | null>(null);
  useLayoutEffect(() => { if (last.current.id !== id) { setGone(last.current); const n = setTimeout(() => setGone(null), 460); last.current = { id, child: children, cut }; return () => clearTimeout(n); } last.current.child = children; last.current.cut = cut; }, [id, children, cut]);
  return <div className={cx('swap', className)}>{gone && gone.id !== id && <div className={cx('gone', gone.cut && 'cut')} key={gone.id} aria-hidden="true" inert>{gone.child}</div>}<div className={cx('now', cut && 'cut')} key={id}>{children}</div></div>;
}

/** While a song is being fetched, a short arc goes slowly round the bead. */
function Play({ playing, loading, run }: { playing: boolean; loading: boolean; run: () => void }) {
  return <button type="button" className={cx('pp', playing && 'plays', loading && 'wait')} aria-label={playing ? '暂停' : '播放'} aria-busy={loading} onClick={run}>
    {loading && <svg className="spin" viewBox="-22 -22 44 44" aria-hidden="true"><circle r="19" strokeDasharray="22 200" /></svg>}
    <svg className="dk-sign" viewBox="0 0 20 20" aria-hidden="true"><path className="a" /><path className="b" /></svg>
  </button>;
}
/** The song itself, at rest beside the button and, when the hand is there, over the whole length of the glass. It is one line: body.ts moves it. */
function Line({ open, drag }: { open: boolean; drag: { current: boolean } }) {
  const time = player.use((p) => Math.floor(p.time)), len = player.use((p) => p.duration || p.queue[p.index]?.duration || 0), [at, setAt] = useState<number | null>(null), held = useCallback((v: number | null) => { drag.current = v != null; setAt(v); }, [drag]);
  return <><div className="dk-line" ref={hold('line')}><Thread open={open} onDrag={held} /></div>
    <div className="dk-from num" ref={hold('from')}>{mmss(at == null ? time : at * len)}</div><div className="dk-till num" ref={hold('till')}>{mmss(len || undefined)}</div></>;
}
/** Tells how wide it is, whenever it is written with another number of signs. */
function useWide(sign: string | null, wide: (w: number) => void) { const ref = useRef<HTMLElement>(null), n = sign?.replace(/\d/g, '0') ?? null; useLayoutEffect(() => { const read = () => wide(n && ref.current ? Math.ceil(ref.current.offsetWidth) : 0); read(); void document.fonts.ready.then(read); }, [n, wide]); return ref; }
/** At rest, on the right: how far the song has come, and if the music is going to stop, a moon and the minutes until then. While the volume is changed from elsewhere, that. */
function Tail({ on, loud, moon, wide }: { on: boolean; loud: boolean; moon: number | null; wide: (w: number) => void }) {
  const time = player.use((p) => Math.floor(p.time)), v = player.use((p) => loudness(p.volume, p.muted)), text = loud ? v : on ? mmss(time) : null, night = on && !loud && moon != null ? `${moon} 分` : '', ref = useWide(text && text + night, wide);
  return <div className="dk-tail num" ref={hold('tail')} aria-hidden="true"><span ref={ref}>{text}{night && <i><Icon name="moon" size={12} strokeWidth={1.5} />{night}</i>}</span></div>;
}
/** The button for silence and the line beside it. The number stands over them while it changes. */
function Volume({ line, loud }: { line: number; loud: boolean }) {
  const s = player.use((p) => ({ v: p.volume, muted: p.muted })), none = s.muted || !s.v, says = loudness(s.v, s.muted), box = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = box.current?.querySelector<HTMLElement>('.dk-key'); if (!el) return; if (loud) dock.say(el, says, true); else if (!el.matches(':hover')) dock.say(null); }, [loud, says]);
  return <div className="dk-vol" ref={box}><Key icon={none ? 'mute' : 'volume'} label={none ? '取消静音' : '静音'} says={says} run={toggleMute} /><div className={cx('room', !line && 'off')} style={{ width: line }} inert={!line}><Slider label="音量" value={s.muted ? 0 : s.v} onInput={(v) => { if (player.get().muted) toggleMute(); setVolume(v); }} step={.05} always /></div></div>;
}
