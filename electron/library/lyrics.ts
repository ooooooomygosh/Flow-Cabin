// Lyrics that already lie beside or inside a local file.
import fs from 'node:fs';
import path from 'node:path';
import type { RawLyrics } from '../../src/shared/types.ts';
import { lyricsOf, parseFile, readSylt, type FileMeta } from './tags.ts';
import { repair } from './names.ts';

/** .lrc files come in UTF-8, UTF-16 and, very often, GBK. */
export function decodeText(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2));
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2));
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^\ufeff/, ''); } catch { return new TextDecoder('gb18030').decode(b); }
}
export function formatOf(text: string): RawLyrics['format'] {
  if (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?<tt[\s>]/.test(text)) return 'ttml';
  return /\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]/.test(text) ? 'lrc' : 'plain';
}
const fold = (s: string) => s.normalize('NFC').toLowerCase().trim();

async function sidecar(f: FileMeta): Promise<RawLyrics | null> {
  const dir = path.dirname(f.path), stem = fold(path.basename(f.path, path.extname(f.path)));
  const names = [stem, ...(f.artists[0] ? [fold(`${f.artists[0]} - ${f.title}`), fold(`${f.title} - ${f.artists[0]}`)] : []), fold(f.title)];
  let best: { rank: number; file: string } | undefined;
  for (const [far, d] of [dir, path.join(dir, 'lyrics'), path.join(dir, 'Lyrics'), path.join(dir, '歌词')].entries()) {
    for (const name of await fs.promises.readdir(d).catch(() => [] as string[])) {
      const ext = path.extname(name).toLowerCase(); if (ext !== '.lrc' && ext !== '.ttml') continue;
      const i = names.indexOf(fold(path.basename(name, path.extname(name)))); if (i < 0) continue;
      const rank = i * 10 + (ext === '.ttml' ? 0 : 5) + (far ? 1 : 0); // word-timed TTML before LRC, the exact name first
      if (!best || rank < best.rank) best = { rank, file: path.join(d, name) };
    }
  }
  if (!best) return null;
  const s = await fs.promises.stat(best.file).catch(() => null); if (!s || s.size > 4e6) return null;
  const text = decodeText(await fs.promises.readFile(best.file)).trim();
  return text ? { format: formatOf(text), text, from: '同名文件' } : null;
}
async function embedded(f: FileMeta): Promise<RawLyrics | null> {
  if (!f.lyrics) return null;
  const text = lyricsOf(await parseFile(f.path, { duration: false, skipCovers: true }))?.replace(/\r\n?/g, '\n').trim();
  if (text && formatOf(text) !== 'plain') return { format: formatOf(text), text: repairLines(text), from: '内嵌' };
  const timed = /\.mp3$/i.test(f.path) ? await readSylt(f.path) : null;
  return timed ? { format: 'lrc', text: timed, from: '内嵌' } : text ? { format: 'plain', text: repairLines(text), from: '内嵌' } : null;
}
const repairLines = (t: string) => t.split('\n').map(repair).join('\n');

export async function findLyrics(f: FileMeta): Promise<RawLyrics | null> { return (await sidecar(f).catch(() => null)) ?? (await embedded(f).catch(() => null)); }
