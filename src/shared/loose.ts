// Songs that came without a record stand on the shelf together in one sleeve. Page, browser library and desktop library all make and read it here.
import type { Track } from './types.ts';

/** What the sleeve is called when the songs did not come in a folder. */
export const LOOSE = '零散的歌';
const MARK = 'local:loose-';
export const looseId = (key: string): string => MARK + key;
export const isLoose = (albumId: string | undefined): boolean => !!albumId?.startsWith(MARK);
/** The record a song belongs to. Songs that only share a sleeve share neither picture, nor singer, nor side. */
export const recordId = (t: Pick<Track, 'albumId'>): string | undefined => (isLoose(t.albumId) ? undefined : t.albumId);
/** A song in the sleeve: it keeps its own picture, and a number from some other record means nothing here. */
export function sleeved(t: Track, albumId: string): Track { const { no: _n, disc: _d, album: _a, ...own } = t; return { ...own, albumId }; }
/** Name and picture on the sleeve: what all its songs have in common, or nothing. */
export function faceOf(songs: Track[]): { artists: string[]; cover?: string } {
  const [first] = songs, who = first?.artists.join('\n'), cover = first?.cover;
  return { artists: who && songs.every((t) => t.artists.join('\n') === who) ? first.artists : [], ...(cover && songs.every((t) => t.cover === cover) && { cover }) };
}
