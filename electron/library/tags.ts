// Reads one audio file into the plain record the index keeps.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { IAudioMetadata, IOptions } from 'music-metadata';
import { clean, fromFileName, splitArtists } from './names.ts';

export const AUDIO = new Set(['.mp3', '.flac', '.m4a', '.aac', '.ogg', '.opus', '.wav', '.aiff', '.aif']);
export const isAudio = (file: string): boolean => AUDIO.has(path.extname(file).toLowerCase());

/** One audio file as stored in the index. Short, because there may be tens of thousands. */
export interface FileMeta {
  /** Sixteen hex digits. The track is `local:<id>`. */
  id: string;
  /** Other ids that mean this file: the ones it had before it took over the id of a song that moved here. */
  also?: string[];
  path: string; mtime: number; size: number;
  title: string; artists: string[]; albumArtist?: string; album?: string; compilation?: boolean;
  no?: number; disc?: number; year?: number; released?: string; genre?: string; label?: string;
  duration?: number; gain?: number; albumGain?: number; peak?: number;
  /** Hash of the picture inside the file. */
  cover?: string;
  /** Lyrics inside the file. */
  lyrics?: boolean;
  /** Only set when the browser cannot play it as it is. */
  codec?: 'alac';
}
export interface Picture { hash: string; data: Uint8Array }

export const hash16 = (s: string): string => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);
/** Same formula as version 3, so records saved there still point at their files. */
export const trackHash = (file: string): string => hash16(`track:${file}`);

type Parser = (file: string, o?: IOptions) => Promise<IAudioMetadata>;
let parser: Parser | undefined;
/** What music-metadata looks for at the end of every file has 32 bytes. It stumbles over a shorter file and never closes it, and Windows then lets nobody rename or move the folder that file lies in. */
const LEAST = 32;
/** music-metadata is only loaded when there is something to read. */
export async function parseFile(file: string, o?: IOptions): Promise<IAudioMetadata> {
  if (!parser) { const m = await import('music-metadata') as unknown as { parseFile?: Parser; default?: { parseFile: Parser } }; parser = m.parseFile ?? m.default!.parseFile; }
  if ((await fs.promises.stat(file)).size < LEAST) throw new Error('too short to be a song');
  return parser(file, o);
}

const pos = (n: unknown): number | undefined => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : undefined);
const db = (n: unknown): number | undefined => (typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 51 ? Math.round(n * 100) / 100 : undefined);

/** Opus keeps its gain as 1/256 dB against −23 LUFS; ReplayGain counts from −18. */
function opusGain(meta: IAudioMetadata, id: string): number | undefined {
  const t = meta.native.vorbis?.find((x) => x.id.toUpperCase() === id); const n = t && Number.parseInt(String(t.value), 10);
  return t && Number.isFinite(n) ? db(n! / 256 + 5) : undefined;
}
export function lyricsOf(meta: IAudioMetadata): string | undefined {
  // SYLT frames arrive as loose lines without times: only whole texts count here.
  const uslt = Object.values(meta.native).flat().filter((t) => /^(USLT|ULT)/.test(t.id)).map((t) => (t.value as { text?: string })?.text ?? '');
  const texts = (uslt.length ? uslt : (meta.common.lyrics ?? []) as unknown[]).map((x) => (typeof x === 'string' ? x : '')).filter((x) => x.trim().length > 20);
  return texts.sort((a, b) => Number(/\[\d+:\d/.test(b)) - Number(/\[\d+:\d/.test(a)) || b.length - a.length)[0];
}

export async function readTags(file: string, stat: { mtimeMs: number; size: number }): Promise<{ meta: FileMeta; picture?: Picture }> {
  const name = fromFileName(file);
  const meta: FileMeta = { id: trackHash(file), path: file, mtime: Math.round(stat.mtimeMs), size: stat.size, title: name.title, artists: name.artist ? [name.artist] : [], no: name.no, disc: name.disc };
  let m: IAudioMetadata;
  try {
    m = await parseFile(file, { duration: false });
    // Some MP3 and AAC files do not state their length: then every frame has to be counted.
    if (!pos(m.format.duration)) m = await parseFile(file, { duration: true });
    await new Promise((r) => setImmediate(r)); // pictures without a type are filled in a moment later
  } catch { return { meta }; } // Unreadable tags: the file name still says enough to play it.
  const c = m.common, f = m.format;
  const title = clean(c.title), artists = splitArtists(c.artists && c.artists.length > 1 ? c.artists : [c.artist]);
  if (title) meta.title = title;
  if (artists.length) meta.artists = artists;
  else if (title && name.artist) meta.artists = [name.artist];
  meta.albumArtist = clean(c.albumartist) || undefined; meta.album = clean(c.album) || undefined; meta.compilation = c.compilation || undefined;
  meta.no = pos(c.track?.no) ?? name.no; meta.disc = pos(c.disk?.no) ?? name.disc;
  const year = pos(c.year) ?? pos(Number.parseInt(String(c.date ?? c.originaldate ?? ''), 10)); meta.year = year && year > 1000 && year < 2200 ? Math.trunc(year) : undefined;
  meta.released = /^\d{4}-\d{2}-\d{2}/.exec(String(c.date ?? ''))?.[0];
  meta.genre = clean(c.genre?.[0], 60) || undefined; meta.label = clean(c.label?.[0], 120) || undefined;
  meta.duration = pos(f.duration) ? Math.round(f.duration! * 1000) / 1000 : undefined;
  meta.gain = db(c.replaygain_track_gain?.dB) ?? opusGain(m, 'R128_TRACK_GAIN') ?? db(f.trackGain);
  meta.albumGain = db(c.replaygain_album_gain?.dB) ?? opusGain(m, 'R128_ALBUM_GAIN');
  const peak = c.replaygain_track_peak?.ratio ?? f.trackPeakLevel; meta.peak = typeof peak === 'number' && peak > 0 && peak < 16 ? Math.round(peak * 1e6) / 1e6 : undefined;
  if (/alac/i.test(String(f.codec ?? ''))) meta.codec = 'alac';
  if (lyricsOf(m) || Object.values(m.native).some((t) => t.some((x) => x.id === 'SYLT'))) meta.lyrics = true;
  const pics = c.picture ?? [], pic = pics.find((p) => /front/i.test(p.type ?? '')) ?? pics[0];
  for (const k of Object.keys(meta) as (keyof FileMeta)[]) if (meta[k] === undefined) delete meta[k];
  if (!pic?.data?.length) return { meta };
  meta.cover = crypto.createHash('sha1').update(pic.data).digest('hex');
  return { meta, picture: { hash: meta.cover, data: pic.data } };
}

/** Timed lyrics frame (SYLT) as LRC, read straight from the ID3v2 header because the tag library drops the times. */
export async function readSylt(file: string): Promise<string | null> {
  const h = await fs.promises.open(file, 'r').catch(() => null); if (!h) return null;
  try {
    const head = Buffer.alloc(10); await h.read(head, 0, 10, 0);
    if (head.toString('latin1', 0, 3) !== 'ID3' || head[3] < 3) return null;
    const synch = (b: Buffer, o: number) => (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3];
    const size = Math.min(synch(head, 6), 32 * 1024 * 1024), b = Buffer.alloc(size); await h.read(b, 0, size, 10);
    for (let o = head[5] & 0x40 ? (head[3] === 4 ? synch(b, 0) : b.readUInt32BE(0) + 4) : 0; o + 10 < size;) {
      const id = b.toString('latin1', o, o + 4), len = head[3] === 4 ? synch(b, o + 4) : b.readUInt32BE(o + 4);
      if (!/^[A-Z0-9]{4}$/.test(id) || len <= 0) break;
      if (id === 'SYLT') { const lrc = sylt(b.subarray(o + 10, o + 10 + len)); if (lrc) return lrc; }
      o += 10 + len;
    }
    return null;
  } catch { return null; } finally { await h.close(); }
}
export function sylt(b: Buffer): string | null {
  const enc = b[0], wide = enc === 1 || enc === 2; if (b[4] !== 2) return null; // 2: milliseconds
  const zero = (o: number) => { for (; o < b.length; o += wide ? 2 : 1) if (!b[o] && (!wide || !b[o + 1])) return o; return b.length; };
  const text = (a: number, z: number) => { const s = b.subarray(a, z); if (!wide) return enc === 3 ? s.toString('utf8') : s.toString('latin1'); const be = enc === 2 || (s[0] === 0xfe && s[1] === 0xff); return new TextDecoder(be ? 'utf-16be' : 'utf-16le').decode(s); };
  const rows: { at: number; s: string }[] = [];
  for (let o = zero(6) + (wide ? 2 : 1); o < b.length;) { const z = zero(o), t = z + (wide ? 2 : 1); if (t + 4 > b.length) break; rows.push({ at: b.readUInt32BE(t), s: text(o, z) }); o = t + 4; }
  if (rows.length < 3) return null;
  // Either one entry per line, or one per syllable with a line break before or after the line.
  const lines: { at: number; s: string }[] = [], broken = rows.some((r) => /[\r\n]/.test(r.s)); let fresh = true;
  for (const r of rows) {
    if (!broken || fresh || /^[\r\n]/.test(r.s)) lines.push({ at: r.at, s: r.s }); else lines[lines.length - 1].s += r.s;
    fresh = /[\r\n]$/.test(r.s);
  }
  return lines.map((l) => `[${String(Math.floor(l.at / 60000)).padStart(2, '0')}:${(l.at % 60000 / 1000).toFixed(2).padStart(5, '0')}]${clean(l.s)}`).join('\n');
}
