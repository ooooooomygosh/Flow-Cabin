import type { Album, OnlineSource, Playlist, Quality, RawLyrics, SearchKind, SearchPage, Track } from '../../src/shared/types.ts';
import type { Profile } from './accounts.ts';

/** Where a song can be read from right now. These addresses never reach the page. */
export interface Upstream {
  /** The same recording on several servers, best first. */
  urls: string[];
  quality: string;
  /** Epoch ms after which the service stops honouring the address. */
  expires: number;
  /** Seconds of the song that may be heard, when it is only a preview. */
  trial?: { from: number; to: number };
  gain?: number;
  peak?: number;
}

export type AccountState = { state: 'ok'; profile: Profile; renewed?: string } | { state: 'expired' };

export interface Provider {
  source: OnlineSource;
  search(kind: SearchKind, query: string, page: number): Promise<SearchPage & { /** A stand-in for a refused search. */ partial?: boolean }>;
  tracks(ids: string[]): Promise<Track[]>;
  album(id: string): Promise<Album>;
  playlist(id: string): Promise<Playlist>;
  mine(): Promise<{ albums: Album[]; playlists: Playlist[] }>;
  account(): Promise<AccountState>;
  stream(id: string, quality: Quality, ref: NonNullable<Track['ref']>): Promise<Upstream>;
  /** By the service's own id. null: the service has no lyrics for it. */
  lyrics(id: string): Promise<RawLyrics | null>;
}

export const PAGE_SIZE = 30;
export const QUALITY_NAME: Record<Quality, string> = { standard: '标准', high: '高品质', lossless: '无损' };
/** Longest list the cabin opens in one go. */
export const LIST_LIMIT = 5000;

export const trackId = (s: OnlineSource, id: string) => `${s}:${id}`;
export const albumId = (s: OnlineSource, id: string) => `${s}:album:${id}`;
export const playlistId = (s: OnlineSource, id: string) => `${s}:playlist:${id}`;

/** `qq:album:000Mk…` → its parts. The kind may be left out, but a wrong one does not pass. */
export function readId(id: string, kind = 'track'): { source: OnlineSource; id: string } | null {
  const m = /^(qq|netease):(?:(album|playlist):)?([A-Za-z\d]{1,32})$/.exec(id);
  return m && (m[2] ?? kind) === kind ? { source: m[1] as OnlineSource, id: m[3] } : null;
}

/** Disc and number order, keeping the given order where numbers are missing. */
export const inOrder = (tracks: Track[]): Track[] =>
  tracks.map((t, i) => ({ t, i })).sort((a, b) => (a.t.disc ?? 1) - (b.t.disc ?? 1) || (a.t.no && b.t.no ? a.t.no - b.t.no : 0) || a.i - b.i).map((x) => x.t);

/** Drops undefined fields so answers survive JSON and compare cleanly. */
export function tidy<T extends object>(o: T): T {
  for (const k of Object.keys(o) as (keyof T)[]) if (o[k] === undefined) delete o[k];
  return o;
}
