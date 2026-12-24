// One playlist. Own ones can be renamed, reordered and emptied right here.
import { useEffect, useRef, useState } from 'react';
import { Icon, IconButton, cx, menuUnder } from '../ui/index.tsx';
import { back, go } from '../app/nav.ts';
import { player, toggleShuffle } from '../player/index.ts';
import type { Playlist } from '../shared/types.ts';
import { Lines, Mosaic, Page, Rail, Scroll } from './kit.tsx';
import { mosaic, spell, total } from './model.ts';
import { SOURCE, explain, isOnline, opener, playList } from './actions.ts';
import { TrackTable } from './TrackTable.tsx';
import { Carry } from './carry.tsx';
import { playlistMenu } from './lists.ts';
import { named, pickFor, unnamed } from './pick.ts';
import { HEARTS, library, loadPlaylist, moveInPlaylist, peekPlaylist, removeFromPlaylist, renamePlaylist } from './store.ts';

export function PlaylistPage({ id }: { id: string }) {
  library.use((s) => (id === HEARTS ? s.hearts : s.playlists)); // own lists change while the page is open
  const mine = id === HEARTS || id.startsWith('own:'), [got, setGot] = useState<Playlist | undefined>(() => peekPlaylist(id)), [err, setErr] = useState<string | null>(null), [again, setAgain] = useState(0), p = mine ? peekPlaylist(id) : got;
  useEffect(() => { if (mine) return; let live = true; setErr(null); loadPlaylist(id).then((x) => { if (live) setGot(x); }, (e: unknown) => { if (live) setErr(explain(e, peekPlaylist(id)?.source)); }); return () => { live = false; }; }, [id, mine, again]);
  const own = id.startsWith('own:'), [edit, setEdit] = useState(() => unnamed(id)); useEffect(named, []);
  if (mine && !p) return <Page wall><section className="lib-note"><div className="slip"><h2>这个歌单不在了</h2><button type="button" className="do" onClick={back}>回去</button></div></section></Page>;
  const tracks = p?.tracks, from = { kind: 'playlist' as const, id, title: p?.title ?? '' }, sec = tracks ? total(tracks) : 0;
  /** The two buttons say how it is played, whatever was chosen for the music before. */
  const start = (mixed: boolean) => { if (!tracks?.length) return; if (player.get().shuffle !== mixed) toggleShuffle(); playList(tracks, Math.max(0, opener(tracks)), from); };
  return (
    <Page wall className="lib-listed">
      <Scroll className="lib-page">
        <div className="lib-pair">
          <div className="stand"><div className="face">{p ? <Mosaic covers={mosaic(tracks ?? [])} src={p.cover} title={p.title} /> : <div className="lib-art" />}{id === HEARTS && <Icon name="heartFull" size={22} />}</div><Rail /></div>
          <section className="lib-sheet">
            <header>
              {p ? <Title key={p.title} text={p.title} edit={own && edit} can={own} set={setEdit} save={(t) => renamePlaylist(id, t)} /> : <Lines n={1} className="h" />}
              <p>{[p && isOnline(p.source) && SOURCE[p.source], tracks ? tracks.length > 0 && `${tracks.length} 首` : p?.trackCount && `${p.trackCount} 首`, sec > 0 && spell(sec)].filter(Boolean).join(' · ')}</p>
              {(own || tracks?.length !== 0) && <div className="lib-acts">{tracks?.length !== 0 && <><button type="button" className="do" disabled={!tracks} onClick={() => start(false)}>从头放</button><button type="button" className="say" disabled={!tracks} onClick={() => start(true)}>随机放</button>{own && <button type="button" className="say" onClick={() => pickFor(id)}>去挑歌</button>}</>}{p && <IconButton icon="more" label="更多" onClick={(e) => menuUnder(e, playlistMenu(p, { rename: own ? () => setEdit(true) : undefined, gone: back }))} />}</div>}
            </header>
            {err ? <p className="lib-hint bad pad">{err}<button type="button" onClick={() => setAgain((n) => n + 1)}>再试一次</button></p>
              : !tracks ? <Lines n={10} className="pad" />
              : tracks.length ? <TrackTable tracks={tracks} name={`playlist-${id}`} from={from} focus list={mine ? { id, move: own ? (a, b) => moveInPlaylist(id, a, b) : undefined, remove: (ids) => removeFromPlaylist(id, ids) } : { id }} />
              : <div className="lib-hint pad"><p>{id === HEARTS ? '还没有喜欢的歌' : '里面还没有歌'}</p><button type="button" className="do" onClick={() => (own ? pickFor(id) : go('library', { tab: 'tracks', q: '' }))}>去挑歌</button></div>}
          </section>
        </div>
      </Scroll>
      <Carry except={id} />
    </Page>
  );
}
function Title({ text, edit, can, set, save }: { text: string; edit: boolean; can: boolean; set: (on: boolean) => void; save: (t: string) => void }) {
  const ref = useRef<HTMLInputElement>(null), left = useRef(false); useEffect(() => { if (edit) { left.current = false; ref.current?.focus(); ref.current?.select(); } }, [edit]);
  const done = (keep: boolean) => { if (left.current) return; left.current = true; if (keep) save(ref.current!.value); set(false); };
  if (edit) return <input ref={ref} className="name" defaultValue={text} maxLength={60} aria-label="歌单名" spellCheck={false} onBlur={() => done(true)} onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === 'Enter') done(true); if (e.key === 'Escape') { e.preventDefault(); done(false); } }} />;
  return <h1 className={cx('name', can && 'can')} title={can ? '点一下改名' : text} onClick={() => can && set(true)}>{text}</h1>;
}
