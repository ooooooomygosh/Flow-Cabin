// LRCLIB (https://lrclib.net), a free public lyrics library. Some records also time every word.
import type { LyricCandidate } from '../../src/shared/types.ts';
import { ask, createQueue } from './http.ts';
import type { Fetch } from './http.ts';
import { arr, num, obj, str } from './json.ts';
import { tidy } from './provider.ts';

const HEADERS = { Accept: 'application/json', 'User-Agent': 'FlowCabin/4.0 (https://github.com/ooooooomygosh/Flow-Cabin)' };
const FROM = 'LRCLIB';

/** A YAML scalar as LRCLIB writes it: bare, 'single' or "double" quoted. */
function scalar(v: string): string {
  if (v.startsWith("'")) return v.slice(1, v.lastIndexOf("'")).replace(/''/g, "'");
  if (v.startsWith('"')) try { return JSON.parse(v.slice(0, v.lastIndexOf('"') + 1)) as string; } catch { return ''; }
  return v;
}
interface Unit { text: string; start: number; end: number }

/** Reads the `lines:` part of a lyricsfile and writes it as YRC, a word-timed form the page already knows. */
export function wordsToYrc(file: string): string | null {
  const lines: (Unit & { words: Unit[] })[] = [];
  /** Depth of a line's dash. Anything deeper is one of its words. */
  let inside = false, depth = -1;
  for (const row of file.split(/\r?\n/)) {
    if (/^[^\s-]/.test(row)) { inside = row.startsWith('lines:'); continue; }
    const m = inside ? /^(\s*)(- )?(text|start_ms|end_ms):\s?(.*)$/.exec(row) : null;
    if (!m) continue;
    const [, pad, dash, key, value] = m;
    if (depth < 0) depth = pad.length;
    const word = pad.length > (dash ? depth : depth + 2);
    if (dash) { if (word) lines.at(-1)?.words.push({ text: '', start: -1, end: -1 }); else lines.push({ text: '', start: -1, end: -1, words: [] }); }
    const unit = word ? lines.at(-1)?.words.at(-1) : lines.at(-1);
    if (!unit) continue;
    if (key === 'text') unit.text = scalar(value); else unit[key === 'start_ms' ? 'start' : 'end'] = num(value);
  }
  const timed = lines.filter((l) => l.start >= 0 && l.words.length && l.words.every((w) => w.start >= 0));
  if (timed.length < 3 || timed.length < lines.filter((l) => l.text).length / 2) return null;
  return timed.map((l, i) => {
    const next = timed[i + 1]?.start ?? Infinity, lineEnd = Math.max(l.end, l.words[l.words.length - 1].start);
    const parts = l.words.map((w, j) => {
      const last = j === l.words.length - 1;
      // The last word may carry no end of its own; give it at least a moment, never into the next line.
      const end = w.end > w.start ? w.end : last ? Math.min(Math.max(lineEnd, w.start + 250), Math.max(next, w.start + 60)) : l.words[j + 1].start;
      return `(${w.start},${Math.max(0, end - w.start)},0)${w.text}`;
    });
    const end = Math.min(Math.max(lineEnd, l.words[l.words.length - 1].start + 250), Math.max(next, l.start + 60));
    return `[${l.start},${end - l.start}]${parts.join('')}`;
  }).join('\n');
}

export interface LrclibRecord extends LyricCandidate { id: number; synced: boolean }

export function mapRecord(raw: unknown): LrclibRecord | null {
  const r = obj(raw), title = str(r.trackName) || str(r.name);
  if (!title) return null;
  const base = { id: num(r.id), title, artist: str(r.artistName), album: str(r.albumName) || undefined, duration: num(r.duration) || undefined, from: FROM };
  if (r.instrumental === true) return tidy<LrclibRecord>({ ...base, format: 'instrumental', text: '', synced: false });
  const yrc = typeof r.lyricsfile === 'string' && r.hasWordSync !== false ? wordsToYrc(r.lyricsfile) : null;
  if (yrc) return tidy<LrclibRecord>({ ...base, format: 'yrc', text: yrc, synced: true });
  const lrc = str(r.syncedLyrics), plain = str(r.plainLyrics);
  return lrc ? tidy<LrclibRecord>({ ...base, format: 'lrc', text: lrc, synced: true }) : plain ? tidy<LrclibRecord>({ ...base, format: 'plain', text: plain, synced: false }) : null;
}

export function createLrclib(fetch: Fetch) {
  const queue = createQueue(250);
  const get = (path: string, params: Record<string, string>) => queue(() => ask(fetch, `https://lrclib.net/api/${path}?${new URLSearchParams(params)}`, { who: FROM, headers: HEADERS }));
  return {
    /** Up to twenty records, unsorted. */
    async search(q: { title: string; artist: string } | { q: string }): Promise<LrclibRecord[]> {
      const params: Record<string, string> = 'q' in q ? { q: q.q } : { track_name: q.title, artist_name: q.artist };
      const r = await get('search', params);
      let list: unknown;
      try { list = JSON.parse(r.text); } catch { list = []; }
      return arr(list).map(mapRecord).filter((x): x is LrclibRecord => !!x);
    },
  };
}
