// Version 3 → version 4. Pure: takes what was read, returns documents, touches nothing.
import type { Album, SourceId, Track } from '../../src/shared/types.ts';
import type { PlayerDoc } from '../../src/player/keep.ts';
import { emptyMonth, monthOf, dayOf, putFocus, putPlay, readMonth, type MonthDoc } from '../../src/days/model.ts';
import { hash16 } from '../library/tags.ts';
import { splitArtists } from '../library/names.ts';
import { allowedImage } from '../shell/images.ts';

/** What the old app kept, as found. Everything is optional and nothing is trusted. */
export interface V3Data {
  items?: unknown; likes?: unknown; focus?: unknown; plays?: unknown; journal?: unknown; letters?: unknown;
  /** The focus corner, one per account: notes, tasks, and sessions from before `focus` was kept. */
  desk?: unknown;
  /** What was on, and what waited behind it. */
  deck?: unknown; queue?: unknown;
}
export interface V3Names { title: string; artist: string; year?: number }
export interface V3Import {
  library: { albums: (Album & { at: number })[]; tracks: (Track & { at: number })[]; playlists: { id: string; title: string; tracks: Track[]; at: number }[] };
  months: Record<string, MonthDoc>;
  /** Albums that only had a name. They are looked up by it when they are opened (find.ts). */
  names: Record<string, V3Names>;
  /** The song that was on, at the second it stopped. */
  player?: Pick<PlayerDoc, 'queue' | 'index' | 'time' | 'from'>;
}
/** Stores a picture and returns its address. */
export interface Art { inline(data: Buffer): Promise<string | undefined>; local(id: string): Promise<string | undefined> }

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : {});
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj) : []);
const text = (v: unknown, max = 300): string => (typeof v === 'string' || typeof v === 'number' ? String(v).replace(/[\x00-\x1f\x7f]+/g, ' ').trim().slice(0, max) : '');
const num = (v: unknown): number => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
const fold = (s: string) => s.normalize('NFKC').toLowerCase().trim();

export async function convertV3(data: V3Data, art: Art, months: Record<string, unknown> = {}): Promise<V3Import> {
  const out: V3Import = { library: { albums: [], tracks: [], playlists: [] }, months: {}, names: {} };
  const songs = new Map<string, Track[]>();

  for (const item of list(data.items)) {
    const key = text(item.id, 80), title = text(item.title), artist = text(item.artist); if (!key || !title) continue;
    const ids = obj(item.externalIds), at = Date.parse(text(item.addedAt)) || 0, cover = await coverOf(text(item.cover, 500_000), art);
    const qq = text(ids.qqAlbumMid), netease = text(ids.neteaseAlbumId), local = text(ids.localAlbum);
    const [id, source]: [string, SourceId] = /^[a-z\d]{14}$/i.test(qq) ? [`qq:album:${qq}`, 'qq'] : /^\d{1,20}$/.test(netease) ? [`netease:album:${netease}`, 'netease'] : /^[a-f\d]{16}$/.test(local) ? [`local:${local}`, 'local'] : [`v3:${key}`, 'qq'];
    const year = num(item.year), details = list(item.trackDetails), names = Array.isArray(item.tracks) ? item.tracks.map((t) => text(typeof t === 'string' ? t : obj(t).title ?? obj(t).name)) : [];
    const count = Math.max(names.length, details.length), tracks: Track[] = [];
    for (let i = 0; i < count; i++) {
      const d = details[i] ?? {}, name = names[i] || text(d.title); if (!name) continue;
      tracks.push({
        ...place(d, `v3:${key}:${i}`), title: name, artists: splitArtists([text(d.artist) || (item.type === 'playlist' ? '' : artist)]),
        ...pick({ album: text(d.album) || (item.type === 'album' ? title : ''), albumId: item.type === 'album' ? id : '', cover: await coverOf(text(d.cover, 2000), art) ?? cover, duration: Math.round(num(d.lengthMillis)) / 1000, no: num(d.trackNumber) || (item.type === 'album' ? i + 1 : 0), year: item.type === 'album' ? year : 0 }),
      });
    }
    if (item.type === 'song') {
      const mid = text(ids.qqSongMid), nid = text(ids.neteaseSongId), d = details[0] ?? {};
      const own = place(d.providerId ? d : mid ? { source: 'qq', providerId: mid } : { source: 'netease', providerId: nid }, `v3:${key}:0`);
      const song: Track = { ...own, title, artists: splitArtists([artist]), ...pick({ album: text(item.albumTitle), cover, duration: Math.round(num(item.trackTimeMillis)) / 1000, year }) };
      songs.set(key, [song]); out.library.tracks.push({ ...song, at });
    } else if (item.type === 'playlist') { songs.set(key, tracks); out.library.playlists.push({ id: `own:v3-${key}`, title, tracks, at }); }
    else {
      songs.set(key, tracks); if (id.startsWith('v3:') || source === 'local') out.names[id] = { title, artist, ...(year && { year }) };
      out.library.albums.push({ id, source, title, artists: splitArtists([artist]), ...pick({ cover, year, label: text(item.label, 120), about: text(item.notes, 4000), trackCount: tracks.length }), at });
    }
  }

  /** The song a saved mark points at: by place first, by title when the list has moved. */
  const find = (record: string, index: number, title: string, artist: string, album = ''): Track => {
    const l = songs.get(record) ?? [], same = (t?: Track) => !!t && fold(t.title) === fold(title);
    return (same(l[index]) ? l[index] : l.find(same)) ?? { id: `v3:${hash16(`${fold(title)}\n${fold(artist)}`)}`, source: 'qq', title, artists: splitArtists([artist]), ...pick({ album }) };
  };
  for (const l of list(data.likes)) { const title = text(l.title); if (title) out.library.tracks.push({ ...find(text(l.id, 80), num(l.index), title, text(l.artist)), at: num(l.at) }); }
  const seen = new Set<string>(); out.library.tracks = out.library.tracks.sort((a, b) => b.at - a.at).filter((t) => !seen.has(t.id) && seen.add(t.id));
  out.library.albums.sort((a, b) => b.at - a.at);

  const deck = obj(data.deck), on = songs.get(text(deck.id, 80)) ?? [], index = Math.trunc(num(deck.index)), t = on[index];
  if (t) {
    // Single songs waited right behind the one that was on, whole records behind its record.
    const ids = obj(data.queue).ids, waits = (Array.isArray(ids) ? ids : []).map((e) => /^(?:track:(\d+):)?(.+)$/.exec(text(e, 100)));
    const single = waits.flatMap((m) => (m?.[1] ? songs.get(m[2])?.[Number(m[1])] ?? [] : [])), whole = waits.flatMap((m) => (m && !m[1] ? songs.get(m[2]) ?? [] : [])), own = out.library.playlists.find((p) => p.tracks === on);
    out.player = { queue: [...on.slice(0, index + 1), ...single, ...on.slice(index + 1), ...whole], index, time: num(deck.position), from: own ? { kind: 'playlist', id: own.id, title: own.title } : t.albumId ? { kind: 'album', id: t.albumId, title: t.album! } : null };
  }

  // The diary. The old log cut a song at every pause; the pieces are put together again.
  const month = (at: number, fn: (d: MonthDoc) => MonthDoc) => { const m = monthOf(dayOf(at)); out.months[m] = fn(out.months[m] ?? (months[`days-${m}`] ? readMonth(months[`days-${m}`]) : emptyMonth())); };
  let open: { at: number; end: number; sec: number; track: Track } | undefined;
  const close = () => { if (open) { const o = open; month(o.at, (d) => putPlay(d, o.at, o.sec, o.track)); } open = undefined; };
  for (const p of list(data.plays).filter((x) => num(x.start) > 1e12 && num(x.durationMs)).sort((a, b) => num(a.start) - num(b.start))) {
    const t = obj(p.track), a = obj(p.album), title = text(t.title); if (!title) continue;
    const track = find(text(a.id, 160), num(t.index), title, text(t.artist) || text(a.artist), text(a.title)), at = num(p.start), sec = num(p.durationMs) / 1000;
    if (open && open.track.id === track.id && at - open.end < 5 * 60_000 && open.sec + sec <= (track.duration ?? 600) + 5) { open.sec += sec; open.end = num(p.end); } else { close(); open = { at, end: num(p.end) || at, sec, track }; }
  }
  close();
  const spans: [number, number][] = [];
  const session = (f: Obj, task = text(f.taskText, 120)) => {
    const at = num(f.start) || num(f.startedAt), end = num(f.end) || num(f.endedAt), sec = num(f.durationMs) / 1000 || (end - at) / 1000, said = text(f.note, 140);
    if (at < 1e12 || sec <= 0 || sec > 4 * 3600) return; spans.push([at, end || at + sec * 1000]);
    month(at, (d) => putFocus(d, { at, sec: Math.round(sec), note: task && said && task !== said ? `${task}：${said}` : task || said, planned: null, finished: f.completed !== false }));
  };
  for (const f of list(data.focus)) session(f);
  // The older list was kept beside the newer one, so what both have is there twice.
  const near = (a: number, b: number) => Math.abs(a - b) < 60_000;
  for (const d of list(data.desk)) { const tasks = new Map(list(d.tasks).map((t) => [t.id, text(t.text, 120)])); for (const f of list(d.sessions)) if (!spans.some(([a, b]) => near(a, num(f.start)) && near(b, num(f.end)))) session(f, text(f.taskText, 120) || tasks.get(f.taskId)); }
  return out;
}

function place(d: Obj, or: string): Pick<Track, 'id' | 'source' | 'ref'> {
  const id = text(d.providerId, 64), source = text(d.source, 40), media = text(d.mediaMid, 64);
  if (source === 'netease') return /^\d{1,20}$/.test(id) ? { id: `netease:${id}`, source: 'netease' } : { id: or, source: 'netease' };
  if (source === 'local') return /^[a-f\d]{16}$/.test(id) ? { id: `local:${id}`, source: 'local' } : { id: or, source: 'qq' };
  if (source !== 'apple' && /^[a-z\d]{14}$/i.test(id)) return { id: `qq:${id}`, source: 'qq', ...(/^[a-z\d]{14}$/i.test(media) && { ref: { mediaMid: media } }) };
  return { id: or, source: 'qq' };
}
function pick<T extends object>(o: T): Partial<T> { return Object.fromEntries(Object.entries(o).filter(([, v]) => v)) as Partial<T>; }

async function coverOf(value: string, art: Art): Promise<string | undefined> {
  const local = /^\/desktop-music\/local\/cover\/([a-f\d]{16})$/.exec(value); if (local) return art.local(local[1]);
  const inline = /^data:image\/(?:png|jpeg|webp);base64,([a-z\d+/=]+)$/i.exec(value); if (inline) return art.inline(Buffer.from(inline[1], 'base64'));
  const url = allowedImage(value); return url ? `cabin://img/?u=${encodeURIComponent(url)}` : undefined;
}
