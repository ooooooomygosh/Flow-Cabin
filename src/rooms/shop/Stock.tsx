// What the open crate holds, and the little sign that stands on the ledge when there is something to say instead.
import { useEffect, useMemo } from 'react';
import { go } from '../../app/nav.ts';
import { addFolder } from '../../library/arrive.ts';
import { HEARTS, library, look, owned, peekPlaylist } from '../../library/store.ts';
import { checkAccounts, connected, loadMine, remote, sources } from '../../library/remote.ts';
import { sortShelf } from '../../library/model.ts';
import { toneOf, useTones } from '../../library/tones.ts';
import { counter } from './state.ts';
import { ems, ofAlbum, ofList, weave, type Item } from './stock.ts';
import { LAMP, type Wall } from './wall.ts';
import { cx } from '../../ui/index.tsx';

export interface Note { id: string; text: string; act?: { label: string; run: () => void }; /** A second way, said more quietly. */ also?: { label: string; run: () => void } }
const NONE: Item[] = [], toAccounts = () => go('settings', { tab: 'accounts' });

export function useStock(): { items: Item[]; sign: Note | null } {
  const crate = counter.use((s) => s.crate), lib = library.use(), { accounts, mine: theirs } = remote.use((r) => ({ accounts: r.accounts, mine: r.mine })), sort = look.use((l) => l.sort), on = connected(accounts), known = on.join();
  useEffect(() => { if (crate === 'mine') return; if (!accounts) void checkAccounts(); for (const x of on) void loadMine(x); }, [crate, known]); // eslint-disable-line

  const shelf = owned(lib), tones = useTones(shelf, crate === 'mine' && sort === 'colour'), mine = useMemo(() => sortShelf(shelf, sort, toneOf).map(ofAlbum), [shelf, sort, sort === 'colour' && tones]); // eslint-disable-line -- the colours matter only in the order by colour
  const lists = useMemo(() => { if (crate !== 'lists') return NONE; const hearts = peekPlaylist(HEARTS)!; return [...(hearts.tracks!.length ? [hearts] : []), ...lib.playlists.map((p) => peekPlaylist(p.id)!), ...on.flatMap((x) => theirs[x]?.playlists ?? [])].map(ofList); }, [crate, lib.hearts, lib.playlists, known, theirs]); // eslint-disable-line
  const net = useMemo(() => (crate === 'online' ? weave(on.map((x) => theirs[x]?.albums ?? [])).map(ofAlbum) : NONE), [crate, known, theirs]); // eslint-disable-line
  const items = crate === 'mine' ? mine : crate === 'lists' ? lists : net;

  const bare = !lib.local.albums.length && !lib.shelf.length, reading = lib.local.scanning && !lib.local.albums.length;
  const sign = useMemo((): Note | null => {
    if (crate === 'mine') {
      if (reading) return { id: 'read', text: '正在读你的音乐' };
      return bare ? { id: 'bring', text: '把你的音乐拖进来', act: { label: '选文件夹', run: () => void addFolder() }, ...(sources().length && !known && { also: { label: '或者连上 QQ 音乐、网易云', run: toAccounts } }) } : null;
    }
    if (items.length) return null; if (crate === 'lists') return { id: 'none', text: '喜欢的歌和歌单会在这里' };
    if (!accounts) return null; if (!on.length) return { id: 'door', text: '网上收藏的专辑会在这里', act: { label: '连上 QQ 音乐或网易云', run: toAccounts } };
    const bad = on.find((x) => theirs[x]?.state === 'error'); if (bad) return { id: 'bad', text: theirs[bad]!.error ?? '没能打开', act: { label: '再试一次', run: () => { for (const x of on) void loadMine(x, true); } } };
    return on.some((x) => theirs[x]?.state !== 'ok') ? { id: 'wait', text: '正在取那边的收藏' } : { id: 'none', text: '那边还没有收藏的专辑' };
  }, [crate, items.length, bare, reading, accounts, known, theirs]); // eslint-disable-line
  return { items, sign };
}

/** A card of paper standing under the middle lamp, or as near to it as the picture shows the ledge. */
export function Sign({ sign, w }: { sign: Note; w: Wall }) {
  return <div className="pin shop-sign" style={{ left: Math.max(LAMP - 170, Math.min(w.right - 340, w.left)) }}><div className={cx('slip', sign.also && 'full')} role="status"><p className={cx(ems(sign.text) > 14 && 'long')}>{sign.text}</p>{sign.act && <button type="button" className="do" onClick={sign.act.run}>{sign.act.label}</button>}{sign.also && <button type="button" className="say" onClick={sign.also.run}>{sign.also.label}</button>}</div></div>;
}
