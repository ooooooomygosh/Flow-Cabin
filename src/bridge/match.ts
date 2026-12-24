// Is this public lyric the same recording? "Song (2011 Remaster)", "Song (feat. X)" and full-width
// punctuation all name one song; a live take, another singer or another length does not.

export interface Wanted { title: string; artists: string[]; album?: string; duration?: number }
export interface Found { title: string; artist: string; album?: string; duration?: number; synced?: boolean }

const VERSION = /\b(remaster(?:ed)?|\d{4}\s*remaster|mono|stereo|single|radio|edit|version|deluxe|bonus|explicit|clean|original mix|album version|featuring)\b|重制|单曲版|专辑版/gi;
const DISTINCT: [string, RegExp][] = [['live', /\b(live|concert)\b|现场|演唱会/i], ['instrumental', /\b(instrumental|karaoke|off vocal|inst\.?)\b|伴奏|纯音乐/i], ['acoustic', /\b(acoustic|unplugged)\b|不插电/i], ['remix', /\b(remix|rmx)\b|混音/i], ['cover', /\bcover\b|翻唱|翻自/i]];
const fold = (s: string | undefined) => (s ?? '').normalize('NFKC').toLowerCase().replace(/[’'`]/g, "'").trim();
const bare = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, '');

export function titleParts(raw: string | undefined): { core: string; tags: Set<string> } {
  const text = fold(raw), tags = new Set(DISTINCT.filter(([, re]) => re.test(text)).map(([t]) => t));
  const core = bare(text.replace(/[(\[【「《{][^)\]】」》}]*[)\]】」》}]/g, ' ').replace(/\s[-–—~]\s.*$/, ' ').replace(/\s(?:feat\.?|ft\.?|featuring)\s.*$/, ' ').replace(VERSION, ' '));
  return { core: core || bare(text), tags }; // a title that is all brackets keeps its words
}
const people = (raw: string[]) => new Set(raw.flatMap((a) => fold(a).split(/\s*(?:,|、|&|\/|;|\band\b|\bx\b|\bfeat\.?|\bft\.?|\bwith\b)\s*/i)).map(bare).filter(Boolean));

function titleScore(a: string | undefined, b: string | undefined): number {
  const x = titleParts(a), y = titleParts(b); if (!x.core || !y.core) return 0;
  for (const t of new Set([...x.tags, ...y.tags])) if (x.tags.has(t) !== y.tags.has(t)) return 0;
  return x.core === y.core ? 1 : 0;
}
function artistScore(a: string[], b: string[]): number {
  const x = people(a), y = people(b); if (!x.size || !y.size) return 0;
  const hit = [...x].filter((n) => y.has(n) || [...y].some((m) => m.length > 2 && n.length > 2 && (m.includes(n) || n.includes(m)))).length;
  return hit ? Math.min(1, .7 + (.3 * hit) / Math.max(x.size, y.size)) : 0;
}
const lengthScore = (a?: number, b?: number) => { if (!a || !b) return 0; const d = Math.abs(a - b); return d <= 2 ? 1 : d <= 4 ? .6 : 0; };

/** `sure` means it can be shown without asking: title, singer and length all agree. */
export function match(want: Wanted, got: Found): { score: number; sure: boolean } {
  const title = titleScore(want.title, got.title), artist = artistScore(want.artists, [got.artist]), length = lengthScore(want.duration, got.duration), album = want.album && got.album ? titleScore(want.album, got.album) : .5;
  return { score: title * .45 + artist * .3 + length * .17 + album * .03 + (got.synced ? .05 : 0), sure: title > 0 && artist > 0 && length > 0 };
}
