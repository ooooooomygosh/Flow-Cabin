// Public lyrics from LRCLIB: free, no key, open to browsers.
import type { LyricCandidate, RawLyrics, Track } from '../shared/types.ts';
import { match } from './match.ts';

const API = 'https://lrclib.net/api/';
interface Row { trackName?: string; name?: string; artistName?: string; albumName?: string; duration?: number; instrumental?: boolean; plainLyrics?: string | null; syncedLyrics?: string | null }
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export const problem = (code: string, message: string) => Object.assign(new Error(message), { code });

async function ask(path: string, q: Record<string, string>, get: Fetch): Promise<unknown> {
  let r: Response;
  try { r = await get(`${API}${path}?${new URLSearchParams(q)}`, { signal: AbortSignal.timeout(9000) }); } catch { throw problem('offline', '连不上歌词网站，看看网络'); }
  if (r.status === 404) return null;
  if (r.status === 429 || r.status >= 500) throw problem('busy', '歌词网站正忙，过一会儿再试');
  if (!r.ok) return null;
  return r.json().catch(() => null);
}
const toRaw = (r: Row): RawLyrics | null => r.syncedLyrics ? { format: 'lrc', text: r.syncedLyrics, from: 'LRCLIB' } : r.instrumental ? { format: 'instrumental', text: '', from: 'LRCLIB' } : r.plainLyrics ? { format: 'plain', text: r.plainLyrics, from: 'LRCLIB' } : null;
const score = (t: Pick<Track, 'title' | 'artists' | 'album' | 'duration'>, r: Row) => match(t, { title: r.trackName ?? r.name ?? '', artist: r.artistName ?? '', album: r.albumName, duration: r.duration, synced: !!r.syncedLyrics });

/** The lyrics of exactly this recording, or null. A wrong song is worse than none. */
export async function findLyrics(t: Track, get: Fetch = fetch): Promise<RawLyrics | null> {
  const artist = t.artists[0]; if (!artist || !t.title || !t.duration) return null;
  const q: Record<string, string> = { track_name: t.title, artist_name: artist }, exact = { ...q, duration: String(Math.round(t.duration)), ...(t.album && { album_name: t.album }) };
  const one = (await ask('get', exact, get)) as Row | null;
  if (one && (one.syncedLyrics || one.instrumental) && score(t, one).sure) return toRaw(one);
  const list = ((await ask('search', q, get)) ?? []) as Row[], best = [...(one ? [one] : []), ...(Array.isArray(list) ? list : [])].map((r) => ({ r, ...score(t, r) })).filter((x) => x.sure && toRaw(x.r)).sort((a, b) => b.score - a.score)[0];
  return best ? toRaw(best.r) : null;
}
export async function searchLyrics(t: Track, query: string, get: Fetch = fetch): Promise<LyricCandidate[]> {
  const text = query.trim() || [t.title, t.artists[0]].filter(Boolean).join(' ');
  const list = ((await ask('search', { q: text }, get)) ?? []) as Row[], seen = new Set<string>(); if (!Array.isArray(list)) return [];
  return list.map((r) => ({ r, raw: toRaw(r), s: score(t, r).score })).filter((x) => { if (!x.raw || x.raw.format === 'instrumental' || seen.has(x.raw.text)) return false; seen.add(x.raw.text); return true; })
    .sort((a, b) => b.s - a.s).map(({ r, raw }) => ({ ...raw!, title: r.trackName ?? r.name ?? '', artist: r.artistName ?? '', album: r.albumName || undefined, duration: r.duration || undefined }));
}
