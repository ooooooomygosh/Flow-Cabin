// 歌单: what one has put together, what one has a heart on, and what a signed-in account keeps.
import { useEffect, type MouseEvent } from 'react';
import { Icon, openMenu } from '../ui/index.tsx';
import type { Playlist } from '../shared/types.ts';
import { Mosaic } from './kit.tsx';
import { asPlaylist, mosaic } from './model.ts';
import { SOURCE, isOnline, toPlaylist } from './actions.ts';
import { playPlaylist, playlistMenu } from './lists.ts';
import { checkAccounts, connected, loadMine, remote } from './remote.ts';
import { newList } from './pick.ts';
import { HEARTS, know, library, peekPlaylist } from './store.ts';

export function ListsTab() {
  const own = library.use((s) => s.playlists), hearts = library.use((s) => s.hearts), { accounts, mine } = remote.use((r) => ({ accounts: r.accounts, mine: r.mine })), on = connected(accounts);
  useEffect(() => { if (!accounts) void checkAccounts(); for (const s of on) void loadMine(s); }, [on.join()]); // eslint-disable-line
  const theirs = on.flatMap((s) => mine[s]?.playlists ?? []);
  return (
    <div className="lib-in lib-lists">
      <button type="button" className="lib-new" onClick={newList}><span><Icon name="plus" size={26} /></span><b>新建歌单</b></button>
      {hearts.length > 0 && <One p={peekPlaylist(HEARTS)!} />}{own.map((p) => <One key={p.id} p={asPlaylist(p)} />)}{theirs.map((p) => <One key={p.id} p={p} />)}
    </div>
  );
}
function One({ p }: { p: Playlist }) {
  const stop = (f: () => void) => (e: MouseEvent) => { e.stopPropagation(); f(); }, n = p.tracks?.length ?? p.trackCount ?? 0, open = () => { know([p]); toPlaylist(p.id); };
  return (
    <div className="lib-rec" role="button" tabIndex={0} aria-label={`${p.title}，${n} 首`} onClick={open} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); open(); } }} onContextMenu={(e) => openMenu(e, playlistMenu(p))}>
      <div className="face"><Mosaic covers={mosaic(p.tracks ?? [])} src={p.cover} title={p.title} />{n > 0 && <span role="button" className="over" aria-label={`播放《${p.title}》`} onClick={stop(() => void playPlaylist(p))}><Icon name="play" size={18} /></span>}</div>
      <b className="clip">{p.title}</b><span className="clip">{[`${n} 首`, isOnline(p.source) && SOURCE[p.source]].filter(Boolean).join('　')}</span>
    </div>
  );
}
