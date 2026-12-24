// What a click or a menu entry does with a playlist, on the wall of the shop and on its own page.
import type { MenuItem } from '../ui/index.tsx';
import type { Playlist } from '../shared/types.ts';
import { toast } from '../lib/bus.ts';
import { explain, failed, opener, playList, queueUp, toPlaylist } from './actions.ts';
import { HEARTS, createPlaylist, deletePlaylist, library, loadPlaylist, movePlaylist } from './store.ts';

export async function playPlaylist(p: Pick<Playlist, 'id' | 'title' | 'source'>, then: 'play' | 'next' | 'end' = 'play'): Promise<void> {
  try {
    const t = (await loadPlaylist(p.id)).tracks ?? []; if (!t.length) { toast(`《${p.title}》还是空的`); return; }
    if (then !== 'play') { queueUp(t, then); return; } playList(t, Math.max(0, opener(t)), { kind: 'playlist', id: p.id, title: p.title });
  } catch (e) { toast(failed(`《${p.title}》没能打开`, explain(e, p.source))); }
}
/** On its own page a playlist gets a new name there (`rename`); from the wall one goes to that page to put it in order. */
export function playlistMenu(p: Playlist, page?: { rename?: () => void; gone: () => void }): MenuItem[] {
  const own = p.id.startsWith('own:'), copy = async () => { try { const n = createPlaylist((await loadPlaylist(p.id)).tracks ?? [], p.title); toast(`存成了自己的歌单《${n.title}》`, { label: '去看看', run: () => toPlaylist(n.id) }); } catch (e) { toast(failed(`《${p.title}》没能打开`, explain(e, p.source))); } };
  const all = library.get().playlists, at = page ? -1 : all.findIndex((x) => x.id === p.id);
  const more: MenuItem[] = [
    ...(page ? [] : [{ label: own || p.id === HEARTS ? '整理' : '打开', icon: 'edit' as const, run: () => toPlaylist(p.id) }]),
    ...(at > 0 ? [{ label: '往前挪', icon: 'back' as const, run: () => movePlaylist(at, at - 1) }] : []), ...(at >= 0 && at < all.length - 1 ? [{ label: '往后挪', icon: 'chevron' as const, run: () => movePlaylist(at, at + 1) }] : []),
    ...(own ? [...(page?.rename ? [{ label: '改名', icon: 'edit' as const, run: page.rename }] : []), { label: '删除', icon: 'trash' as const, warn: true, run: () => { deletePlaylist(p.id); page?.gone(); } }] : p.id === HEARTS ? [] : [{ label: '存成自己的歌单', icon: 'plus' as const, run: () => void copy() }]),
  ];
  const empty = (p.tracks?.length ?? p.trackCount) === 0; // nothing in it to play
  return [
    ...(empty ? [] : [{ label: '播放', icon: 'play' as const, run: () => void playPlaylist(p) }, { label: '下一首放', icon: 'next' as const, run: () => void playPlaylist(p, 'next') }, { label: '放到最后', icon: 'queue' as const, run: () => void playPlaylist(p, 'end') }]),
    ...(more.length ? [...(empty ? [] : [{ label: '', line: true }]), ...more] : []),
  ];
}
