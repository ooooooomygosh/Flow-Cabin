// What the open crate holds, and the little sign that stands on the ledge when there is something to say instead.
import { useEffect, useMemo, useRef } from 'react';
import type { Album, OnlineSource, Track } from '../../shared/types.ts';
import { openMenu } from '../../ui/index.tsx';
import { HEARTS, addFolder, library, look, owned, peekPlaylist } from '../../library/store.ts';
import { checkAccounts, forget, loadMine, remote, retry, search, signIn, signedIn, sources } from '../../library/remote.ts';
import { SOURCE } from '../../library/actions.ts';
import { ownTracks, sortShelf } from '../../library/model.ts';
import { toneOf, useTones } from '../../library/tones.ts';
import { counter, find, openCrate } from './state.ts';
import { homeOf, named, ofAlbum, ofList, sift, weave, type Item } from './stock.ts';

export interface Note { id: string; text: string; act?: { label: string; run: () => void }; /** Words looked for before. */ words?: string[] }
interface Stock { items: Item[]; /** How many of them are the person's own; the rest was found online. */ own: number; /** Here a song answered, not the record. */ inside: ReadonlySet<string>; sign: Note | null }

const focusFind = () => document.querySelector<HTMLInputElement>('.shop-strip input')?.focus();
/** The songs of everything owned, by album. Made once for as long as nothing changes. */
let shelfSongs: { of: unknown[]; map: Map<string, Track[]> } | null = null;
function songsOf(local: Track[], cabin: Album[], hearts: Track[]): Map<string, Track[]> {
  if (shelfSongs?.of[0] === local && shelfSongs.of[1] === cabin && shelfSongs.of[2] === hearts) return shelfSongs.map; const map = new Map<string, Track[]>();
  for (const t of ownTracks(local, cabin, hearts)) if (t.albumId) { const l = map.get(t.albumId); if (l) l.push(t); else map.set(t.albumId, [t]); }
  shelfSongs = { of: [local, cabin, hearts], map }; return map;
}
const NONE: Item[] = [], homes = new WeakMap<Track, Album | null>();
export function useStock(): Stock {
  const { crate, q } = counter.use((s) => ({ crate: s.crate, q: s.q })), lib = library.use(), r = remote.use(), { recent, sort } = look.use((l) => ({ recent: l.recent, sort: l.sort })), words = q.trim().replace(/\s+/g, ' '), nets = sources(), far = crate === 'online' || (crate === 'mine' && !!words);
  useEffect(() => { if (crate === 'mine') return; void checkAccounts().then(() => { for (const x of nets) if (signedIn(x, remote.get().accounts)) void loadMine(x); }); }, [crate, r.signing]); // eslint-disable-line -- the sources never change while the app runs
  // Typing settles before anybody is asked. One slip finds both: what is not on the shelf comes from outside and stands below.
  useEffect(() => { if (!far || words === remote.get().q) return; const t = setTimeout(() => search(words), words ? 420 : 0); return () => clearTimeout(t); }, [far, words]);

  const shelf = owned(lib), tones = useTones(shelf, crate === 'mine' && sort === 'colour'), stand = useMemo(() => sortShelf(shelf, sort, toneOf).map(ofAlbum), [shelf, sort, sort === 'colour' && tones]); // eslint-disable-line -- the colours matter only in the order by colour
  const mine = useMemo(() => { if (crate !== 'mine') return NONE; const by = q.trim() ? songsOf(lib.local.tracks, lib.cabin, lib.hearts) : null; return sift(stand, q, (i) => i.album!.tracks ?? by?.get(i.key)); }, [crate, stand, q, lib.local.tracks, lib.cabin, lib.hearts]);
  const lists = useMemo(() => { if (crate !== 'lists') return NONE; const hearts = peekPlaylist(HEARTS)!; return sift([...(hearts.tracks!.length ? [hearts] : []), ...lib.playlists.map((p) => peekPlaylist(p.id)!), ...nets.flatMap((x) => (signedIn(x, r.accounts) ? r.mine[x]?.playlists ?? [] : []))].map(ofList), q, (i) => i.list!.tracks); }, [crate, lib.hearts, lib.playlists, r.accounts, r.mine, q]); // eslint-disable-line
  // The answer to older words stays on the wall of the open crate until the new one is there. Below the person's own records only the right answer may stand.
  const told = useRef<{ q: string; by: Set<OnlineSource> }>({ q: '', by: new Set() }); if (told.current.q !== r.q) told.current = { q: r.q, by: new Set() }; for (const x of nets) if (r.sides[x] && r.sides[x]!.album.state !== 'loading') told.current.by.add(x);
  const from = crate === 'mine' ? (words === r.q ? nets.filter((x) => told.current.by.has(x)) : []) : nets, asked = from.join();
  /** Albums first, then the albums of the songs that were found. */
  const net = useMemo((): { items: Item[]; songs: Set<string> } => {
    const songs = new Set<string>(); if (!far) return { items: NONE, songs }; if (!words) return { items: weave(nets.map((x) => (signedIn(x, r.accounts) ? r.mine[x]?.albums ?? [] : []))).map(ofAlbum), songs };
    const have = new Set(mine.map((i) => i.key)), albums = weave(from.map((x) => r.sides[x]?.album.list ?? [])), ids = new Set(albums.map((a) => a.id));
    const more = weave(from.map((x) => (r.sides[x]?.track.list ?? []).map((t) => homes.get(t) ?? homes.set(t, homeOf(t)).get(t)!).filter(Boolean))).filter((a) => !ids.has(a.id)); for (const a of more) songs.add(a.id);
    return { items: [...albums, ...more].filter((a) => !have.has(a.id)).map(ofAlbum), songs };
  }, [far, words, mine, asked, r.sides, r.mine, r.accounts]); // eslint-disable-line
  const items = useMemo(() => (crate === 'lists' ? lists : crate === 'online' ? net.items : net.items.length ? [...mine, ...net.items] : mine), [crate, mine, lists, net]), own = crate === 'online' ? 0 : items.length - (crate === 'mine' ? net.items.length : 0);
  const inside = useMemo(() => new Set(words ? items.flatMap((i, n) => ((n < own ? !named(i, words) : net.songs.has(i.key)) ? [i.key] : [])) : []), [items, own, words, net]);

  const bare = !lib.local.folders.length && !lib.local.albums.length && !lib.shelf.length, reading = lib.local.scanning;
  const sign = useMemo((): Note | null => {
    if (crate === 'mine') {
      if (reading && !lib.local.albums.length) return { id: 'read', text: '正在读你的音乐' };
      if (bare && !words) return { id: 'bring', text: '把你的音乐拖进来', act: { label: '选文件夹', run: () => void addFolder() } };
      if (!items.length) return { id: 'none', text: `架上没有「${words}」`, ...(nets.length && { act: { label: '去网上找', run: () => openCrate('online') } }) }; return null;
    }
    if (crate === 'lists') return items.length ? null : words ? { id: 'none', text: `歌单里没有「${words}」` } : { id: 'none', text: '喜欢的歌会收在这里' };
    if (items.length) return null; if (!nets.length) return { id: 'web', text: '网上的歌要在桌面版里找' };
    if (!words) return { id: 'ask', text: '想听什么', ...(recent.length ? { words: recent.slice(0, 3) } : { act: { label: '写下来', run: focusFind } }) };
    const sides = nets.map((x) => [x, r.sides[x]?.album] as const); if (words !== r.q || sides.some(([, p]) => !p || p.state === 'loading')) return { id: 'wait', text: `正在找「${words}」` };
    const bad = sides.find(([, p]) => p!.state === 'error'); if (!bad) return { id: 'none', text: `没找到「${words}」` };
    const s: OnlineSource = bad[0], p = bad[1]!; return p.code === 'login' ? { id: 'door', text: `${SOURCE[s]}要先登录`, act: { label: r.signing ? '在新窗口里登录' : '登录', run: () => void signIn(s) } } : { id: 'bad', text: p.error ?? '没能打开', act: { label: '再试一次', run: () => { for (const [x, y] of sides) if (y!.state === 'error') retry(x); } } };
  }, [crate, words, items.length, bare, reading, lib.local.albums.length, recent, r.sides, r.q, r.signing]); // eslint-disable-line
  return { items, own, inside, sign };
}

/** A card of paper standing under the middle lamp. */
export function Sign({ sign }: { sign: Note }) {
  return (
    <div className="pin shop-sign"><div className="slip" role="status">
      <p>{sign.text}</p>{sign.act && <button type="button" className="do" onClick={sign.act.run}>{sign.act.label}</button>}
      {sign.words && <div className="words">{sign.words.map((w) => <button key={w} type="button" className="say clip" onClick={() => find(w)} onContextMenu={(e) => openMenu(e, [{ label: '忘掉这个', icon: 'close', run: () => forget(w) }, { label: '都忘掉', icon: 'trash', run: () => forget() }])}>{w}</button>)}</div>}
    </div></div>
  );
}
