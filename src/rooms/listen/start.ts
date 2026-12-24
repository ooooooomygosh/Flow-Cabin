// 放歌, with nothing on the turntable: the record that was on last, at the song that was on last. On the very first day any of the records that came with the house.
import { go } from '../../app/nav.ts';
import { dayNow } from '../../days/index.tsx';
import { addDays, type Play } from '../../days/model.ts';
import { dayAt } from '../../days/state.ts';
import { library, openAlbum, owned, playRecord } from '../../library/index.tsx';
import { playAlbum, playTracks } from '../../player/index.ts';
import type { Track } from '../../shared/types.ts';

/** The last song the days remember, looking back over two months. */
export function lastHeard(): Track | null {
  const today = dayNow(), latest = (p: Play[]) => p.reduce<Play | null>((a, b) => (!a || b.at > a.at ? b : a), null);
  for (let i = 0; i < 60; i++) { const p = latest((i ? dayAt(addDays(today.key, -i)) : today).plays); if (p) return p.track; } return null;
}
async function again(t: Track): Promise<void> { const a = t.albumId ? await openAlbum(t.albumId) : null, i = a?.tracks?.findIndex((x) => x.id === t.id) ?? -1; if (a?.tracks?.length) await playAlbum(a, Math.max(0, i)); else await playTracks([t]); }
/** Something sounds after this, or one stands at the shelf, where music is added. */
export async function putSomethingOn(): Promise<void> {
  const t = lastHeard(); if (t && t.playable !== false) { await again(t); return; }
  const a = owned(library.get())[0]; if (a) await playRecord(a); else go('shop');
}
