// The player: a bar of clear glass, a paperweight, at the foot of the painting. The song is a line cast into it. At rest it says what is on and how far it has come, and holds the
// button for it. When the hand comes it grows, and what is needed less often lies in a part of it that comes off, or, where that has no room, behind the row of buttons. The glass is drawn in glass.ts and moved in body.ts.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type MouseEvent, type PointerEvent, type ReactNode, type WheelEvent } from 'react';
import { SleepWords } from '../../rooms/listen/Sleep.tsx';
import { moon } from '../../rooms/listen/Moon.tsx';
import { justShut, useAway } from '../../rooms/listen/away.ts';
import { bed, bedSays } from '../../rooms/listen/sleep.ts';
import { Cover, Icon, Slider, cx, openMenu, type IconName } from '../../ui/index.tsx';
import { cycleRepeat, next, player, prev, setVolume, toggle, toggleMute, toggleShuffle, useCurrent } from '../../player/index.ts';
import { toggleHeart, trackMenu, useHearted } from '../../library/index.tsx';
import { focus, useReading } from '../../focus/index.tsx';
import { mapNow, onMap, pane, type Map2 } from '../../scene/look.ts';
import { besideSleeve } from '../../rooms/listen/place.ts';
import { slipAt } from '../../rooms/desk/place.ts';
import { bridge } from '../../bridge/index.ts';
import { mmss, names } from '../../lib/format.ts';
import type { Track } from '../../shared/types.ts';
import { go, isScene, nav, togglePanel, type View } from '../nav.ts';
import { dock, hold } from './body.ts';
import { Lens } from './Lens.tsx';
import { FOOT, GAP, formOf, onSong, stays, type Need, type Slip } from './shape.ts';
import { PANEL } from '../../scene/area.ts';
import { Thread } from './thread/index.tsx';
import './dock.css';

/** One thing on the glass. A bead of glass goes with the hand from one to the next, and after a moment its name stands over it. */
function Key({ icon, label, says = label, on, size = 19, run, children, className, wide = 17 }: { icon?: IconName; label: string; /** What stands over it; nothing if it has its word already. */ says?: string; on?: boolean; size?: number; run: () => void; children?: ReactNode; className?: string; wide?: number }) {
  const ref = useRef<HTMLButtonElement>(null), over = () => { dock.hover(ref.current!, wide); dock.say(children ? null : ref.current, says); }, out = () => { dock.unhover(); dock.say(null); };
  useEffect(() => { if (!children && ref.current?.matches(':hover, :focus-visible')) dock.say(ref.current, says); }, [says]); // eslint-disable-line -- only another word is news
  return <button ref={ref} type="button" className={cx('dk-key', on && 'on', className)} aria-label={label} aria-pressed={on} onClick={run} onPointerEnter={over} onPointerLeave={out} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) over(); }} onBlur={out}>{icon && <Icon name={icon} size={size} strokeWidth={1.4} />}{children}</button>;
}

export function Dock() {
  const t = useCurrent(), s = player.use((p) => ({ playing: p.playing, loading: p.loading, error: p.error, index: p.index })), view = nav.use((n) => n.view), beside = nav.use((n) => n.panel != null), queue = nav.use((n) => n.panel === 'queue'), idle = nav.use((n) => n.idle), drawn = pane.use((p) => p.drawn);
  const hearted = useHearted(t?.id), held_ = useRef<{ cx: number; w: number; slip?: Slip; until?: number; view?: View; wall?: boolean }>({ cx: 0, w: 0 }), lie = useCallback((s: Slip) => (dock.open && held_.current.w === innerWidth ? stays(held_.current.slip, s, innerWidth - (nav.get().panel ? PANEL : 0)) : s), []), room = useRoom(view, lie), scene = isScene(view), plain = !scene || !drawn, quiet = scene && idle && !beside, [near, setNear] = useState(false), [keyed, setKeyed] = useState(false), [more, setMore] = useState(false), [bedtime, setBedtime] = useState(false), [w, setW] = useState(innerWidth), loud = useLoud(), held = useRef(false);
  const [text, setText] = useState(80), [tail, setTail] = useState(28), [run, setRun] = useState(0); // as wide as it is written
  const open = (near || keyed) && !quiet, shut = useRef<ReturnType<typeof setTimeout>>(undefined), hand = useRef(0), words = useRef<HTMLDivElement>(null);
  const coming = useRef<{ x: number; on: boolean; t?: ReturnType<typeof setTimeout> } | null>(null), [kept_, setKept] = useState(false), kept = kept_ && open && !more;
  const from = held_.current, wall = (open && view === 'listen' && from.view === view && from.w === w ? from.wall! /* the queue pushes the wall aside: what was on it does not come into the glass under the hand */ : room.wall) && !!t && !s.error, slip = room.slip && open && from.w === w ? stays(from.slip, room.slip, w - (beside ? PANEL : 0)) : room.slip, need: Need = { w, beside, open, more: open && more, wall, bare: !t, text, stay: open && from.slip?.w === slip?.w && (!slip || Math.abs(slip.x - from.slip!.x) < 24) ? from.cx : undefined, kept, tail, run, slip, taken: view === 'train' /* the cat, on the seat beside her */, until: open && from.w === w ? from.until : room.until }, form = formOf(need), top = FOOT + form.h, apart = open && more; if (!open) held_.current = { cx: form.cx, w, slip, until: room.until, view, wall: room.wall };
  useEffect(() => { if (!open || beside || from.view === view) return; const n = setTimeout(() => { held_.current = { ...held_.current, view, wall: room.wall }; }, 400); return () => clearTimeout(n); }, [open, beside, view, room.wall]); // eslint-disable-line -- the hand was on the glass already when this room came: what the wall says counts from when its picture lies still
  const back = useRef(form); if (form.off || form.turn) back.current = form; // what was there last, for as long as it takes to go

  useLayoutEffect(() => { dock.here(true); return () => dock.here(false); }, []);
  useLayoutEffect(() => { const size = () => { setW(innerWidth); dock.size(innerWidth, innerHeight); }; size(); addEventListener('resize', size); return () => removeEventListener('resize', size); }, []);
  useLayoutEffect(() => { dock.want({ ...need, hand: hand.current }); }, [w, beside, open, more, wall, !t, text, kept, tail, run, slip?.x, slip?.w, need.taken, need.until]); // eslint-disable-line -- `need` is made of these
  useEffect(() => { if (!open) { free(); setMore(false); dock.unhover(); dock.say(null); } }, [open]);
  useLayoutEffect(() => { const el = words.current; if (!el) return; const read = () => setText(Math.ceil(Math.max(...[...el.querySelectorAll<HTMLElement>('.in > :not(.gone) > *, .in > :is(b, button)')].map(wide), 30))); read(); void document.fonts.ready.then(read); }, [t, s.error, wall]);
  // Another song goes through the glass as a wave, in the direction one has turned. And if it starts or stops without the hand, it answers all the same.
  const was = useRef({ id: t?.id, n: s.index, plays: s.playing }), way = t?.id === was.current.id ? 1 : s.index >= was.current.n ? 1 : -1; useEffect(() => { const { id, n, plays } = was.current; was.current = { id: t?.id, n: s.index, plays: s.playing }; if (id !== t?.id) { if (id) dock.wave(s.index >= n ? 1 : -1); } else if (plays !== s.playing && dock.since > 700 && !document.hidden) dock.ring(s.playing ? 1 : .6); }, [t?.id, s.index, s.playing]);

  /** The hand is on the glass, or something that belongs to it is still open. */
  const busy = () => held.current || !!document.querySelector('.menu, .dock .sl.drag, .dock .slip');
  const come = (e: PointerEvent) => { clearTimeout(shut.current); hand.current = e.clientX; setNear(true); if (open || !t || wall) return; const on = onSong(form, e.clientX, innerHeight - e.clientY); clearTimeout(coming.current?.t); coming.current = { x: e.clientX, on, t: on ? undefined : setTimeout(free, 60) }; setKept(true); }, leave = () => { clearTimeout(shut.current); shut.current = setTimeout(function wait() { if (busy()) shut.current = setTimeout(wait, 300); else setNear(false); }, 380); };
  const inner = useRef<HTMLDivElement>(null); useEffect(() => { const el = inner.current!; el.addEventListener('pointerleave', leave); return () => { el.removeEventListener('pointerleave', leave); clearTimeout(shut.current); }; }, []); // eslint-disable-line -- asked of the page itself: React does not hear of it when a slip goes away under the hand, and the glass would stay open
  /** Sleeve and words wait where they are while the hand is on them, or still on its way there from the right. Once it goes on, they make room. */
  const free = () => { clearTimeout(coming.current?.t); coming.current = null; setKept(false); }, move = (e: PointerEvent) => { dock.hand(e.clientX, e.clientY); const c = coming.current; if (!c) return; clearTimeout(c.t); if (onSong(form, e.clientX, innerHeight - e.clientY)) c.on = true; else if (!c.on && e.clientX <= c.x) c.t = setTimeout(free, 80); else free(); c.x = e.clientX; };
  useEffect(free, [t?.id, wall, more]); // eslint-disable-line -- another name may need another room
  /** Where it is pressed it gives; let go, a ring runs through it from there. The line has an answer of its own. */
  const press = (e: PointerEvent) => {
    const el = (e.target as Element).closest<HTMLElement>('button'), first = el?.classList.contains('pp'), q = (el ?? (e.target as Element)).getBoundingClientRect(), [x, y] = el && q.width < 80 ? [q.left + q.width / 2, Math.min(q.top + q.height / 2, q.top + 22)] : [e.clientX, e.clientY]; if (e.button || (e.target as Element).closest('.slip, .dk-line, .sl')) return; dock.press(x, y); if (first) dock.bead(true);
    const up = (u: globalThis.PointerEvent) => { dock.release(); dock.bead(false); if (u.type === 'pointerup' && (!el || el.contains(u.target as Node))) dock.ring(first ? (player.get().playing ? .62 : 1) : el ? .5 : .34, x, y); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); }; addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
  };
  const turn = (e: WheelEvent) => { if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return; const p = player.get(); if (p.muted && e.deltaY < 0) toggleMute(); setVolume(Math.max(0, Math.min(1, p.volume - e.deltaY / (e.deltaMode ? 40 : 900)))); };
  // The slip goes with the part it lies on. And who came by Tab and stood on something that has just been put away stands on the three dots: otherwise nothing would tell the glass that it may close.
  useEffect(() => { if (!more) setBedtime(false); }, [more]); useEffect(() => { if (keyed && (!document.activeElement || document.activeElement === document.body)) document.querySelector<HTMLElement>('.dk-side > :last-child')?.focus(); }, [keyed, more, bedtime]);
  useEffect(() => { if (!more) return; const key = (e: KeyboardEvent) => { if (e.key !== 'Escape' || document.querySelector('.menu, .dialog, .dock .slip')) return; e.preventDefault(); e.stopPropagation(); if (document.activeElement?.closest('.dk-more')) document.querySelector<HTMLElement>('.dk-side > :last-child')?.focus(); setMore(false); }; addEventListener('keydown', key, true); return () => removeEventListener('keydown', key, true); }, [more]);
  /** The menu stands on the glass, flush with the sleeve: the name it belongs to stays in sight. */
  const menu = (e: MouseEvent<HTMLElement>) => { if (!t) return; const at = { clientX: form.cx - form.l + 8, clientY: innerHeight - top - 8, currentTarget: e.currentTarget, preventDefault: () => e.preventDefault(), stopPropagation: () => e.stopPropagation() }; openMenu(at, trackMenu(at, [t])); };

  return (
    <footer ref={hold('root')} className={cx('dock', open && 'open', apart && 'apart', !t && 'dk-empty', plain && 'dk-plain', quiet && 'away', s.playing && 'plays')} aria-label="播放器" style={{ '--way': way } as React.CSSProperties}
      onFocus={(e: FocusEvent) => { if ((e.target as Element).matches(':focus-visible')) { setKeyed(true); free(); } }} onBlur={(e: FocusEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setKeyed(false); }}>
      {plain && <Lens />}
      <div className="dk-in" ref={inner} onPointerEnter={come} onPointerDown={press} onPointerMove={move} onWheel={turn} onContextMenu={menu}>
        <div className="dk-hit" style={{ left: -form.l - 10, width: form.l + form.r + (form.off && form.off + GAP) + 20, height: top + 8 }} />
        {!wall && <div className="dk-song" ref={hold('song')}>
          {t ? <button type="button" className="dk-sleeve" aria-label={t.album ? `打开《${t.album}》` : '听歌'} onClick={() => (t.albumId ? go('album', { id: t.albumId }) : go('listen'))}><i className="disc" /><Swap id={t.albumId ?? t.cover ?? t.id}><Cover src={t.cover} title={t.album ?? t.title} size={36} /></Swap></button>
            : <button type="button" className="dk-sleeve none" aria-label="去唱片店" onClick={() => go('shop')} />}
          <div className="dk-words" ref={(el) => { words.current = el; hold('words')(el); }} inert={form.turn && !!t} style={{ width: form.text }}><Song t={t} error={s.error?.message} room={form.text} /></div>
          {t && <div className="dk-heart" ref={hold('heart')} inert={!form.heart || form.turn || kept}><Key icon={hearted ? 'heartFull' : 'heart'} on={hearted} label={hearted ? '取消喜欢' : '喜欢'} size={17} run={() => toggleHeart(t)} /></div>}
        </div>}
        {wall && <div className="dk-order" ref={hold('order')}><Order /></div>}
        <div className="dk-keys" ref={hold('keys')}>
          <div className="prev" ref={hold('prv')} inert={!t || kept}><Key icon="prev" label="上一首" run={prev} /></div>
          <Play playing={s.playing} loading={s.loading} />
          <div className="next" ref={hold('nxt')} inert={!t}><Key icon="next" label="下一首" run={next} /></div>
        </div>
        <Tail on={!!t} loud={loud && !open} wide={setTail} />
        {t && <Line open={open} drag={held} />}
        <div className="dk-side" ref={hold('side')}>
          <div className="dk-loud" ref={hold('loud')} inert={form.turn}>
            <Running wide={setRun} night={() => { if (view === 'listen') toMoon(); else if (!justShut(setBedtime)) { setMore(true); setBedtime(true); } }} />
            <Volume line={form.loud} loud={loud} />
            <Key icon="queue" label="接下来" on={queue} run={() => togglePanel('queue')} />
          </div>
          <Key icon={apart ? 'chevron' : 'more'} className={cx(apart && 'back')} label={apart ? '收回' : '还有'} run={() => setMore(!more)} />
        </div>
        <div className={cx('dk-more', back.current.turn && 'turn')} ref={hold('more')} inert={!apart} style={{ '--cell': `${back.current.cell}px` } as React.CSSProperties}>
          {!wall && t && <Order words />}
          <Sleep open={bedtime} set={setBedtime} onDone={() => setMore(false)} /><Focus onDone={() => setMore(false)} /><Cell icon="mini" label="桌宠" run={() => bridge.window.mini(true)} />
        </div>
        <div className="dk-say num" ref={hold('say')} aria-hidden="true" />
      </div>
    </footer>
  );
}

/** What the room asks of the glass. In the listening room the song stands on the wall already, unless its small words find no room beside the sleeve; on the desk a slip of paper lies over it, and the two keep to the same edges;
 *  on the seat in the train the cat sleeps, from this pixel of the painting on. */
const CAT = 1313;
function useRoom(view: View, lie: (s: Slip) => Slip): { wall: boolean; slip?: Slip; until?: number } {
  const [is, set] = useState({ told: true, x: 0, w: 500, cat: 0 }), desk = view === 'desk'; useLayoutEffect(() => {
    if (view !== 'listen' && view !== 'train' && !desk) return; let last = is, n: ReturnType<typeof setTimeout> | undefined; const see = (m: Map2) => { const told = besideSleeve(m).w >= 76, { x, w } = slipAt(m, innerWidth, nav.get().panel != null), cat = Math.round(m.ox + CAT * m.k); if (last.told === told && last.x === x && last.w === w && last.cat === cat) return; last = { told, x, w, cat }; if (desk) { const s = { x, w }, to = lie(s); if (to === s) dock.want({ slip: s, stay: undefined }); } clearTimeout(n); n = setTimeout(() => set(last), 90); }; // while a panel pushes the picture aside the glass goes with it, unless a hand is on it, and is only told again once it lies still
    see(mapNow()); clearTimeout(n); set(last); const off = onMap(see); return () => { off(); clearTimeout(n); };
  }, [view]); // eslint-disable-line -- `is` is only where it begins
  return useMemo(() => ({ wall: view === 'listen' && is.told, slip: desk ? { x: is.x, w: is.w } : undefined, until: view === 'train' ? is.cat : undefined }), [view, is]); // eslint-disable-line
}
/** The volume has just been changed, by whatever: its number shows for a moment. */
function useLoud(): boolean {
  const [on, set] = useState(false); useEffect(() => { let n: ReturnType<typeof setTimeout> | undefined; const off = player.subscribe((s, p) => { if (s.volume === p.volume && s.muted === p.muted) return; set(true); clearTimeout(n); n = setTimeout(() => set(false), 1100); }); return () => { off(); clearTimeout(n); }; }, []); return on;
}
const loudness = (v: number, muted: boolean) => (muted ? '静音' : `音量 ${Math.round(v * 100)}`);

/** What is on. The old name leaves, then the new one comes. A few pixels more than its room and it still stands whole, in the air after it. */
const SPARE = 8;
/** How long the words are, not the room they are given; not rounded down. */
const wide = (e: HTMLElement) => Math.ceil(parseFloat(getComputedStyle(e).width));
function Song({ t, error, room }: { t?: Track; error?: string; room: number }) {
  const ref = useRef<HTMLDivElement>(null), [over, setOver] = useState([0, 0]); useLayoutEffect(() => { const long = (q: string) => { const e = ref.current?.querySelector<HTMLElement>(q); return e ? Math.max(0, wide(e) - room) : 0; }; setOver([long('.in:first-child > .now > *'), long('.in:nth-child(2) > .now > *')]); }, [t?.id, error, room]);
  const whole = [over[0] > SPARE && t?.title, over[1] > SPARE && t && (error ?? names(t.artists))].filter(Boolean).join('\u2003'), say = (now = false) => { if (whole) dock.say(ref.current, whole, now, true); }, hush = () => dock.say(null); // what is cut off stands whole over the words while the hand is on them
  useEffect(() => { if (ref.current?.matches(':hover')) { if (whole) say(true); else hush(); } }, [whole]); // eslint-disable-line -- only other words are news
  return <div ref={ref} className="dk-name" onPointerEnter={() => say()} onPointerLeave={hush} onFocus={(e) => { if (e.target.matches(':focus-visible')) say(); }} onBlur={hush}>
    {t ? <><Swap id={t.id} className="in" cut={over[0] > SPARE}><b>{t.title}</b></Swap><Swap id={error ?? names(t.artists)} className="in" cut={over[1] > SPARE}>{error ? <span className="bad" role="alert">{error}</span> : <button type="button" onClick={() => go('library', { tab: 'artists', q: t.artists[0] })}>{names(t.artists)}</button>}</Swap></>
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
function Play({ playing, loading }: { playing: boolean; loading: boolean }) {
  return <button type="button" className={cx('pp', playing && 'plays', loading && 'wait')} aria-label={playing ? '暂停' : '播放'} aria-busy={loading} onClick={toggle}>
    {loading && <svg className="spin" viewBox="-22 -22 44 44" aria-hidden="true"><circle r="19" strokeDasharray="22 200" /></svg>}
    <svg className="sign" viewBox="0 0 20 20" aria-hidden="true"><path className="a" /><path className="b" /></svg>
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
/** At rest, on the right: the one time that counts just now. */
function Tail({ on, loud, wide }: { on: boolean; loud: boolean; wide: (w: number) => void }) {
  const time = player.use((p) => Math.floor(p.time)), v = player.use((p) => loudness(p.volume, p.muted)), r = useRun(), text = loud ? v : r ? r.text : on ? mmss(time) : null, ref = useWide(text && `${r && !loud ? '.' : ''}${text}`, wide);
  return <div className="dk-tail num" ref={hold('tail')} aria-hidden="true"><span ref={ref}>{r && !loud && <i className="dk-lamp" />}{text}</span></div>;
}
/** What runs beside the music: the focus timer, or the time until it falls silent. At the desk the clock there tells the first itself. */
function useRun(): { text: string; focus: boolean } | null {
  const mode = focus.use((f) => f.mode), r = useReading(), seen = nav.use((n) => n.view === 'desk'), night = useNight();
  if (mode !== 'idle' && !seen) return { text: r.left == null ? mmss(r.elapsed) : r.left < 0 ? `+${mmss(-r.left)}` : mmss(r.left), focus: true }; return night ? { text: night, focus: false } : null;
}
/** A small light beside the time that is left. It opens what it speaks of: the timer, or the slip for falling asleep. */
function Running({ wide, night }: { wide: (w: number) => void; night: () => void }) {
  const r = useRun(), ref = useWide(r && `${r.focus}${r.text}`, wide), says = r?.focus ? '看计时' : bedSays(), over = () => { const el = ref.current; if (el) { dock.hover(el, el.offsetWidth / 2 - 4); dock.say(el, says); } }, out = () => { dock.unhover(); dock.say(null); };
  return r && <button type="button" ref={ref as never} className="dk-run num" aria-label={r.focus ? `${says} ${r.text}` : says} onClick={() => { if (r.focus) togglePanel('focus'); else night(); }} onPointerEnter={over} onPointerLeave={out} onBlur={out}><i className="dk-lamp" />{r.text}</button>;
}
/** The button for silence and the line beside it. The number stands over them while it changes. */
function Volume({ line, loud }: { line: number; loud: boolean }) {
  const s = player.use((p) => ({ v: p.volume, muted: p.muted })), none = s.muted || !s.v, says = loudness(s.v, s.muted), box = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = box.current?.querySelector<HTMLElement>('.dk-key'); if (!el) return; if (loud) dock.say(el, says, true); else if (!el.matches(':hover')) dock.say(null); }, [loud, says]);
  return <div className="dk-vol" ref={box}><Key icon={none ? 'mute' : 'volume'} label={none ? '取消静音' : '静音'} says={says} run={toggleMute} /><div className={cx('room', !line && 'off')} style={{ width: line }} inert={!line}><Slider label="音量" value={s.muted ? 0 : s.v} onInput={(v) => { if (player.get().muted) toggleMute(); setVolume(v); }} step={.05} always /></div></div>;
}
/** Behind the three dots everything has its word under it. */
function Cell({ icon, label, name = label, on, run }: { icon: IconName; label: string; name?: string; on?: boolean; run: () => void }) { return <Key icon={icon} label={label} on={on} run={run} size={19} className="cell" wide={23}><span className="num">{name}</span></Key>; }
function Order({ words }: { words?: boolean }) {
  const s = player.use((p) => ({ shuffle: p.shuffle, repeat: p.repeat })), mix = s.shuffle ? '按顺序放' : '随机放', say = { off: '放完就停', all: '循环整张', one: '单曲循环' }[s.repeat], icon = s.repeat === 'one' ? 'repeatOne' as const : 'repeat' as const, round = s.repeat !== 'off';
  return words ? <><Cell icon="shuffle" label={mix} name="随机" on={s.shuffle} run={toggleShuffle} /><Cell icon={icon} label={say} name={s.repeat === 'one' ? '单曲' : '循环'} on={round} run={cycleRepeat} /></> : <><Key icon="shuffle" label={mix} on={s.shuffle} size={18} run={toggleShuffle} /><Key icon={icon} label={say} on={round} size={18} run={cycleRepeat} /></>;
}
function Focus({ onDone }: { onDone: () => void }) { const mode = focus.use((f) => f.mode), panel = nav.use((n) => n.panel === 'focus'); return <Cell icon={mode === 'break' ? 'cup' : 'timer'} label={mode === 'idle' ? '专注' : mode === 'break' ? '休息中' : '专注中'} name={mode === 'break' ? '休息' : '专注'} on={panel || mode !== 'idle'} run={() => { togglePanel('focus'); onDone(); }} />; }
/** The time the music still plays when it has been told to stop. Counted down by itself. */
function useNight(): string | null {
  const sleep = player.use((p) => p.sleep), record = bed.use((b) => b.record != null), [, again] = useState(0), left = typeof sleep === 'number' ? Math.max(0, sleep - Date.now()) : null;
  useEffect(() => { if (!left) return; const n = setTimeout(() => again((k) => k + 1), left % 60_000 + 20); return () => clearTimeout(n); }); return record ? '这张' : sleep === 'track' ? '这首' : left == null ? null : `${Math.max(1, Math.ceil(left / 60_000))} 分`;
}
const toMoon = () => { if (!justShut(moon)) moon.set((m) => ({ open: !m.open })); };
/** Stops the music later. In the listening room the slip for it lies at the moon. */
function Sleep({ open, set: setOpen, onDone }: { open: boolean; set: (v: boolean) => void; onDone: () => void }) {
  const wall = nav.use((n) => n.view === 'listen'), far = moon.use((m) => m.open), night = useNight(), box = useRef<HTMLSpanElement>(null), slip = useRef<HTMLDivElement>(null); useEffect(() => setOpen(false), [wall]); useAway(open, [box], () => setOpen(false), setOpen); // eslint-disable-line
  const press = () => { if (wall) toMoon(); else setOpen(!open); };
  return <span ref={box} className="dk-sleep"><Cell icon="moon" label={bedSays()} name={night ? `放完${night}`.replace(/放完(\d)/, '$1') : '听着睡'} on={night != null || (wall ? far : open)} run={press} />{open && <Paper><SleepWords slip={slip} onDone={() => { setOpen(false); onDone(); }} /></Paper>}</span>;
}
/** The paper of the room behind the glass: its colours follow the light that is on there. */
const PAPER = ['--paper', '--paper-2', '--pen', '--pen-2', '--pen-3', '--rule', '--mark'];
function Paper({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null); useLayoutEffect(() => { const room = document.querySelector('.stage'), e = ref.current!; if (room) { const look = getComputedStyle(room); for (const v of PAPER) e.style.setProperty(v, look.getPropertyValue(v)); } }, []);
  return <div ref={ref} className="slip li-slip li-moon">{children}</div>;
}
