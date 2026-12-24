// The person's own music as the search sees it: every song, record and list once, made ready while nobody waits.
import type { Album, Track } from '../shared/types.ts';
import { dayOf, addDays, monthOf } from '../days/model.ts';
import { monthDoc } from '../days/state.ts';
import { asPlaylist, ownTracks, type ShelfItem } from '../library/model.ts';
import { HEARTS, library, owned } from '../library/store.ts';
import { remote } from '../library/remote.ts';
import { build, finish, seek, type Group, type Index, type Mine } from './seek.ts';

const now = (): unknown[] => { const s = library.get(); return [s.local.tracks, s.local.albums, s.cabin, s.shelf, s.hearts, s.playlists, remote.get().mine]; };
const same = (a: unknown[], b: unknown[]) => a.every((x, i) => x === b[i]);
function mine(): Mine {
  const s = library.get(), theirs = Object.values(remote.get().mine).filter((m) => !!m), albums = owned(s), ids = new Set(albums.map((a) => a.id)), lists = [...s.playlists.map(asPlaylist), ...theirs.flatMap((m) => m.playlists)];
  const more: ShelfItem[] = theirs.flatMap((m) => m.albums).filter((a: Album) => !ids.has(a.id) && ids.add(a.id)), had = ownTracks(s.local.tracks, s.cabin, s.hearts), known = new Set(had.map((t) => t.id)), far = lists.flatMap((p) => p.tracks ?? []).filter((t) => !known.has(t.id) && known.add(t.id)); // what is collected with a service is one's own as well
  return { songs: [...had, ...far], albums: [...albums, ...more], lists: [...(s.hearts.length ? [{ id: HEARTS, source: 'local' as const, title: '喜欢的歌', trackCount: s.hearts.length, tracks: s.hearts }] : []), ...lists], hearts: new Set(s.hearts.map((t) => t.id)), away: new Set([...far, ...more].map((x) => x.id)) };
}
let ready: { of: unknown[]; index: Index } | null = null, work: { of: unknown[]; steps: Generator<void, Index> } | null = null;
const begin = () => { const of = now(); if (!work || !same(work.of, of)) work = { of, steps: build(mine()) }; return work; };
function index(): Index { const of = now(); if (!ready || !same(ready.of, of)) { const w = begin(); ready = { of: w.of, index: finish(w.steps) }; work = null; } return ready.index; }

/** Keep it ready: in the idle moments after the start and after every change of the shelf. */
export function warm(): () => void {
  let idle = 0, wait: ReturnType<typeof setTimeout> | undefined;
  const step = (d: IdleDeadline) => { if (ready && same(ready.of, now())) return; const w = begin(); do { const r = w.steps.next(); if (r.done) { ready = { of: w.of, index: r.value }; work = null; seek(ready.index, 'a'); return; } } while (d.timeRemaining() > 3); idle = requestIdleCallback(step); }; // the first question also learns how every name sounds
  const soon = () => { clearTimeout(wait); wait = setTimeout(() => { cancelIdleCallback(idle); idle = requestIdleCallback(step); }, 900); };
  soon(); const off = [library.subscribe(soon), remote.subscribe((r, p) => { if (r.mine !== p.mine) soon(); })]; return () => { clearTimeout(wait); cancelIdleCallback(idle); for (const f of off) f(); };
}
export const answers = (q: string, most: number): Group[] => seek(index(), q, most);

/** The last songs that were heard, the latest first, each once. Looks back as far as two months. */
export function heardLately(n: number, not?: string): Track[] {
  const out: Track[] = [], had = new Set<string>(not ? [not] : []), today = dayOf(Date.now());
  for (let d = 0; d < 60 && out.length < n; d++) { const key = addDays(today, -d), doc = monthDoc(monthOf(key)); for (const [, , id] of [...(doc.days[key]?.p ?? [])].reverse()) { const t = doc.tracks[id]; if (!t || had.has(id)) continue; had.add(id); out.push(t); if (out.length === n) break; } }
  return out;
}
