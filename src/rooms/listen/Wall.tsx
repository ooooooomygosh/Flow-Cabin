// The wall: the words of the song above the sleeve, a few small ones beside it. Both keep to one left edge.
// They stand in window pixels, so letters are always sharp. While the picture moves they are carried along with it, and laid out anew once it rests.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { nav } from '../../app/nav.ts';
import { names } from '../../lib/format.ts';
import { toggleHeart, trackMenu, useHearted } from '../../library/index.tsx';
import { LyricPicker, LyricsTools, LyricsView, lyrics, picking } from '../../lyrics/index.tsx';
import { createStore } from '../../lib/store.ts';
import { ANCHOR } from '../../lyrics/stage.ts';
import { ems, part, shorten, tailOf } from '../../lyrics/title.ts';
import { next, player, useCurrent } from '../../player/index.ts';
import { HIGH, PANEL } from '../../scene/area.ts';
import { mapNow, onMap } from '../../scene/look.ts';
import type { Track } from '../../shared/types.ts';
import { Icon, cx, openMenu } from '../../ui/index.tsx';
import { Songs } from './Songs.tsx';
import { useAway } from './away.ts';
import { comingUp } from './next.ts';
import { HEAD, belowOf, besideSleeve, heightOf, leftOf, lineOf, measure, pickerAt, sizeAt, songsAt, type View } from './place.ts';

const CURTAIN = 950, LABEL = 240, REST = 150;

function hang(el: HTMLElement, v: View, x: number, y: number, s: number): void { // inside .pins, which already carries v
  const px = devicePixelRatio; if (Math.abs(s - 1) < 1e-4) { x = Math.round(x * px) / px; y = Math.round(y * px) / px; s = 1; } el.style.transform = `translate(${(x - v.ox) / v.k}px, ${(y - v.oy) / v.k}px) scale(${s / v.k})`;
}

/** One slip at a time: how the words look, or the songs of the record. The third one, another version of the words, is `picking` of the lyrics. */
export const wall = createStore<{ slip: 'look' | 'songs' | null }>({ slip: null });
export const take = (slip: 'look' | 'songs'): void => { picking.set({ open: false }); wall.set((s) => ({ slip: s.slip === slip ? null : slip })); };
const away = () => wall.set({ slip: null }), unpick = () => picking.set({ open: false });

export function Wall() {
  const t = useCurrent(), slip = wall.use((s) => s.slip), picks = picking.use((s) => s.open), paper = useRef<HTMLDivElement>(null), word = useRef<HTMLButtonElement>(null), room = useRef<HTMLDivElement>(null), words = useRef<HTMLDivElement>(null), label = useRef<HTMLDivElement>(null), written = lyrics.use((l) => l.status === 'ok'), [under, setUnder] = useState<number | null>(null);
  useLayoutEffect(() => {
    const w = words.current!, l = label.current!; let k = 1, x = 0, a = 0, timer: ReturnType<typeof setTimeout> | undefined;
    const put = () => { const v = mapNow(), s = v.k / k, left = leftOf(v); hang(w, v, left - x * s, lineOf(v, HEAD, ANCHOR) - a * s, s); hang(l, v, left, besideSleeve(v).y - LABEL * s, s); };
    const lay = () => {
      const v = mapNow(), h = Math.round(heightOf(v, HEAD)), size = sizeAt(v.k), wide = Math.round(v.ox + CURTAIN * v.k), free = besideSleeve(v).w, below = belowOf(v); k = v.k; x = Math.round(leftOf(v)); a = h * ANCHOR;
      const long = Math.round(measure({ w: innerWidth, h: innerHeight }, nav.get().panel != null) * size); w.style.cssText = `width: ${wide}px; height: ${h}px; --ly-size: ${size.toFixed(2)}px; --ly-left: ${x}px; --ly-right: ${Math.max(0, wide - x - long)}px; --ly-below: ${Math.round(below.by)}px; --ly-turn: ${Math.round(below.turn)}px`;
      l.style.cssText = `width: ${Math.round(free)}px; height: ${LABEL}px; --t: ${Math.max(16, 23 * k).toFixed(1)}px; --u: ${Math.max(13, 16.5 * k).toFixed(1)}px`; l.classList.toggle('none', free < 76); put();
    };
    lay(); const off = onMap(() => { put(); clearTimeout(timer); timer = setTimeout(lay, REST); }); return () => { off(); clearTimeout(timer); };
  }, []);
  useAway(slip !== null, [paper, word], away, wall); useAway(picks, [paper], unpick); useEffect(() => { if (!written && wall.get().slip === 'look') away(); }, [written]); useEffect(() => away, []);
  useEffect(() => nav.subscribe((s) => { if (s.view !== 'listen') unpick(); }), []);
  useLayoutEffect(() => setUnder(slip === 'look' && paper.current ? Math.round(paper.current.getBoundingClientRect().top - words.current!.getBoundingClientRect().top - 14) : null), [slip]);
  const large = useRef(false), named = useCallback((on: boolean) => { large.current = on; room.current?.classList.toggle('named', on); }, []); // written straight to the page: nothing else depends on it
  useLayoutEffect(() => named(large.current), [named]); // the words are there before their wall is
  return (
    <div ref={room} className={cx('li-wall', (slip === 'songs' || picks) && 'under', picks && 'covered')}>
      <div ref={words} className="li-words"><LyricsView onNamed={named} under={under} tail={t && <Heart track={t} />} /></div>
      <div ref={label} className="li-label">{t && <><Names key={t.id} track={t} />{written && <button ref={word} type="button" className={cx('li-word leaves', slip === 'look' && 'on')} aria-expanded={slip === 'look'} onClick={() => take('look')}>歌词</button>}<Next /></>}</div>
      {slip === 'look' && written && <Sheet paper={paper} className="li-slip" at={(v) => { const b = word.current?.getBoundingClientRect(); return { x: leftOf(v), low: (b ? b.top : besideSleeve(v).y) - 8 }; }}><LyricsTools /></Sheet>}
      {slip === 'songs' && t && <Sheet paper={paper} className="li-songs" at={songsAt}><Songs /></Sheet>}
      {picks && t && <Sheet paper={paper} className="li-pick" at={(v) => pickerAt(v, { w: innerWidth - (nav.get().panel ? PANEL : 0), h: innerHeight }, HIGH)}><LyricPicker onClose={unpick} /></Sheet>}
    </div>
  );
}
/** A slip of paper on the wall, in window pixels: from `y` down, or from `low` up, and then as high as it needs to be up to `h`. */
function Sheet({ at, paper, className, children }: { at: (v: View) => { x: number; y?: number; low?: number; w?: number; h?: number }; paper: RefObject<HTMLDivElement | null>; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), place = useRef(at); place.current = at;
  useLayoutEffect(() => {
    const put = () => { const v = mapNow(), p = place.current(v), e = ref.current!; e.style.transform = `translate(${(Math.round(p.x) - v.ox) / v.k}px, ${(Math.round(p.low ?? p.y!) - v.oy) / v.k}px) scale(${1 / v.k})${p.low == null ? '' : ' translateY(-100%)'}`; e.style.width = p.w ? `${Math.round(p.w)}px` : ''; e.style[p.low == null ? 'height' : 'maxHeight'] = p.h ? `${Math.round(p.h)}px` : ''; };
    put(); return onMap(put);
  }, []);
  return <div ref={ref} className={cx('li-sheet slip leaves', className)} data-hold><div ref={paper}>{children}</div></div>;
}

/** The song in small letters beside the sleeve. The heart never stands on a line of its own. */
function Names({ track: t }: { track: Track }) {
  const [whole, remark] = part(t.title), name = shorten(whole, 24), n = tailOf(name);
  return (
    <div className="li-names" title={name === whole ? undefined : t.title} onContextMenu={(e) => openMenu(e, trackMenu(e, [t]))}>
      <h2 className={cx(ems(name) > 14 && 'cut')}>{name.slice(0, n)}<span>{name.slice(n)}<Heart track={t} /></span></h2>
      {remark && <p>{remark}</p>}<p>{names(t.artists)}</p>{t.album && t.album !== t.title && <p>{t.album}</p>}
    </div>
  );
}
function Heart({ track }: { track: Track }) {
  const on = useHearted(track.id); return <button type="button" className={cx('li-heart', on && 'on')} aria-label={on ? '取消喜欢' : '喜欢'} aria-pressed={on} onClick={() => toggleHeart(track)}><Icon name={on ? 'heartFull' : 'heart'} size={18} /></button>;
}
/** In the last twenty seconds the next song says its name. */
function Next() {
  const t = player.use((s) => comingUp(s)); return <div className="li-next">{t && <button key={t.id} type="button" onClick={next}><span>接下来</span><b>{t.title}</b></button>}</div>;
}
