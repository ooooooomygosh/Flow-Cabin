// One record: the sleeve with the disc half out, and its songs. The whole window takes the colour of the cover.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button, Icon, IconButton, cx, menuUnder, openMenu } from '../ui/index.tsx';
import { back } from '../app/nav.ts';
import { bridge } from '../bridge/index.ts';
import { player, toggle } from '../player/index.ts';
import { mmss } from '../lib/format.ts';
import { useTint } from '../lib/tint.ts';
import { isLoose } from '../shared/loose.ts';
import type { Album, Track } from '../shared/types.ts';
import { Art, Level, Lines, Page, People, reveal, Scroll, useBox, useCursor, useSight, useTakeFocus } from './kit.tsx';
import { sameArtist, spell, total } from './model.ts';
import { SOURCE, againSays, albumMenu, explain, failed, isOnline, playRecord, trackMenu, whyNot } from './actions.ts';
import { Sleeves, useOnDeck } from './ShelfTab.tsx';
import { moreBy } from './remote.ts';
import { codeOf, library, loadAlbum, owned, peekAlbum, toggleHeart, toggleShelf, useHearted, useKept } from './store.ts';

export function AlbumPage({ id }: { id: string }) {
  const [a, setA] = useState<Album | undefined>(() => peekAlbum(id)), [err, setErr] = useState<string | null>(null), [lost, setLost] = useState(false), [again, setAgain] = useState(0), tint = useTint(a?.cover), root = useRef<HTMLDivElement>(null);
  useEffect(() => { let live = true; setErr(null); loadAlbum(id).then((x) => { if (live) setA(x); }, (e: unknown) => { if (!live) return; const mine = id.startsWith('local:'); setLost(mine && codeOf(e) === 'gone'); setErr(explain(e, mine ? 'local' : peekAlbum(id)?.source)); }); return () => { live = false; }; }, [id, again]);
  // The strip above is part of the same sheet of paper.
  useLayoutEffect(() => { const app = root.current?.closest<HTMLElement>('.app'); app?.style.setProperty('--ink', tint.ground); return () => { app?.style.removeProperty('--ink'); }; }, [tint.ground]);
  const tracks = a?.tracks?.length ? a.tracks : undefined, deck = useOnDeck() === id, kept = useKept(id), playing = player.use((s) => s.playing) && deck, goes = player.use(againSays);
  const units = [...(a?.title ?? '')].reduce((n, c) => n + (/[\u0000-\u024f]/.test(c) ? .56 : 1), 0), size = units > 34 ? 24 : units > 22 ? 30 : units > 13 ? 36 : 44;
  const facts = a && [a.year ? `${a.year}` : null, a.label, tracks || a.trackCount ? `${tracks?.length ?? a.trackCount} 首` : null, tracks && total(tracks) > 0 ? spell(total(tracks)) : null].filter(Boolean) as string[];
  return (
    <Page ref={root} className="lib-album" style={{ '--gold': tint.accent } as React.CSSProperties}>
      <Scroll className="lib-page">
        <div className="lib-open">
          <div className="left">
            <div className="lib-sleeve"><Disc src={a?.cover} title={a?.title ?? ''} on={playing} out={!!a} />{a ? <Art src={a.cover} title={a.title} artist={a.artists[0]} tint={tint.ground} eager className="big" px={0} /> : <div className="lib-art big" />}</div>
            {a?.about && <About text={a.about} />}
            {a?.credit && <p className="credit">音乐来自 <button type="button" onClick={() => bridge.app.openExternal(a.credit!.url)}>{a.credit.text}</button></p>}
          </div>
          <div className="right">
            {a ? <h1 style={{ fontSize: size }}>{a.title}</h1> : !err && <Lines n={1} className="h" />}
            {a && !(isLoose(a.id) && !a.artists.length) && <p className="by"><People names={a.artists} /></p>}
            {a && <p className="facts">{facts!.join(' · ')}</p>}
            {a && <div className="lib-acts">
              <Button kind="main" icon={playing ? 'pause' : 'play'} disabled={!tracks} onClick={() => (deck ? toggle() : void playRecord(a))}>{playing ? '暂停' : deck ? goes : '放这张'}</Button>
              <IconButton icon={kept ? 'heartFull' : 'heart'} on={kept} label={kept ? '取消喜欢' : '喜欢'} onClick={() => toggleShelf(a)} /><IconButton icon="more" label="更多" onClick={(e) => menuUnder(e, (at) => albumMenu(at, a))} />
            </div>}
            {err ? <div className="fail"><p>{a && !lost ? failed(`《${a.title}》没能打开`, err) : err}</p>{lost && a && kept ? <Button onClick={() => { toggleShelf(a); back(); }}>从唱片架上拿下来</Button> : <Button icon="refresh" onClick={() => setAgain((n) => n + 1)}>再试一次</Button>}{!a && <Button kind="quiet" onClick={back}>回去</Button>}</div>
              : tracks ? <Songs a={a!} tracks={tracks} /> : a?.tracks ? <p className="lib-hint">这张唱片里没有找到歌。</p> : <Lines n={Math.min(14, a?.trackCount ?? 10)} />}
          </div>
        </div>
        {a && <Others a={a} />}
      </Scroll>
    </Page>
  );
}

/** The record. A motor needs a moment to reach speed and to stop. Out of sight it rests, and is found turning again. */
function Disc({ src, title, on, out }: { src?: string; title: string; on: boolean; out: boolean }) {
  const ref = useRef<HTMLDivElement>(null), spin = useRef<Animation | null>(null), seen = useSight(), was = useRef(false);
  useEffect(() => { const a = ref.current!.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 1800, iterations: Infinity }); a.pause(); spin.current = a; return () => a.cancel(); }, []);
  useEffect(() => {
    const a = spin.current!, still = matchMedia('(prefers-reduced-motion: reduce)').matches; if (still) return; const same = was.current === on; was.current = on;
    if (!seen || same) { if (seen && on) { a.updatePlaybackRate(1); a.play(); } else a.pause(); return; }
    let v = on ? .02 : a.playbackRate, raf = 0; if (on) { a.updatePlaybackRate(v); a.play(); }
    const go = () => { v += ((on ? 1 : 0) - v) * .055; if (on ? v > .99 : v < .02) { if (on) a.updatePlaybackRate(1); else a.pause(); return; } a.updatePlaybackRate(v); raf = requestAnimationFrame(go); }; raf = requestAnimationFrame(go); return () => cancelAnimationFrame(raf);
  }, [on, seen]);
  return <div className={cx('lib-disc', out && 'pulled')} aria-hidden="true"><div ref={ref} className="spin"><Art src={src} title={title} eager className="label" /><u /></div><i className="sheen" /></div>;
}

function About({ text }: { text: string }) {
  const [open, setOpen] = useState(false), [long, setLong] = useState(false), ref = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => { const el = ref.current!; if (!open) setLong(el.scrollHeight > el.clientHeight + 2); }, [text, open]);
  return <div className={cx('about', open && 'open')}><p ref={ref}>{text}</p>{(long || open) && <button type="button" onClick={() => setOpen(!open)}>{open ? '收起' : '展开'}</button>}</div>;
}

const ROW = 42;
function Songs({ a, tracks }: { a: Album; tracks: Track[] }) {
  const host = useRef<HTMLDivElement>(null), box = useBox(), now = player.use((s) => s.queue[s.index]?.id), discs = useMemo(() => new Set(tracks.map((t) => t.disc ?? 1)).size > 1, [tracks]);
  const run = useCallback((i: number) => { if (tracks[i].id === now) toggle(); else void playRecord({ ...a, tracks }, i); }, [a, tracks, now]), own = a.artists.join('/');
  const c = useCursor({ count: tracks.length, cols: 1, show: (i) => { const el = host.current?.querySelector<HTMLElement>(`[data-i="${i}"]`); if (el) reveal(box, host.current, el.offsetTop, ROW, 40); }, open: run }); useTakeFocus(host);
  const index = (e: { target: EventTarget }) => Number((e.target as Element).closest<HTMLElement>('[data-i]')?.dataset.i ?? -1);
  return (
    <div ref={host} className="lib-tracks" role="listbox" tabIndex={0} aria-label="曲目" aria-activedescendant={c.cur >= 0 ? `song-${c.cur}` : undefined} onKeyDown={c.onKeyDown}
      onClick={(e) => { const i = index(e); if (i < 0) return; if ((e.target as Element).closest('[data-act]')) toggleHeart(tracks[i]); else if (e.detail < 2) run(i); /* the second half of a double click would pause it again */ }} onContextMenu={(e) => { const i = index(e) >= 0 ? index(e) : c.cur; if (i >= 0) openMenu(e, trackMenu(e, [tracks[i]], { play: () => run(i), hideAlbum: true })); }}>
      {tracks.map((t, i) => <div key={t.id} className="wrap">{discs && (i === 0 || (tracks[i - 1].disc ?? 1) !== (t.disc ?? 1)) && <h3>第 {t.disc ?? 1} 张</h3>}<Song t={t} i={i} on={t.id === now} cur={c.mark === i} guest={t.artists.length && t.artists.join('/') !== own ? t.artists.join(' / ') : null} /></div>)}
    </div>
  );
}
function Song({ t, i, on, cur, guest }: { t: Track; i: number; on: boolean; cur: boolean; guest: string | null }) {
  const heart = useHearted(t.id), no = whyNot(t);
  return (
    <div id={`song-${i}`} data-i={i} role="option" aria-selected={on} className={cx('lib-track', on && 'on', cur && 'cur', no && 'no')}>
      <span className="n num">{on ? <Level /> : <><span>{t.no ?? i + 1}</span>{!no && <Icon name="play" size={14} />}</>}</span>
      <b className="clip" title={t.title}>{t.title}{guest && <span>{guest}</span>}</b>
      {no && <span className="why">{no}</span>}
      <span className={cx('h', heart && 'on')} data-act="heart" role="button" aria-label={heart ? '取消喜欢' : '喜欢'}><Icon name={heart ? 'heartFull' : 'heart'} size={16} /></span>
      <span className="num len">{mmss(t.duration)}</span>
    </div>
  );
}

function Others({ a }: { a: Album }) {
  const all = library.use((s) => owned(s)), [net, setNet] = useState<Album[]>([]);
  useEffect(() => { let live = true; if (isOnline(a.source)) void moreBy(a).then((l) => { if (live) setNet(l); }); return () => { live = false; }; }, [a.id]); // eslint-disable-line -- one question per album
  const list = useMemo(() => { const ids = new Set([a.id]), out: Album[] = []; for (const x of [...all, ...net]) if (!ids.has(x.id) && sameArtist(x, a)) { ids.add(x.id); out.push(x); } return out; }, [all, net, a]);
  if (!list.length || !a.artists.length) return null; const name = a.artists[0], lat = /[\w]$/.test(name) ? ' ' : '';
  return <section className="lib-more"><h2>{name}{lat}的其他唱片{net.length > 0 && isOnline(a.source) && <span>{SOURCE[a.source]}</span>}</h2><Sleeves items={list} want={176} max={2} /></section>;
}
