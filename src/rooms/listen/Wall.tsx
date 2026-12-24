// The wall: the words of the song above the sleeve, a few small ones beside it. Both keep to one left edge.
// Where they stand, and how they go along when the picture moves, is in stand.ts.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { nav } from '../../app/nav.ts';
import { names } from '../../lib/format.ts';
import { toAlbum, toArtist, toggleHeart, trackMenu, useHearted } from '../../library/index.tsx';
import { LyricPicker, LyricsTools, LyricsView, lyrics, picking } from '../../lyrics/index.tsx';
import { createStore } from '../../lib/store.ts';
import { ems, part, shorten, tailOf } from '../../lyrics/title.ts';
import { next, player, useCurrent } from '../../player/index.ts';
import { HIGH, PANEL } from '../../scene/area.ts';
import { mapNow, onMap } from '../../scene/look.ts';
import { hourNow, scene, skyAt } from '../../scene/state.ts';
import type { Track } from '../../shared/types.ts';
import { Icon, cx, openMenu } from '../../ui/index.tsx';
import { Songs } from './Songs.tsx';
import { useAway } from './away.ts';
import { comingUp } from './next.ts';
import { besideSleeve, leftOf, pickerAt, songsAt, type View } from './place.ts';
import { stand } from './stand.ts';

/** One slip at a time: how the words look, or the songs of the record. The third one, another version of the words, is `picking` of the lyrics. */
export const wall = createStore<{ slip: 'look' | 'songs' | null }>({ slip: null });
export const take = (slip: 'look' | 'songs'): void => { picking.set({ open: false }); wall.set((s) => ({ slip: s.slip === slip ? null : slip })); };
const away = () => wall.set({ slip: null }), unpick = () => picking.set({ open: false });

export function Wall() {
  const t = useCurrent(), slip = wall.use((s) => s.slip), picks = picking.use((s) => s.open), grey = scene.use((s) => s.grey && skyAt(hourNow(s.hour)) === 'day'), paper = useRef<HTMLDivElement>(null), word = useRef<HTMLButtonElement>(null), room = useRef<HTMLDivElement>(null), words = useRef<HTMLDivElement>(null), label = useRef<HTMLDivElement>(null), written = lyrics.use((l) => l.status === 'ok'), [under, setUnder] = useState<number | null>(null);
  useLayoutEffect(() => stand(words.current!, label.current!), []);
  useAway(slip !== null, [paper, word], away, wall); useAway(picks, [paper], unpick); useEffect(() => { if (!written && wall.get().slip === 'look') away(); }, [written]); useEffect(() => away, []);
  useEffect(() => nav.subscribe((s) => { if (s.view !== 'listen') unpick(); }), []);
  useLayoutEffect(() => setUnder(slip === 'look' && paper.current ? Math.round(paper.current.getBoundingClientRect().top - words.current!.getBoundingClientRect().top - 14) : null), [slip]);
  const large = useRef(false), named = useCallback((on: boolean) => { large.current = on; room.current?.classList.toggle('named', on); }, []); // written straight to the page: nothing else depends on it
  useLayoutEffect(() => named(large.current), [named, slip, picks, grey]); // the words are there before their wall is, and a slip or a cloud that comes or goes writes the class anew
  return (
    <div ref={room} className={cx('li-wall', grey && 'grey', (slip === 'songs' || picks) && 'under', picks && 'covered')}>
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
      {remark && <p>{remark}</p>}{t.artists[0] && <p><button type="button" onClick={() => toArtist(t.artists[0])}>{names(t.artists)}</button></p>}{t.album && t.album !== t.title && <p>{t.albumId ? <button type="button" onClick={() => toAlbum(t.albumId!)}>{t.album}</button> : t.album}</p>}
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
