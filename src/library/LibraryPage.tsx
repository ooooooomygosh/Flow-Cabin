// The back wall of the shop: every record on its rail to be sorted, every song on one sheet of paper, and who made them.
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon, Tabs, openMenu } from '../ui/index.tsx';
import { go, nav, type LibraryTab } from '../app/nav.ts';
import { Page, Scroll } from './kit.tsx';
import { Carry } from './carry.tsx';
import { albumFields, artistsOf, matcher, ownTracks, sortShelf, sortTracks, trackFields, type ShelfSort } from './model.ts';
import { Nothing, Invite, ShelfTab } from './ShelfTab.tsx';
import { TrackTable } from './TrackTable.tsx';
import { ArtistsTab } from './ArtistsTab.tsx';
import { library, look, owned } from './store.ts';
import { toneOf, useTones } from './tones.ts';

const TABS: { id: LibraryTab; label: ReactNode }[] = [{ id: 'shelf', label: '唱片' }, { id: 'tracks', label: '歌曲' }, { id: 'artists', label: '歌手' }];
const SORTS: { id: ShelfSort; label: string }[] = [{ id: 'recent', label: '最近放上' }, { id: 'artist', label: '按歌手' }, { id: 'year', label: '按年份' }, { id: 'colour', label: '按颜色' }];

export function LibraryPage() { const { tab, q } = nav.use((s) => ({ tab: s.tab, q: s.q ?? '' })); return <BackWall tab={TABS.find((t) => t.id === tab)?.id ?? 'shelf'} q={q} />; }

function BackWall({ tab, q }: { tab: LibraryTab; q: string }) {
  const slow = useDeferredValue(q), s = library.use(), { sort, view, by, desc } = look.use((l) => ({ sort: l.sort, view: l.view, by: l.by, desc: l.desc }));
  const albums = owned(s), tracks = useMemo(() => ownTracks(s.local.tracks, s.cabin, s.hearts), [s.local.tracks, s.cabin, s.hearts]);
  const tones = useTones(albums, tab === 'shelf' && sort === 'colour'), hues = sort === 'colour' ? tones : null;
  const sorted = useMemo(() => sortShelf(albums, sort, toneOf), [albums, sort, hues]); // eslint-disable-line -- hues stands for what toneOf reads
  const shelf = useMemo(() => { if (!slow.trim()) return sorted; const hit = matcher(slow); return sorted.filter((a) => hit(a, albumFields(a))); }, [sorted, slow]);
  const ordered = useMemo(() => (tab === 'tracks' ? sortTracks(tracks, by, desc) : tracks), [tab, tracks, by, desc]), songs = useMemo(() => { if (!slow.trim() || tab !== 'tracks') return ordered; const hit = matcher(slow); return ordered.filter((t) => hit(t, trackFields(t))); }, [ordered, slow, tab]);
  const artists = useMemo(() => (tab === 'artists' ? artistsOf(albums, tracks) : []), [tab, albums, tracks]);
  const count = { shelf: albums.length ? `在 ${albums.length} 张里找` : '找唱片', tracks: tracks.length ? `在 ${tracks.length} 首里找` : '找歌曲', artists: artists.length ? `在 ${artists.length} 位里找` : '找歌手' }[tab];
  return (
    <Page wall>
      <header className="lib-head">
        <Tabs value={tab} items={TABS} onChange={(t) => go('library', { tab: t })} />
        <div className="lib-slip">
          <Search q={q} hint={count} />
          {tab === 'shelf' && <>
            <button type="button" className="say" aria-label="排列方式" onClick={(e) => openMenu(e, SORTS.map((o) => ({ label: o.label, checked: o.id === sort, run: () => look.set({ sort: o.id }) })))}>{SORTS.find((o) => o.id === sort)!.label}</button>
            <button type="button" className="say" onClick={() => look.set({ view: view === 'spines' ? 'covers' : 'spines' })}>{view === 'spines' ? '看封面' : '看书脊'}</button>
          </>}
          <Scan />
        </div>
      </header>
      <Scroll key={tab}>
        {tab === 'shelf' && <ShelfTab items={shelf} all={albums.length} q={slow} />}
        {tab === 'tracks' && (songs.length ? <div className="lib-sheet"><TrackTable tracks={songs} name={`tracks-${by}-${desc}-${slow}`} from={{ kind: 'tracks', title: slow ? `搜索「${slow}」` : '所有歌曲' }} sort={{ by, desc, set: (k) => look.set(k === by ? { desc: !desc } : { by: k, desc: false }) }} focus /></div> : slow ? <Nothing q={slow} what="这里没有" /> : <Invite tall />)}
        {tab === 'artists' && <ArtistsTab artists={artists} q={slow} />}
      </Scroll>
      {tab !== 'tracks' && <i className="lib-shade" />}
      <Carry />
    </Page>
  );
}

/** One field for all tabs: the words stay when the tab changes. */
function Search({ q, hint }: { q: string; hint: string }) {
  const ref = useRef<HTMLInputElement>(null), typing = useRef(false), [text, setText] = useState(q);
  useEffect(() => { if (!typing.current) setText(q); }, [q]);
  const put = (v: string) => { setText(v); if (!typing.current) nav.set({ q: v }); };
  return (
    <label className="lib-find">
      <Icon name="search" size={16} />
      <input ref={ref} value={text} placeholder={hint} aria-label={hint} spellCheck={false} autoComplete="off" onChange={(e) => put(e.target.value)}
        onCompositionStart={() => { typing.current = true; }} onCompositionEnd={(e) => { typing.current = false; put(e.currentTarget.value); }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Escape' && text) { e.preventDefault(); put(''); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); document.querySelector<HTMLElement>('.lib [role="grid"]')?.focus(); }
          else if (e.key === 'Enter') { e.preventDefault(); document.querySelector<HTMLElement>('.lib [role="grid"]')?.focus(); }
        }} />
      {text && <button type="button" aria-label="清空" onClick={() => { put(''); ref.current?.focus(); }}><Icon name="close" size={14} /></button>}
    </label>
  );
}
/** Reading the music folders is worth a few small words and a pen line under the slip, not a dialog. */
function Scan() {
  const s = library.use((l) => ({ on: l.local.scanning, p: l.local.progress })); if (!s.on) return null; const all = s.p?.total ?? 0, done = s.p?.done ?? 0;
  return <><i className="lib-scan" style={{ transform: `scaleX(${all ? done / all : .02})` }} /><span className="scan num" role="status">{all ? `正在读 ${done} / ${all}` : '正在找音乐文件'}</span></>;
}
