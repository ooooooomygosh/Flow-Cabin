// Small clean-ups on lyric text, shared by every source. Real parsing happens in the page.
import type { RawLyrics } from '../../src/shared/types.ts';

const PLACEHOLDER = /纯音乐[，,\s]*请(?:您)?欣赏|没有填词的纯音乐|此歌曲为没有填词/;
const NOTHING = /^(?:暂无歌词|暂时没有歌词|该歌曲暂无歌词|本歌曲暂无歌词|no lyrics)/i;

/** NetEase opens lyrics with JSON lines naming the writers; the page has no use for them. */
export const dropCredits = (text: string): string => text.split('\n').filter((l) => !/^\s*\{"t":/.test(l)).join('\n').trim();

const STAMP = /\[\d{1,3}:\d{1,2}(?:[.:]\d{1,6})?\]/;
/** The sung words alone, one line each. */
export const words = (text: string): string[] => text.split('\n')
  .filter((l) => !/^\s*\[[a-z]+:.*\]\s*$/i.test(l))
  .map((l) => l.replace(/\[\d+(?:[:,.]\d+)*\]|\(\d+,\d+(?:,\d+)?\)|<\d+(?:[:,.]\d+)*>/g, '').trim())
  .filter(Boolean);

export const isInstrumental = (text: string): boolean => { const w = words(text); return w.length <= 6 && w.some((l) => PLACEHOLDER.test(l)); };
export const isEmpty = (text: string): boolean => { const w = words(text); return !w.length || (w.length <= 2 && w.some((l) => NOTHING.test(l))); };
export const isTimed = (text: string): boolean => STAMP.test(text);
export const isWordTimed = (l: RawLyrics | null | undefined): boolean => !!l && (l.format === 'qrc' || l.format === 'yrc' || l.format === 'ttml');

const clock = (ms: number) => `[${String(Math.floor(ms / 60000)).padStart(2, '0')}:${(ms % 60000 / 1000).toFixed(2).padStart(5, '0')}]`;
/** Word-timed text → LRC. Translations and romanisation are shown by line, so one simple form is enough. */
export function toLrc(text: string): string | undefined {
  const out = text.split('\n').flatMap((l) => {
    const line = /^\[(\d+),\d+\](.*)$/.exec(l.trim());
    const [head, body] = line ? [clock(Number(line[1])), line[2].replace(/\(\d+,\d+(?:,\d+)?\)/g, '')] : [STAMP.exec(l)?.[0] ?? '', l.replace(/\[\d[^\]]*\]/g, '')];
    const say = body.replace(/\s+/g, ' ').trim();
    // QQ marks lines without a translation with two slashes.
    return head && say && say !== '//' ? [`${head}${say}`] : [];
  });
  return out.length ? out.join('\n') : undefined;
}

interface Timed { at: number; text: string }
function timed(text: string): Timed[] {
  return text.split('\n').flatMap((l) => {
    const ms = /^\s*\[(\d+),\d+\]/.exec(l), lrc = /^\s*\[(\d{1,3}):(\d{1,2}(?:\.\d+)?)\]/.exec(l);
    const at = ms ? Number(ms[1]) / 1000 : lrc ? Number(lrc[1]) * 60 + Number(lrc[2]) : -1;
    const say = words(l)[0]?.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') ?? '';
    return at >= 0 && say ? [{ at, text: say }] : [];
  });
}
/**
 * Do two timed texts belong to the same recording? Most lines of the shorter one must appear in the other
 * within a second of the same moment. Guards against a different master or edit with the same name and length.
 */
export function agree(a: string, b: string): boolean {
  const x = timed(a), y = timed(b);
  const [few, many] = x.length <= y.length ? [x, y] : [y, x];
  if (few.length < 4) return false;
  const hits = few.filter((l) => many.some((m) => Math.abs(m.at - l.at) <= 1 && (m.text === l.text || (l.text.length > 3 && m.text.length > 3 && (m.text.includes(l.text) || l.text.includes(m.text)))))).length;
  return hits / few.length >= .6;
}
