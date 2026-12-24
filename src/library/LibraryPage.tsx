// 全部音乐: every record on its rail to be sorted, every song on one sheet of paper, who made them, the playlists, and the folders the music comes from.
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon, Tabs, cx, menuUnder } from '../ui/index.tsx';
import { go, nav, type LibraryTab } from '../app/nav.ts';
import { Page, Scroll } from './kit.tsx';
import { Carry } from './carry.tsx';
import { artistsOf, matcher, ownTracks, sortShelf, sortTracks, trackFields, type ShelfSort } from './model.ts';
import { Invite, ShelfTab } from './ShelfTab.tsx';
import { TrackTable } from './TrackTable.tsx';
import { ArtistsTab } from './ArtistsTab.tsx';
import { ListsTab } from './ListsTab.tsx';
import { Folders } from './Folders.tsx';
import { picked, picking } from './pick.ts';
import { library, look, owned, pickInto } from './store.ts';
import { toneOf, useTones } from './tones.ts';

const TABS: { id: LibraryTab; label: ReactNode }[] = [{ id: 'shelf', label: '唱片' }, { id: 'tracks', label: '歌曲' }, { id: 'artists', label: '歌手' }, { id: 'lists', label: '歌单' }];
const SORTS: { id: ShelfSort; label: string }[] = [{ id: 'recent', label: '最近放上' }, { id: 'artist', label: '按歌手' }, { id: 'year', label: '按年份' }, { id: 'colour', label: '按颜色' }];

export function LibraryPage() {
  const { tab: t, q } = nav.use((s) => ({ tab: s.tab, q: s.q ?? '' })), tab = TABS.find((x) => x.id === t)?.id ?? 'shelf', s = library.use(), { sort, view, by, desc } = look.use((l) => ({ sort: l.sort, view: l.view, by: l.by, desc: l.desc })), [open, setOpen] = useState(false);
  const albums = owned(s), tracks = useMemo(() => ownTracks(s.local.tracks, s.cabin, s.hearts), [s.local.tracks, s.cabin, s.hearts]);
  const tones = useTones(albums, tab === 'shelf' && sort === 'colour'), hues = sort === 'colour' ? tones : null;
  const shelf = useMemo(() => sortShelf(albums, sort, toneOf), [albums, sort, hues]); // eslint-disable-line -- hues stands for what toneOf reads
  const songs = useMemo(() => (tab === 'tracks' ? sortTracks(tracks, by, desc) : tracks), [tab, tracks, by, desc]), artists = useMemo(() => (tab === 'artists' ? artistsOf(albums, tracks) : []), [tab, albums, tracks]);
  const pick = picking.use(), list = pick.list ? s.playlists.find((p) => p.id === pick.list) : undefined, words = useDeferredValue(list ? pick.q : ''), found = useMemo(() => { if (!words.trim()) return songs; const fits = matcher(words); return songs.filter((t) => fits(t, trackFields(t))); }, [songs, words]);
  const inside = useMemo(() => new Set(list?.tracks.map((t) => t.id)), [list?.tracks]);
  if (list) return (
    <Page wall className="lib-picks">
      <header className="lib-head">
        <div className="lib-slip"><b className="clip">加到《{list.title}》</b><span className="num" role="status">{list.tracks.length ? `${list.tracks.length} 首` : '点加号'}</span><button type="button" className="do" onClick={picked}>好了</button></div>
        <Search q={pick.q} />
      </header>
      <Scroll key="pick">{found.length ? <div className="lib-sheet"><TrackTable tracks={found} name={`pick-${words}`} keep={false} from={{ kind: 'tracks', title: '所有歌曲' }} sort={{ by, desc, set: (k) => look.set(k === by ? { desc: !desc } : { by: k, desc: false }) }} pick={{ inside, put: (t) => pickInto(list.id, t) }} /></div> : <section className="lib-note"><div className="slip"><h2>{words.trim() ? `没有找到“${words.trim()}”` : '架上还没有歌'}</h2></div></section>}</Scroll>
    </Page>
  );
  return (
    <Page wall>
      <header className="lib-head">
        <Tabs value={tab} items={TABS} onChange={(id) => go('library', { tab: id, q: '' })} />
        <div className="lib-slip">
          {tab === 'shelf' && <>
            <button type="button" className="say" aria-label="排列方式" onClick={(e) => menuUnder(e, SORTS.map((o) => ({ label: o.label, checked: o.id === sort, run: () => look.set({ sort: o.id }) })))}>{SORTS.find((o) => o.id === sort)!.label}</button>
            <button type="button" className="say" onClick={() => look.set({ view: view === 'spines' ? 'covers' : 'spines' })}>{view === 'spines' ? '看封面' : '看书脊'}</button>
          </>}
          <button type="button" className="say" onClick={() => setOpen(true)}>添加音乐</button>
          <Scan />
        </div>
      </header>
      <Scroll key={tab}>
        {tab === 'shelf' && <ShelfTab items={shelf} />}
        {tab === 'tracks' && (songs.length ? <div className="lib-sheet"><TrackTable tracks={songs} name={`tracks-${by}-${desc}`} from={{ kind: 'tracks', title: '所有歌曲' }} sort={{ by, desc, set: (k) => look.set(k === by ? { desc: !desc } : { by: k, desc: false }) }} focus /></div> : <Invite tall />)}
        {tab === 'artists' && <ArtistsTab artists={artists} q={q} />}
        {tab === 'lists' && <ListsTab />}
      </Scroll>
      {tab !== 'tracks' && <i className="lib-shade" />}
      <Carry />
      {open && <Folders close={() => setOpen(false)} />}
    </Page>
  );
}

/** Over the songs one picks from: it has the cursor at once, for whoever makes a list knows what should be in it. */
function Search({ q }: { q: string }) {
  const ref = useRef<HTMLInputElement>(null), write = (v: string) => picking.set({ q: v }); useEffect(() => ref.current?.focus(), []);
  return <label className={cx('lib-slip lib-seek', q && 'on')}><Icon name="search" size={16} /><input ref={ref} value={q} onChange={(e) => write(e.target.value)} placeholder="歌名、歌手、专辑" aria-label="在所有歌曲里找" spellCheck={false} autoComplete="off" onKeyDown={(e) => { if (e.key === 'Escape' && q && !e.nativeEvent.isComposing) { e.preventDefault(); e.stopPropagation(); write(''); } }} />{q && <button type="button" aria-label="清空" onClick={() => { write(''); ref.current?.focus(); }}><Icon name="close" size={14} /></button>}</label>;
}
/** Reading the music folders is worth a few small words and a pen line under the slip, not a dialog. */
function Scan() {
  const s = library.use((l) => ({ on: l.local.scanning, p: l.local.progress })); if (!s.on) return null; const all = s.p?.total ?? 0, done = s.p?.done ?? 0;
  return <><i className="lib-scan" style={{ transform: `scaleX(${all ? done / all : .02})` }} /><span className="scan num" role="status">{all ? `正在读 ${done} / ${all}` : '正在找音乐文件'}</span></>;
}
