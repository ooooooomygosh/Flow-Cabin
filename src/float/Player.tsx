// The player as a window of its own. At rest it is only the thing itself: a cover, a record, a cassette, a window into the cabin. When the hand comes the song, its line and the buttons lie on it.
// 歌词 and 接下来 draw it out downwards, and whoever pulls at its edge decides how long it is; pushed together it is a strip.
import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type WheelEvent } from 'react';
import { Cover, Hosts, Icon, Slider, cx, openMenu, type IconName, type MenuItem } from '../ui/index.tsx';
import { bridge } from '../bridge/index.ts';
import { mmss } from '../lib/format.ts';
import { thumb } from '../lib/thumb.ts';
import { INK_TINT } from '../lib/tint.ts';
import { Flow, Plain } from '../lyrics/index.tsx';
import { focusTime, type MiniFocus, type MiniTrack } from '../mini/protocol.ts';
import { ask, connect, link, share, time, tune } from './link.ts';
import { Pane } from './Pane.tsx';
import { REPEAT_WORD, type More } from './protocol.ts';
import { FLOATS, SKINS, STRIP, formOf, type Form, type Skin } from './shape.ts';
import { Cassette, Deck, Run } from './Things.tsx';
import './player.css';

const Room = lazy(() => import('./Room.tsx'));
const useSize = () => { const [s, set] = useState([innerWidth, innerHeight] as const); useLayoutEffect(() => { const f = () => set([innerWidth, innerHeight]); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []); return s; };
const place = (p: { width?: number; height?: number }) => bridge.window.place({ ...p, slow: true });
/** Everything that does something by itself is not a handle for the window. */
const LIVE = 'button, a, input, .sl, .pl-line, .pl-words, .pl-next, .pl-looks, .menu';

export function PlayerWindow() {
  const { s, more, alive, seen } = link.use((l) => ({ s: l.s, more: l.more, alive: l.alive, seen: l.seen })), [w, h] = useSize(), form = formOf(w, h), f = more?.floats ?? FLOATS, [near, setNear] = useState(false), [keyed, setKeyed] = useState(false), [looks, setLooks] = useState(false), t = s?.track ?? null, tint = s?.tint ?? INK_TINT;
  useEffect(() => connect('player'), []);
  useEffect(() => { bridge.window.pin(f.pinned); }, [f.pinned]);
  // How long it was drawn out is remembered, for the next time.
  useEffect(() => { if (form !== 'tall' || !more) return; const n = setTimeout(() => { if (Math.abs(f.long - h) > 4) tune({ long: h }); }, 500); return () => clearTimeout(n); }, [h, form]); // eslint-disable-line
  const grow = (sheet: 'words' | 'next') => { if (form === 'tall' && f.sheet === sheet) { place({ height: w }); return; } tune({ sheet }); if (form !== 'tall') place({ height: Math.max(f.long, w + 200) }); };
  const leave = useRef<ReturnType<typeof setTimeout>>(undefined), on = near || keyed || looks;
  const key = useRef<(e: KeyboardEvent) => void>(undefined); useEffect(() => { const f = (e: KeyboardEvent) => key.current?.(e); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []); // the window as a whole listens: nothing in it has to be chosen first
  key.current = (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return; const v = more?.volume ?? 0; const did = e.key === ' ' ? !(e.target as Element).closest?.('button') && (ask('toggle'), true) : e.key === 'ArrowRight' ? (ask('seek', time() + 5), true) : e.key === 'ArrowLeft' ? (ask('seek', Math.max(0, time() - 5)), true) : e.key === 'ArrowUp' ? (ask('volume', v + .05), true) : e.key === 'ArrowDown' ? (ask('volume', v - .05), true) : e.key === 'Escape' ? (looks ? setLooks(false) : form === 'tall' ? place({ height: w }) : undefined, true) : false;
    if (did) e.preventDefault();
  };
  const menu = (e: React.MouseEvent) => { e.preventDefault(); if (h < 300 || !more) return; openMenu(e, menuOf(!!t, !!t?.hearted, f.pinned)); };
  /** The hand takes the window by whatever does nothing itself. */
  const drag = (e: PointerEvent) => {
    if (e.button || (e.target as Element).closest(LIVE)) return; if (looks) { setLooks(false); return; } const el = e.currentTarget as HTMLElement, x = e.screenX - window.screenX, y = e.screenY - window.screenY, id = e.pointerId; let raf = 0, to = { x: 0, y: 0 }, moved = false;
    const move = (m: globalThis.PointerEvent) => { if (m.pointerId !== id) return; to = { x: m.screenX - x, y: m.screenY - y }; if (!moved && Math.hypot(m.screenX - e.screenX, m.screenY - e.screenY) < 3) return; if (!moved) { moved = true; el.setPointerCapture(id); } raf ||= requestAnimationFrame(() => { raf = 0; bridge.window.place(to); }); };
    const up = () => { cancelAnimationFrame(raf); if (moved) bridge.window.place(to); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); }; el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };
  const silent = link.use((l) => l.sheet?.trackId === l.s?.track?.id && (l.sheet?.status === 'none' || l.sheet?.status === 'instrumental')), large = form === 'tall' && f.sheet === 'words' && silent;
  const skin = f.skin, runs = skin === 'cover' || skin === 'glass', head = form === 'tall' && !runs ? Math.round(Math.max(150, Math.min(h * .37, w * (skin === 'disc' ? .98 : .68)))) : 0, body = <Foot form={form} t={t} more={more} focus={s?.focus ?? null} playing={!!s?.playing} error={s?.error} thumbed={(runs && !large) || form === 'strip'} />;
  return (
    <div className={cx('pl', `pl-${skin}`, `is-${form}`, on && 'near', large && 'large', s?.playing && 'plays', !t && 'bare')} tabIndex={-1} style={{ '--ground': tint.ground, '--accent': tint.accent, '--head': `${head}px` } as CSSProperties} onPointerDown={drag} onContextMenu={menu}
      onPointerEnter={() => { clearTimeout(leave.current); setNear(true); }} onPointerLeave={() => { clearTimeout(leave.current); leave.current = setTimeout(() => { setNear(false); if (!keyed) setLooks(false); }, 260); }} onFocus={(e) => { if (e.target.matches(':focus-visible')) setKeyed(true); }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setKeyed(false); }}>
      {(runs || form === 'strip') && <Run track={t} on={seen && (form !== 'card' || !t)} />}
      {skin === 'disc' && form !== 'strip' && <Deck track={t} w={w} h={form === 'tall' ? head : h} ground={tint.ground} small={false} fade={form === 'tall'} />}
      {skin === 'tape' && form !== 'strip' && <div className="pl-case" style={{ height: form === 'tall' ? head : h }}><Cassette track={t} dyes={tint} /></div>}
      {skin === 'house' && form !== 'strip' && more && <div className="pl-frame" style={{ height: form === 'tall' ? head : h }}><Suspense><Room here={more.here} w={w} h={form === 'tall' ? head : h} /></Suspense></div>}
      {t && (runs || form === 'strip') && <Art t={t} form={large ? 'large' : form} />}
      {form === 'card' && <div className="pl-melt" />}
      {form === 'tall' && <div className="pl-sheet">{f.sheet === 'next' ? <Coming /> : <Words key={t?.id} />}</div>}
      {skin === 'glass' && form !== 'strip' ? <Pane className="pl-slab" round={26}>{body}</Pane> : body}
      {!t && <Bare alive={alive} />}
      {t && form !== 'strip' && <><Chip className="left" glass={skin === 'glass'}><Loud more={more} /><Small icon="lyrics" label="歌词" on={form === 'tall' && f.sheet === 'words'} run={() => grow('words')} /><Small icon="queue" label="接下来" on={form === 'tall' && f.sheet === 'next'} run={() => grow('next')} /><Small icon="looks" label="换个样子" on={looks} run={() => setLooks(!looks)} /></Chip></>}
      <Chip className="right" glass={skin === 'glass' && form !== 'strip'}>{form !== 'strip' && <Small icon="pin" label={f.pinned ? '不再放在最前面' : '一直放在最前面'} on={f.pinned} run={() => tune({ pinned: !f.pinned })} />}<Small icon={form === 'strip' ? 'square' : 'strip'} label={form === 'strip' ? '放大' : '收成一条'} run={() => place({ height: form === 'strip' ? w : STRIP })} /><Small icon="close" label="关掉" run={() => bridge.window.close()} /></Chip>
      {looks && form !== 'strip' && <Looks now={skin} pick={(id) => tune({ skin: id })} shut={() => setLooks(false)} />}
      <Hosts />
    </div>
  );
}

const menuOf = (song: boolean, hearted: boolean, pinned: boolean): MenuItem[] => [
  ...(song ? [{ label: hearted ? '取消喜欢' : '喜欢', icon: hearted ? 'heartFull' as const : 'heart' as const, run: () => ask('heart') }, { label: '桌面歌词', icon: 'lyrics' as const, run: () => bridge.window.float('words', true) }, { label: '', line: true }] : []),
  { label: '打开小屋', icon: 'house', run: () => ask('show') }, { label: pinned ? '不再放在最前面' : '一直放在最前面', icon: 'pin', run: () => tune({ pinned: !pinned }) }, { label: '关掉', icon: 'close', run: () => bridge.window.close() },
];

/** A few buttons on one piece: of glass where the player is glass, else of dark clear film. */
function Chip({ className, glass, children }: { className: string; glass: boolean; children: ReactNode }) { return glass ? <Pane className={cx('pl-chip', className)} round={13}><div>{children}</div></Pane> : <div className={cx('pl-chip film', className)}><div>{children}</div></div>; }
function Small({ icon, label, on, run }: { icon: IconName; label: string; on?: boolean; run: () => void }) { return <button type="button" className={cx('pl-small', on && 'on')} aria-label={label} title={label} aria-pressed={on} onClick={run}><Icon name={icon} size={17} strokeWidth={1.5} /></button>; }
/** How loud: the line comes out of its button when the hand is there. */
function Loud({ more }: { more: More | null }) {
  const v = more?.muted ? 0 : more?.volume ?? 0, wheel = (e: WheelEvent) => ask('volume', Math.max(0, Math.min(1, v - e.deltaY / (e.deltaMode ? 40 : 900))));
  return <div className="pl-loud" onWheel={wheel}><Small icon={v ? 'volume' : 'mute'} label={v ? '静音' : '出声'} run={() => ask('mute')} /><div><Slider value={v} onInput={(n) => ask('volume', n)} label="音量" always /></div></div>;
}

/** The cover: it fills the window, or lies small beside the name. From one to the other it is the same one. */
function Art({ t, form }: { t: MiniTrack; form: Form | 'large' }) {
  const ref = useRef<HTMLDivElement>(null), was = useRef<{ r: DOMRect; form: Form | 'large' } | null>(null), src = form === 'card' || form === 'large' ? t.cover : thumb(t.cover, 384), key = t.cover ?? t.album ?? t.title;
  useLayoutEffect(() => {
    const el = ref.current!, r = el.getBoundingClientRect(), old = was.current; was.current = { r, form }; if (!old || old.form === form || !r.width) return; const k = Math.max(old.r.width / r.width, old.r.height / r.height), x = old.r.left + (old.r.width - r.width) / 2 - r.left, y = Math.min(old.r.bottom, innerHeight) - r.bottom - (Math.min(old.r.height, old.r.width) - r.height) / 2;
    el.animate([{ transform: `translate(${x}px, ${y}px) scale(${k})` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.3, .9, .3, 1)' });
  }, [form]);
  useEffect(() => { const f = () => { if (ref.current && was.current) was.current.r = ref.current.getBoundingClientRect(); }; addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  return <div ref={ref} className={cx('pl-art', form === 'large' ? 'large' : form !== 'card' && 'small')}><Cover key={key} src={src} title={t.album ?? t.title} artist={t.artist} /></div>;
}

function Foot({ form, t, more, focus, playing, error, thumbed }: { form: Form; t: MiniTrack | null; more: More | null; focus: MiniFocus | null; playing: boolean; error?: string; thumbed: boolean }) {
  return <footer className={cx('pl-foot', thumbed && 'thumbed')} inert={!t}>
    <div className="pl-name"><div><b className="clip" title={t?.title}>{t?.title}</b><span className={cx('clip', error && 'bad')} title={t?.artist}>{error ?? (t && [t.artist, form !== 'strip' && t.album !== t.title && t.album].filter(Boolean).join(' · '))}</span></div>{focus && <Clock f={focus} />}{form !== 'strip' && <button type="button" className={cx('pl-heart', t?.hearted && 'on')} aria-label={t?.hearted ? '取消喜欢' : '喜欢'} aria-pressed={!!t?.hearted} onClick={() => ask('heart')}><Icon name={t?.hearted ? 'heartFull' : 'heart'} size={19} strokeWidth={1.5} /></button>}</div>
    <Line thin={form === 'strip'} />
    <Keys form={form} playing={playing} loading={!!more?.loading} shuffle={!!more?.shuffle} repeat={more?.repeat ?? 'all'} />
  </footer>;
}
function Clock({ f }: { f: MiniFocus }) { const ref = useRef<HTMLSpanElement>(null); useEffect(() => { const put = () => { if (ref.current) ref.current.textContent = mmss(Math.max(0, focusTime(f))); }; put(); const n = setInterval(put, 500); return () => clearInterval(n); }, [f]); return <span ref={ref} className={cx('pl-clock num', !f.running && 'still')} title={f.mode === 'focus' ? '专注' : '歇一会儿'} />; }

/** The line of the song. It is written straight to the page. */
function Line({ thin }: { thin: boolean }) {
  const ref = useRef<HTMLDivElement>(null), held = useRef<number | null>(null), s = link.use((l) => l.s), seen = link.use((l) => l.seen), long = s?.duration ?? 0;
  const put = () => { const el = ref.current; if (!el) return; const p = held.current ?? share(), at = p * long; el.style.setProperty('--p', p.toFixed(5)); const [a, b] = el.querySelectorAll('span'); if (a) a.textContent = mmss(at); if (b) b.textContent = long ? `-${mmss(Math.max(0, long - at))}` : ''; el.setAttribute('aria-valuenow', String(Math.round(at))); el.setAttribute('aria-valuetext', mmss(at)); };
  useEffect(() => { put(); if (!s?.playing || !seen) return; const n = setInterval(put, 200); return () => clearInterval(n); }, [s, seen]); // eslint-disable-line
  const at = (e: PointerEvent) => { const r = ref.current!.querySelector('i')!.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
  return <div ref={ref} className={cx('pl-line', thin && 'thin')} role="slider" tabIndex={0} aria-label="唱到哪里" aria-valuemin={0} aria-valuemax={Math.round(long)}
    onPointerDown={(e) => { if (e.button || !long) return; e.currentTarget.setPointerCapture(e.pointerId); held.current = at(e); e.currentTarget.classList.add('held'); put(); }} onPointerMove={(e) => { if (held.current == null) return; held.current = at(e); put(); }}
    onPointerUp={(e) => { if (held.current == null) return; ask('seek', held.current * long); e.currentTarget.classList.remove('held'); const v = held.current; setTimeout(() => { if (held.current === v) held.current = null; put(); }, 220); }} onPointerCancel={(e) => { held.current = null; e.currentTarget.classList.remove('held'); put(); }}><i><b /><s /></i>{!thin && <p className="num"><span /><span /></p>}</div>;
}

/** The buttons. Two arrows run on when one skips; the triangle opens into two bars. */
function Keys({ form, playing, loading, shuffle, repeat }: { form: Form; playing: boolean; loading: boolean; shuffle: boolean; repeat: More['repeat'] }) {
  const bead = useRef<HTMLElement>(null), at = useRef<{ x: number; on: boolean }>({ x: 0, on: false });
  /** The drop of light goes with the hand from button to button and stretches on its way. */
  const over = (e: PointerEvent) => { const b = (e.target as Element).closest('button'), i = bead.current, box = (e.currentTarget as HTMLElement).getBoundingClientRect(); if (!b || !i) return; const r = b.getBoundingClientRect(), x = r.left + r.width / 2 - box.left, d = x - at.current.x; i.style.opacity = '1'; if (at.current.on && Math.abs(d) > 1) i.animate([{ transform: `translate(${at.current.x}px, -50%) translateX(-50%)` }, { transform: `translate(${at.current.x + d * .6}px, -50%) translateX(-50%) scale(${1 + Math.min(.55, Math.abs(d) / 150)}, .84)`, offset: .45 }, { transform: `translate(${x}px, -50%) translateX(-50%) scale(.95, 1.05)`, offset: .82 }, { transform: `translate(${x}px, -50%) translateX(-50%)` }], { duration: 340, easing: 'cubic-bezier(.3, .7, .3, 1)' }); i.style.transform = `translate(${x}px, -50%) translateX(-50%)`; at.current = { x, on: true }; };
  const out = () => { if (bead.current) bead.current.style.opacity = '0'; at.current.on = false; };
  return <div className="pl-keys" onPointerOver={over} onPointerLeave={out}><i ref={bead} className="pl-bead" />
    {form !== 'strip' && <button type="button" className={cx('pl-key side', shuffle && 'on')} aria-label="随机播放" aria-pressed={shuffle} title={shuffle ? '按顺序放' : '随机放'} onClick={() => ask('shuffle')}><Icon name="shuffle" size={18} strokeWidth={1.6} /></button>}
    <Skip way={-1} /><button type="button" className={cx('pl-key pl-play', playing && 'plays', loading && 'wait')} aria-label={playing ? '暂停' : '播放'} onClick={() => ask('toggle')}><svg viewBox="0 0 24 24" aria-hidden="true"><path className="a" /><path className="b" /></svg></button><Skip way={1} />
    {form !== 'strip' && <button type="button" className={cx('pl-key side', repeat !== 'off' && 'on')} aria-label={REPEAT_WORD[repeat]} title={REPEAT_WORD[repeat]} onClick={() => ask('repeat')}><Icon name="repeat" size={18} strokeWidth={1.6} />{repeat === 'one' && <small>1</small>}</button>}
  </div>;
}
const ARROW = 'M1.200 1.500c0-.900.900-1.400 1.700-.900l8.300 5.500c.700.400.700 1.400 0 1.800l-8.300 5.500c-.800.500-1.700 0-1.700-.900Z';
function Skip({ way }: { way: 1 | -1 }) {
  const ref = useRef<SVGGElement>(null), go = () => { ask(way > 0 ? 'next' : 'prev'); const a = ref.current?.children; if (!a) return; const o = { duration: 380, easing: 'cubic-bezier(.3, .8, .3, 1)' }; a[0].animate([{ transform: 'translateX(-11px) scale(.2)', opacity: 0 }, { transform: 'none', opacity: 1 }], o); a[1].animate([{ transform: 'translateX(-11px)' }, { transform: 'none' }], o); a[2].animate([{ transform: 'translateX(-11px)', opacity: 1 }, { transform: 'translateX(0) scale(.2)', opacity: 0 }], o); };
  return <button type="button" className="pl-key" aria-label={way > 0 ? '下一首' : '上一首'} title={way > 0 ? '下一首' : '上一首'} onClick={go}><svg viewBox="0 0 24 14" className="skip" style={way < 0 ? { transform: 'scaleX(-1)' } : undefined} aria-hidden="true"><g ref={ref}><path d={ARROW} /><g><path d={ARROW} transform="translate(11 0)" /></g><g opacity="0"><path d={ARROW} transform="translate(22 0)" /></g></g></svg></button>;
}

function Words() {
  const s = link.use((l) => l.sheet), id = link.use((l) => l.s?.track?.id); if (!s || s.status === 'idle' || (s.trackId !== id && s.status !== 'loading')) return null;
  const look = `${s.font}${s.translation}${s.roman}`, cls = cx('pl-words ly', `ly-${s.font}`, !s.translation && 'ly-no-tr', !s.roman && 'ly-no-ro');
  if (s.status === 'ok' && s.data) return <section className={cls} aria-label="歌词">{s.data.kind === 'plain' ? <Plain data={s.data} /> : <Flow data={s.data} look={look} />}</section>;
  if (s.status === 'loading') return <p className="pl-say wait">正在找歌词</p>;
  return <p className="pl-say">{s.failed ? <>歌词没取回来<button type="button" onClick={() => ask('again-words')}>再试一次</button></> : s.status === 'none' ? <>还没有这首的歌词<button type="button" onClick={() => ask('find')}>去小屋里找</button></> : '这首没有词'}</p>;
}
function Coming() {
  const n = link.use((l) => l.next); if (!n) return null; const rest = n.rows.slice(1); // the first of them is on, and written below
  const row = (r: (typeof rest)[0]) => <button key={`${r.at}/${r.id}`} type="button" className="pl-row" onClick={() => ask('jump', r.at)}><Cover src={thumb(r.cover, 96)} title={r.album ?? r.title} size={40} /><span><b className="clip">{r.title}</b><i className="clip">{r.artist}</i></span></button>;
  return <div className="pl-next scroll">{rest.length ? <h4>接下来</h4> : <p className="pl-say">放完这首就没有了</p>}{rest.map(row)}{n.more > 0 && <p className="pl-more">后面还有 {n.more} 首</p>}</div>;
}
function Bare({ alive }: { alive: boolean }) { return <div className="pl-bare"><b>{alive ? '唱机空着' : '小屋关着'}</b><button type="button" onClick={() => { if (alive) ask('show'); else bridge.window.show(); }}>{alive ? '去挑一张' : '打开小屋'}</button></div>; }

/** It goes when the hand goes from it, so that one sees the whole of what one has chosen. */
function Looks({ now, pick, shut }: { now: Skin; pick: (id: Skin) => void; shut: () => void }) {
  const t = useRef<ReturnType<typeof setTimeout>>(undefined); useEffect(() => () => clearTimeout(t.current), []);
  return <div className="pl-looks" role="radiogroup" aria-label="样子" onPointerEnter={() => clearTimeout(t.current)} onPointerLeave={() => { t.current = setTimeout(shut, 420); }}>{SKINS.map(({ id, name }) => <button key={id} type="button" role="radio" aria-checked={id === now} className={cx(id === now && 'on')} onClick={() => pick(id)}><Sample id={id} /><span>{name}</span></button>)}</div>;
}
/** Each of them as a small drawing. */
function Sample({ id }: { id: Skin }) {
  return <svg viewBox="0 0 44 44" aria-hidden="true"><rect x="1" y="1" width="42" height="42" rx="6" className="ground" />
    {id === 'cover' && <><circle cx="27" cy="17" r="8" className="lit" /><path d="M1 32q10-9 20-3t22-5v13a6 6 0 0 1-6 6H7a6 6 0 0 1-6-6Z" className="mid" /></>}
    {id === 'glass' && <><circle cx="27" cy="15" r="8" className="lit" /><rect x="5" y="25" width="34" height="14" rx="5" className="pane" /><circle cx="22" cy="32" r="3" className="lit" /></>}
    {id === 'disc' && <><circle cx="20" cy="23" r="15" className="dark" /><circle cx="20" cy="23" r="10" className="ring" /><circle cx="20" cy="23" r="5" className="lit" /><path d="M38 7 31 31l-4 2" className="stroke" /></>}
    {id === 'tape' && <><rect x="6" y="12" width="32" height="21" rx="2.500" className="paper" /><rect x="11" y="19" width="22" height="7" rx="3.500" className="dark" /><circle cx="16" cy="22.500" r="2.200" className="paper" /><circle cx="28" cy="22.500" r="2.200" className="paper" /></>}
    {id === 'house' && <><path d="M9 21 22 10l13 11v14H9Z" className="mid" /><rect x="17" y="22" width="10" height="9" className="lit" /><path d="M22 22v9M17 26.500h10" className="stroke thin" /></>}
  </svg>;
}
