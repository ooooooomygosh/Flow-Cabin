// Turns raw lyric text of any supported format into clean, ordered lines. Pure: no DOM, no stores.
import type { RawLyrics } from '../shared/types.ts';
import type { LyricLine, LyricWord, Lyrics } from './types.ts';
import { hasHangul, hasKana, isCJK, isLatin, isRomaji } from './script.ts';

export interface Hints { duration?: number; title?: string; artists?: string[] }
/** null: there is nothing to show. */
export type Parsed = Lyrics | 'instrumental' | null;

/** A line on its way through the pipeline. `end` is NaN until something tells us. An empty text marks silence. */
interface Draft extends LyricLine { credit?: boolean }

export function parseLyrics(raw: RawLyrics, hints: Hints = {}): Parsed {
  if (raw.format === 'instrumental') return 'instrumental';
  const text = raw.text ?? '', format = sniff(text);
  if (!text.trim()) return null;
  const doc = read(text, format);
  if (doc.lines.length && format !== 'plain' && untimed(doc.lines)) return plain(doc.lines.map((l) => l.text), raw.from, hints);
  if (!doc.lines.length) return format === 'plain' ? plain(text.split(/\r\n|\r|\n/), raw.from, hints) : null;
  return finish(doc, raw, hints);
}

/** The label that came with the text is often wrong, so the text decides. */
export function sniff(text: string): RawLyrics['format'] {
  const s = text.slice(0, 200000);
  if (/<tt[\s>]/i.test(s)) return 'ttml';
  if (/<QrcInfos|LyricContent\s*=/i.test(s)) return 'qrc';
  if (/^\s*\[\d+,\d+\]\s*\(\d+,\d+,\d+\)/m.test(s)) return 'yrc';
  if (/^\s*\[\d+,\d+\].*\(\d+,\d+\)/m.test(s)) return 'qrc';
  if (/^\s*\[\d{1,3}:\d{1,2}(?:[:.]\d{1,6})?\]/m.test(s)) return 'lrc';
  return 'plain';
}

/** Files saved by older Chinese players are GBK, a few are UTF-16. */
export function decodeFile(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('gb18030').decode(bytes); }
}

// ───────────────────────────────────────────────────────────── text helpers

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s: string) => !s.includes('&') ? s : s.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(amp|lt|gt|quot|apos|nbsp));/gi, (_m, d: string, h: string, n: string) => {
  if (n) return ENTITY[n.toLowerCase()];
  const c = d ? +d : parseInt(h, 16); return c > 0 && c <= 0x10ffff ? String.fromCodePoint(c) : '';
});
/** Invisible characters out, every kind of blank to one plain space. */
const squash = (s: string) => s.replace(/[\u200b\u2060\ufeff\u0000-\u0008]/g, '').replace(/[\s\u00a0\u3000]+/g, ' ');
const tidy = (s: string) => squash(decode(s)).trim();
const norm = (s: string) => s.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');
const round = (n: number) => Math.round(n * 1000) / 1000;

// ───────────────────────────────────────────────────────────── readers

interface Doc { lines: Draft[]; credits: string[] }
const read = (text: string, format: RawLyrics['format']): Doc => format === 'ttml' ? readTtml(text) : { lines: format === 'lrc' ? readLrc(text) : format === 'yrc' ? readYrc(text) : format === 'qrc' ? readQrc(text) : [], credits: [] };

const seconds = (m: string, s: string, f?: string) => +m * 60 + +s + (f ? +f / 10 ** f.length : 0);
const LEAD = /^(?:\[\d{1,3}:\d{1,2}(?:[:.]\d{1,6})?\]\s*)+/;
const STAMP = /[[<](\d{1,3}):(\d{1,2})(?:[:.](\d{1,6}))?[\]>]/g;

function readLrc(text: string): Draft[] {
  let offset = 0; const rows: { at: number; body: string; loose?: string[] }[] = []; let loose = 0, last: number[] = [];
  for (const raw of text.replace(/^\ufeff/, '').split(/\r\n|\r|\n/)) {
    const line = raw.trim(); if (!line) continue;
    const lead = LEAD.exec(line);
    if (!lead) {
      const tag = /^\[([a-z#_]+)\s*:(.*)\]$/i.exec(line);
      if (tag) { if (tag[1].toLowerCase() === 'offset') offset = (parseFloat(tag[2]) || 0) / 1000; continue; }
      // Some files put the translation on its own line without a stamp.
      if (last.length) { loose++; for (const i of last) (rows[i].loose ??= []).push(line); }
      continue;
    }
    let at = [...lead[0].matchAll(STAMP)].map((m) => seconds(m[1], m[2], m[3])), body = line.slice(lead[0].length);
    // [line][word]字[word]字: here the second leading stamp belongs to the first word.
    if (at.length > 1 && /\[\d{1,3}:\d{1,2}(?:[:.]\d{1,6})?\]/.test(body)) { body = line.slice(line.indexOf(']') + 1); at = at.slice(0, 1); }
    last = at.map((t) => rows.push({ at: t, body }) - 1);
  }
  const stamped = rows.filter((r) => r.body.trim()).length, out: Draft[] = [];
  for (const r of rows) {
    out.push(lrcLine(r.at, r.body));
    if (r.loose && loose >= stamped * .4) for (const l of r.loose) out.push({ start: r.at, end: NaN, text: tidy(l) });
  }
  for (const l of out) shift(l, -offset);
  if (untimed(out)) return out;
  return pairDuplicates(out.sort((a, b) => a.start - b.start));
}

function lrcLine(at: number, body: string): Draft {
  const marks = [...body.matchAll(STAMP)];
  if (!marks.length) return { start: at, end: NaN, text: tidy(body) };
  const words: LyricWord[] = [], first = body.slice(0, marks[0].index);
  const base = seconds(marks[0][1], marks[0][2], marks[0][3]);
  // A chorus stamped several times carries the word times of its first turn: move them.
  const move = first.trim() || Math.abs(base - at) < 8 ? 0 : at - base;
  if (first.trim()) words.push({ text: first, start: at, end: base });
  for (const [i, m] of marks.entries()) {
    const start = seconds(m[1], m[2], m[3]) + move, next = marks[i + 1], t = body.slice(m.index + m[0].length, next?.index);
    if (!t && !next) continue;
    words.push({ text: t, start, end: next ? seconds(next[1], next[2], next[3]) + move : NaN });
  }
  const tail = marks[marks.length - 1], closed = !body.slice(tail.index + tail[0].length).trim();
  return { start: at, end: closed ? seconds(tail[1], tail[2], tail[3]) + move : NaN, text: '', words };
}

function shift(l: Draft, by: number): void {
  if (!by) return;
  l.start = Math.max(0, l.start + by); l.end += by;
  for (const w of [...(l.words ?? []), ...(l.backing?.words ?? [])]) { w.start = Math.max(0, w.start + by); w.end += by; }
}

/** Lines sharing one stamp are the same line in other languages. The first is what is sung. */
function pairDuplicates(rows: Draft[]): Draft[] {
  const out: Draft[] = [];
  for (let i = 0; i < rows.length;) {
    let j = i + 1; while (j < rows.length && rows[j].start - rows[i].start < .005) j++;
    const same = rows.slice(i, j); i = j;
    const full = same.filter((l) => l.text || l.words?.some((w) => w.text.trim()));
    if (!full.length) { out.push(same[0]); continue; }
    const main = full.find((l) => l.words) ?? full[0], rest = full.filter((l) => l !== main);
    const sung = main.text || main.words!.map((w) => w.text).join('');
    // Credit lines often share 00:00. They are separate lines, not translations of each other.
    if (rest.length && (isCredit(sung) || rest.some((l) => isCredit(l.text)))) { out.push(...full); continue; }
    for (const l of rest) {
      const t = l.text || tidy(l.words!.map((w) => w.text).join(''));
      if (!t || t === '//' || norm(t) === norm(sung)) continue;
      const roman = isLatin(t) && !isLatin(sung) && (rest.length > 1 && rest.some((o) => o !== l && !isLatin(o.text)) || hasKana(sung) && isRomaji(t));
      if (roman && !main.roman) main.roman = t; else if (!main.translation) main.translation = t;
    }
    out.push(main);
  }
  return out;
}

function readYrc(text: string): Draft[] {
  const out: Draft[] = [];
  for (const raw of text.split(/\r\n|\r|\n/)) {
    const line = raw.trim(); if (!line) continue;
    if (line[0] === '{') {
      try {
        const j = JSON.parse(line) as { t?: number; c?: { tx?: string }[] };
        const t = tidy((j.c ?? []).map((c) => c.tx ?? '').join('')); if (t) out.push({ start: (j.t ?? 0) / 1000, end: NaN, text: t, credit: true });
      } catch { /* a broken credit line is no loss */ }
      continue;
    }
    const m = /^\[(\d+),(\d+)\](.*)$/.exec(line); if (!m) continue;
    const words = [...m[3].matchAll(/\((\d+),(\d+),-?\d+\)(.*?)(?=\(\d+,\d+,-?\d+\)|$)/g)].map((w) => word(w[3], +w[1], +w[2]));
    out.push({ start: +m[1] / 1000, end: (+m[1] + +m[2]) / 1000, text: words.length ? '' : tidy(m[3]), words: words.length ? words : undefined });
  }
  return out;
}

function readQrc(text: string): Draft[] {
  const wrapped = /LyricContent\s*=\s*"([\s\S]*?)"\s*(?:\/>|[a-zA-Z_]+\s*=)/.exec(text); const out: Draft[] = [];
  for (const raw of (wrapped ? decode(wrapped[1]) : text).split(/\r\n|\r|\n/)) {
    const m = /^\s*\[(\d+),(\d+)\](.*)$/.exec(raw); if (!m) continue;
    const words = [...m[3].matchAll(/(.*?)\((\d+),(\d+)\)/g)].map((w) => word(w[1], +w[2], +w[3]));
    out.push({ start: +m[1] / 1000, end: (+m[1] + +m[2]) / 1000, text: words.length ? '' : tidy(m[3]), words: words.length ? words : undefined });
  }
  return out;
}
const word = (text: string, at: number, len: number): LyricWord => ({ text, start: at / 1000, end: (at + len) / 1000 });

// ───────────────────────────────────────────────────────────── TTML

interface Node { tag: string; at: Record<string, string>; kids: (Node | string)[] }
const local = (n: string) => n.slice(n.indexOf(':') + 1).toLowerCase();

/** Just enough XML for lyric files: elements, attributes, text, entities, CDATA. */
export function readXml(src: string): Node {
  const root: Node = { tag: '', at: {}, kids: [] }, path = [root];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<[?!][^>]*>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  for (const m of src.matchAll(re)) {
    const top = path[path.length - 1];
    if (m[1] != null) top.kids.push(m[1]);
    else if (m[6] != null) top.kids.push(decode(m[6]));
    else if (m[3]) {
      const n: Node = { tag: local(m[3]), at: {}, kids: [] };
      for (const a of m[4].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) n.at[local(a[1])] = decode(a[2] ?? a[3]);
      top.kids.push(n); if (!m[5]) path.push(n);
    } else if (m[2]) { const t = local(m[2]); for (let i = path.length - 1; i > 0; i--) if (path[i].tag === t) { path.length = i; break; } }
  }
  return root;
}
const find = (n: Node, tag: string, out: Node[] = []): Node[] => { for (const k of n.kids) if (typeof k !== 'string') { if (k.tag === tag) out.push(k); find(k, tag, out); } return out; };

/** `12.5`, `1:02.5`, `00:01:02.500` and the offset form `12.5s`, `900ms`, `1.5m`. */
export function clockTime(s: string | undefined): number {
  if (!s) return NaN;
  const unit = /^([\d.]+)(h|ms|m|s)$/.exec(s.trim());
  if (unit) return +unit[1] * { h: 3600, m: 60, s: 1, ms: .001 }[unit[2] as 'h' | 'm' | 's' | 'ms'];
  const p = s.trim().replace(',', '.').split(':').map(Number);
  return p.length > 3 || p.some(Number.isNaN) ? NaN : p.reduce((a, b) => a * 60 + b, 0);
}

interface Piece { text: string; start: number; end: number }
interface Gathered { pieces: Piece[]; translations: { lang: string; text: string }[]; roman?: string; backing?: Gathered }
const blankLayout = (s: string) => /\n/.test(s) && !s.trim();

function gather(n: Node, g: Gathered = { pieces: [], translations: [] }): Gathered {
  for (const k of n.kids) {
    if (typeof k === 'string') { if (!blankLayout(k)) g.pieces.push({ text: k, start: NaN, end: NaN }); continue; }
    if (k.tag === 'br') { g.pieces.push({ text: ' ', start: NaN, end: NaN }); continue; }
    const role = k.at.role ?? '';
    if (role === 'x-bg') { g.backing = gather(k, g.backing); continue; }
    if (role === 'x-translation') { g.translations.push({ lang: k.at.lang ?? '', text: flat(k) }); continue; }
    if (role === 'x-roman' || role === 'x-romanization') { g.roman = flat(k); continue; }
    if (/^text/i.test(k.at.ruby ?? '')) continue; // the reading above the characters
    const start = clockTime(k.at.begin), end = clockTime(k.at.end), inner = find(k, 'span').some((s) => s.at.begin);
    if (Number.isNaN(start) || inner) gather(k, g); else g.pieces.push({ text: flat(k, true), start, end });
  }
  return g;
}
/** Text of a node without its backing vocals and readings. */
function flat(n: Node, keepEdges = false): string {
  let s = '';
  for (const k of n.kids) if (typeof k === 'string') { if (!blankLayout(k)) s += k; } else if (k.at.role !== 'x-bg' && !/^text/i.test(k.at.ruby ?? '')) s += flat(k, true);
  return keepEdges ? squash(s) : squash(s).trim();
}
/** Loose text between timed spans joins the word before it. */
function toWords(p: Piece[]): LyricWord[] | undefined {
  if (!p.some((x) => !Number.isNaN(x.start))) return undefined;
  const out: LyricWord[] = []; let lead = '';
  for (const x of p) if (Number.isNaN(x.start)) { if (out.length) out[out.length - 1].text += x.text; else lead += x.text; } else { out.push({ ...x, text: lead + x.text }); lead = ''; }
  return out;
}

function readTtml(src: string): Doc {
  const root = readXml(src), kinds = new Map(find(root, 'agent').map((a) => [a.at.id, a.at.type]));
  const extra = (tag: string) => { const all = find(root, tag); const best = bestLang(all.map((t) => ({ lang: t.at.lang ?? '', node: t }))); return new Map(best ? find(best.node, 'text').map((t) => [t.at.for, flat(t)]) : []); };
  const translations = extra('translation'), romans = extra('transliteration');
  const lines: Draft[] = []; let lead: string | undefined;
  for (const p of find(root, 'p')) {
    const g = gather(p), words = toWords(g.pieces), agent = p.at.agent, key = p.at.key;
    if (agent && lead == null && kinds.get(agent) !== 'group') lead = agent;
    const starts = [clockTime(p.at.begin), ...(words ?? []).map((w) => w.start)].filter((x) => !Number.isNaN(x)); if (!starts.length) continue;
    const back = g.backing, backWords = back && toWords(back.pieces), backText = back && tidy(back.pieces.map((x) => x.text).join(''));
    lines.push({
      start: Math.min(...starts), end: words ? Math.max(...words.map((w) => w.end || 0)) : clockTime(p.at.end), text: words ? '' : tidy(g.pieces.map((x) => x.text).join('')), words,
      translation: (bestLang(g.translations)?.text ?? translations.get(key)) || undefined, roman: (g.roman ?? romans.get(key)) || undefined,
      other: agent && agent !== lead && kinds.get(agent) !== 'group' ? true : undefined, backing: backText ? { text: backText, words: backWords } : undefined,
    });
  }
  const writers = find(root, 'songwriter').map((n) => flat(n)).filter(Boolean);
  return { lines, credits: writers.length ? [`词曲：${writers.join(' / ')}`] : [] };
}
const bestLang = <T extends { lang: string }>(a: T[]): T | undefined => a.find((x) => /^zh(?:-hans|-cn|$)/i.test(x.lang)) ?? a.find((x) => /^zh/i.test(x.lang)) ?? a[0];

// ───────────────────────────────────────────────────────────── cleaning

const CRAFT = /制作|製作|监制|監製|监棚|录音|錄音|混音|缩混|混缩|母带|母帶|吉他|贝斯|貝斯|贝司|鼓|键盘|鍵盤|钢琴|鋼琴|弦乐|弦樂|管乐|提琴|二胡|古筝|古箏|琵琶|笛|箫|簫|萨克斯|小号|长号|圆号|口琴|打击乐|和声|和聲|和音|合声|配唱|配音|演唱|原唱|翻唱|主唱|歌手|人声|出品|发行|發行|策划|策劃|统筹|統籌|企划|企劃|封面|设计|設計|音效|录音室|工作室|工程|版权|版權|推广|宣传|宣发|营销|后期|文案|监唱|助理|编程|编写|采样|乐手|乐队|演奏|指挥|经纪|总监|艺人|厂牌|公司|鸣谢|校对|翻译|时间轴|专辑|歌名|曲名/;
const ROLE = /^(?:(?:作|填|原|中文|英文|日文|韩文|粤语|rap)?[词詞](?:作者)?|(?:作|谱|譜|原|作?[词詞])?作?曲(?:作者)?|(?:重新|改)?[编編]曲?(?:者|师|師)?|[编編][写寫程]|歌|唱|唄|op|sp|isrc|music|words?|vocals?)$/i;
const LATIN = /\b(?:lyric\w*|compos\w+|writ(?:ten|ers?)|songwriters?|arrang\w+|produc\w+|mix(?:ed|ing|er)?|master(?:ed|ing)?|record(?:ed|ing)|engineer\w*|vocals?|guitars?|bass|drums?|piano|keyboards?|strings|percussion|synth\w*|program\w*|publish\w+|label|studio|copyright|artist|title|album|a&r|director|distribut\w+)\b/i;
const BY = /^(?:lyrics?|words|music|written|composed|produced|arranged|mixed|mastered|performed|recorded|published|engineered)(?:\s*(?:&|and|,|\/)\s*(?:lyrics?|music|written|composed|produced|arranged|mixed|mastered))*\s+by\b/i;
const NOTICE = /未经.{0,14}(?:许可|授权|允许|同意)|不得(?:翻唱|转载|复制)|著作权|版权所有|歌词贡献|LRC\s*(?:by|制作)|音乐享有|歌词翻译由|翻译由.{0,12}提供|大模型/i;
/** Words of the trade that nobody sings. A drum, a piano or a company turn up in songs as well. */
const TRADE = /[作填编編谱譜][词詞曲写寫]|制作|製作|监制|監製|混音|母[带帶]|[录錄]音|出品|[发發]行|版[权權]|统筹|統籌|企[划劃]|\b(?:lyric|compos|writ|arrang|produc|engineer|recorded|master|publish)/i;
/** `For the record: …`, `Vocal: come in`: a sentence in front of the colon, or small letters where a name should be. */
const SPOKEN = /\b(?:i|you|your|we|my|me|our|us|he|she|his|her|they|is|are|am|was|it|this|that|the)\b/i, SMALL = /^\p{Ll}\S*\s+\p{Ll}/u;
export function isCredit(s: string): boolean {
  const t = s.trim(); if (!t) return false;
  if (NOTICE.test(t) || BY.test(t) || /^(?:作[词詞曲]|[编編]曲|填词|词曲)\s+\S/.test(t)) return true;
  const m = /^([^:：]{1,40})[:：]/.exec(t); if (!m) return false;
  const key = m[1].replace(/[（(【[].*?[)）】\]]/g, '').trim(); if (/[,，。！!？?]/.test(key)) return false;
  if (!isCJK(key) && !TRADE.test(key) && (SPOKEN.test(key) || SMALL.test(t.slice(m[0].length).trim()))) return false;
  if (key.split(/\s*[/／、&＆+和与與]\s*|\s+/).filter(Boolean).every((k) => ROLE.test(k))) return true;
  return isCJK(key) ? [...key].filter(isCJK).length <= 12 && CRAFT.test(key) : LATIN.test(key);
}
const SILENT = /^[[(（【]?\s*(?:(?:此歌曲为|本歌曲为|此歌曲為|这是一首|此音乐为)?没?有?(?:填词的?)?[纯純]音[乐樂](?:[\s,，。、~～]*[请請](?:您|你)?(?:欣赏|欣賞))?|instrumental(?:\s+(?:track|music))?)\s*[。.!！~]?\s*[\])）】]?$/i;
const NOTHING = /^(?:该歌曲|此歌曲|当前歌曲|本歌曲)?\s*(?:暂无|暂时没有|没有|還沒有|还没有)\s*(?:歌词|歌詞)/;
const SECTION = /^[[(【]\s*(?:verse|chorus|bridge|intro|outro|hook|pre-?chorus|post-?chorus|refrain|interlude|instrumental|break|主歌|副歌|间奏|前奏|尾奏)[^\])】]*[\])】]$/i;

/** Every line on the same stamp: the file has the words but no times. */
const untimed = (l: Draft[]) => { const full = l.filter((x) => x.text || x.words); return full.length > (full[0]?.start ? 3 : 1) && !full.some((x) => x.words) && new Set(full.map((x) => x.start)).size < 2; };

function isTitle(text: string, next: string | undefined, h: Hints): boolean {
  const a = norm(text); if (!a) return false;
  const t = h.title ? norm(h.title) : '';
  if (t && a === t) return !!next && isCredit(next);
  if (!/\s[-–—]\s|－/.test(text)) return false;
  return !!next && isCredit(next) || !!t && (a.startsWith(t) || (h.artists ?? []).some((x) => norm(x) && a.startsWith(norm(x)) && a.includes(t)));
}

/** Take writers, players and notices out of the head and the tail. */
function splitCredits<T extends { text: string; credit?: boolean; start?: number }>(lines: T[], h: Hints): { body: T[]; credits: string[] } {
  const drop = new Set<T>(); let plain = 0, filled = lines.filter((l) => l.text);
  for (const [i, l] of filled.entries()) {
    if (l.credit || isCredit(l.text)) { drop.add(l); plain = 0; } else if (i < 2 && isTitle(l.text, filled[i + 1]?.text, h)) drop.add(l);
    else if (++plain > 1 || i > 40) break;
  }
  filled = filled.filter((l) => !drop.has(l));
  // The last lines may be sung even with such a word in front of a colon. Credits come in numbers, in quick succession, long after the voice, or name a trade.
  const at = filled.findLastIndex((l) => !l.credit && !isCredit(l.text)), tail = filled.slice(at + 1), when = (i: number) => tail.at(i)?.start ?? NaN;
  if (tail.length > 2 || tail.some((l) => l.credit || TRADE.test(l.text) || NOTICE.test(l.text)) || (tail.length > 1 && when(-1) - when(0) <= 1) || when(0) - (filled[at]?.start ?? NaN) > 10) for (const l of tail) drop.add(l);
  for (const l of filled) if (NOTICE.test(l.text)) drop.add(l);
  const body = lines.filter((l) => !drop.has(l));
  if (!body.some((l) => l.text)) return { body: lines, credits: [] };
  return { body, credits: [...drop].map((l) => l.text).filter((t) => isCredit(t) && !NOTICE.test(t)) };
}

function plain(rows: string[], from: string, h: Hints): Parsed {
  const all = rows.map((r) => tidy(r)).filter((t) => !/^\[[a-z#_]+\s*:.*\]$/i.test(t)).map((text) => ({ text: SECTION.test(text) && !SILENT.test(text) ? '' : text }));
  const { body, credits } = splitCredits(all, h), full = body.filter((l) => l.text);
  if (!full.length || NOTHING.test(full[0].text)) return null;
  if (full.length <= 3 && full.some((l) => SILENT.test(l.text))) return 'instrumental';
  const lines: LyricLine[] = [];
  for (const l of body) if (l.text || (lines.length && lines[lines.length - 1].text)) lines.push({ start: 0, end: 0, text: l.text });
  while (lines.length && !lines[lines.length - 1].text) lines.pop();
  return { kind: 'plain', lines, from, credits: credits.length ? credits : undefined };
}

// ───────────────────────────────────────────────────────────── words

const letters = (s: string) => /^[\p{L}\p{M}\p{N}'’]+[,.!?;:]*$/u.test(s) && isLatin(s);
/** Files without a single space between their words need them back. */
function lostSpaces(lines: Draft[]): boolean {
  let run = 0;
  for (const l of lines) { const w = l.words; if (!w) continue; if (w.some((x) => /\s/.test(x.text))) return false; if (w.filter((x) => letters(x.text)).length > 2) run++; }
  return run > 1;
}

/** Order, spaces and lengths of one line's words. A trailing space stays on the word before it. */
function fixWords(src: LyricWord[], end: number, respace: boolean): LyricWord[] {
  const out: LyricWord[] = [];
  for (const w of src) {
    const t = squash(decode(w.text)), last = out[out.length - 1];
    if (!t.trim()) { if (t && last && !last.text.endsWith(' ')) last.text += ' '; continue; }
    if (t[0] === ' ' && last && !last.text.endsWith(' ')) last.text += ' ';
    if (respace && last && !last.text.endsWith(' ') && letters(last.text) && isLatin(t) && /^[\p{L}\p{N}]/u.test(t)) last.text += ' ';
    out.push({ text: t.trimStart(), start: w.start, end: w.end });
  }
  if (!out.length) return out;
  out[out.length - 1].text = out[out.length - 1].text.trimEnd();
  for (let i = 1; i < out.length; i++) if (!(out[i].start >= out[i - 1].start)) out[i].start = out[i - 1].start;
  for (let i = 0; i < out.length;) { // words stamped with the same moment share the time up to the next one
    let j = i + 1; while (j < out.length && out[j].start - out[i].start < .02) j++;
    const n = j - i, stop = j < out.length ? out[j].start : Math.max(end || 0, out[j - 1].end || 0);
    if (n > 1) { const from = out[i].start, step = Math.max(.03, Math.min(.18, ((stop > from ? stop : from + .18 * n) - from) / n)); for (let k = 0; k < n; k++) { out[i + k].start = from + step * k; out[i + k].end = k < n - 1 ? from + step * (k + 1) : Math.max(out[i + k].end || 0, from + step * n); } }
    i = j;
  }
  for (const [i, w] of out.entries()) {
    const next = out[i + 1]?.start;
    if (!(w.end > w.start + .02)) w.end = next != null ? Math.max(next, w.start + .03) : end > w.start + .02 ? end : w.start + .3;
    if (next != null && w.end > next) w.end = Math.max(next, w.start + .01);
    w.start = round(w.start); w.end = round(w.end);
  }
  return out;
}
const joined = (w: LyricWord[]) => w.map((x) => x.text).join('').trim();

const OPEN = '(（[【〔〈《', CLOSE = ')）]】〕〉》';
/** `(ooh)` → `ooh`, only when one pair wraps the whole text. */
function unwrap(s: string): string | null {
  const k = OPEN.indexOf(s[0]); if (k < 0 || k > 3 || s[s.length - 1] !== CLOSE[k]) return null;
  const inner = s.slice(1, -1); return inner.trim() && !inner.includes(OPEN[k]) && !inner.includes(CLOSE[k]) ? inner.trim() : null;
}
function unwrapWords(w: LyricWord[] | undefined): LyricWord[] | undefined {
  if (!w?.length) return w;
  const out = w.map((x) => ({ ...x })); out[0].text = out[0].text.trimStart().slice(1); const l = out[out.length - 1]; l.text = l.text.trimEnd().slice(0, -1);
  return out.filter((x) => x.text.trim());
}

// ───────────────────────────────────────────────────────────── two singers

const SINGER = new Set(['男', '女', '合', '合唱', '男女', '男女合', '全', '全体', '齐', '齐唱', '童声', 'male', 'female', 'all', 'both', 'duet', 'a', 'b', 'c']), TOGETHER = /^(?:合|合唱|男女|男女合|全|全体|齐|齐唱|all|both|duet)$/i;
function markOf(text: string, artists: Set<string>): { name: string; cut: number } | null {
  const m = /^\s*[（(【[]?\s*([^\s:：()（）【】[\]][^:：()（）【】[\]]{0,30}?)\s*[)）】\]]?\s*[:：]\s*/.exec(text) ?? /^\s*[（(【[]\s*(男|女|合|合唱|男女|男女合|全|童声)\s*[)）】\]]\s*/.exec(text);
  if (!m) return null;
  const parts = m[1].split(/\s*[/／、&＆+]\s*/).map((p) => p.trim().toLowerCase()).filter(Boolean);
  if (!parts.length || !parts.every((p) => SINGER.has(p) || artists.has(norm(p)))) return null;
  return { name: parts.length > 1 ? '合' : parts[0], cut: m[0].length };
}
/** 男： 女： 合： and artist names in front of a line say who sings from here on. The marks become sides. */
function singers(lines: Draft[], h: Hints): Draft[] {
  const names = new Set((h.artists ?? []).map(norm).filter(Boolean)), marks = lines.map((l) => markOf(l.text, names)), kinds = new Set(marks.flatMap((m) => (m ? [m.name] : [])));
  if (!kinds.size || (kinds.size === 1 && /^[abc]$/.test([...kinds][0]))) return lines;
  const sided = lines.some((l) => l.other); let first: string | null = null, other = false; const out: Draft[] = [];
  for (const [i, l] of lines.entries()) {
    const m = marks[i];
    if (m) {
      if (!TOGETHER.test(m.name)) first ??= m.name;
      other = !TOGETHER.test(m.name) && m.name !== first;
      l.text = l.text.slice(m.cut); let cut = m.cut;
      if (l.words) { for (const w of l.words) { const n = Math.min(cut, w.text.length); w.text = w.text.slice(n); cut -= n; } l.words = l.words.filter((w) => w.text.trim()); if (l.words.length) l.start = Math.max(l.start, l.words[0].start); }
      if (l.translation) { const t = /^\s*[^\s:：]{1,16}\s*[:：]\s*/.exec(l.translation); if (t && markOf(l.translation, names)) l.translation = l.translation.slice(t[0].length); }
      if (!l.text) continue;
    }
    if (other && !sided && l.text) l.other = true;
    out.push(l);
  }
  return out;
}

// ───────────────────────────────────────────────────────────── the pipeline

/** Rough singing time, used where nothing says when a line ends. */
export function singing(text: string): number {
  const cjk = [...text].filter((c) => isCJK(c) || hasHangul(c)).length, latin = (text.match(/[\p{L}\p{N}'’]+/gu) ?? []).filter((w) => !isCJK(w) && !hasHangul(w)).length;
  return Math.max(5, Math.min(14, (cjk + latin * 1.5) * .55 + 2.5));
}

function finish(doc: Doc, raw: RawLyrics, h: Hints): Parsed {
  const respace = lostSpaces(doc.lines);
  let lines = doc.lines;
  for (const l of lines) {
    if (l.words) { l.words = fixWords(l.words, l.end, respace); l.text = joined(l.words); if (l.words.length) l.start = l.words[0].start; else l.words = undefined; }
    if (l.backing) { const w = l.backing.words && fixWords(l.backing.words, NaN, respace); let text = w?.length ? joined(w) : l.backing.text; const bare = unwrap(text); l.backing = { text: bare ?? text, words: bare ? unwrapWords(w) : w }; if (!l.backing.words?.length) delete l.backing.words; }
    if (!l.text && l.backing) { l.text = l.backing.text; l.words = l.backing.words; l.backing = undefined; }
    if (SECTION.test(l.text) && !SILENT.test(l.text)) { l.text = ''; l.words = undefined; }
  }
  lines.sort((a, b) => a.start - b.start);
  const cut = splitCredits(lines, h); lines = cut.body; const credits = [...doc.credits, ...cut.credits];
  const full = lines.filter((l) => l.text); if (!full.length || (full.length < 3 && NOTHING.test(full[0].text))) return null;
  if (full.length <= 3 && full.some((l) => SILENT.test(l.text))) return 'instrumental';

  lines = singers(lines, h);
  lines = foldBacking(lines);
  lines = fixEnds(lines, h.duration);
  if (raw.translation) attach(lines, raw.translation, 'translation', h);
  if (raw.roman) attach(lines, raw.roman, 'roman', h);
  for (const l of lines) { for (const k of ['translation', 'roman'] as const) { const t = l[k] && tidy(l[k]); if (!t || /^\/+$/.test(t) || norm(t) === norm(l.text)) delete l[k]; else l[k] = t; } delete l.credit; if (!l.words) delete l.words; if (!l.other) delete l.other; if (!l.backing) delete l.backing; }
  const timed = lines.filter((l) => l.words && (l.words.length > 1 || [...l.text].length < 5)).length;
  const kind = timed >= lines.length * .3 ? 'word' : 'line';
  if (kind === 'line') for (const l of lines) delete l.words;
  return { kind, lines, from: raw.from, credits: credits.length ? credits : undefined };
}

/** With word times, a bracketed line sung over the line before it is that line's backing vocal. */
function foldBacking(lines: Draft[]): Draft[] {
  const out: Draft[] = [];
  for (const l of lines) {
    const prev = out[out.length - 1], bare = l.words && l.text ? unwrap(l.text) : null;
    if (bare && prev?.words && prev.text && !prev.backing && !unwrap(prev.text) && l.start < prev.words[prev.words.length - 1].end + .3) { prev.backing = { text: bare, words: unwrapWords(l.words) }; if (l.translation && !prev.translation) prev.translation = l.translation; continue; }
    out.push(l);
  }
  return out;
}

function fixEnds(rows: Draft[], duration = 0): Draft[] {
  const lines: Draft[] = [];
  for (const l of rows) { // an empty stamp ends the line before it
    if (l.text) lines.push(l); else { const p = lines[lines.length - 1]; if (p && Number.isNaN(p.end) && l.start > p.start) { p.end = l.start; const w = p.words?.at(-1); if (w) w.end = Math.max(w.start + .1, Math.min(l.start, w.start + 3)); } }
  }
  for (const [i, l] of lines.entries()) {
    const next = lines[i + 1], guess = l.start + singing(l.text);
    if (l.words) {
      const last = l.words[l.words.length - 1], span = l.end - l.start;
      if (Number.isNaN(l.end)) { // the last word was left open: give it the pace of the others
        const pace = l.words.length > 1 ? (last.start - l.words[0].start) / (l.words.length - 1) : .5;
        last.end = Math.min(next && next.start > last.start ? next.start : Infinity, last.start + Math.max(.35, Math.min(2, pace * 1.6)));
      }
      l.end = last.end;
      if (next && l.end > next.start) { // a small overlap is sloppy timing, a long one is two voices
        const over = l.end - next.start, len = (next.words ? next.words[next.words.length - 1].end : next.end) - next.start;
        if ((over <= .1 || over <= len * .1) && next.start > last.start) { last.end = l.end = next.start; }
      }
      const back = l.backing?.words; if (back?.length) { l.start = Math.min(l.start, back[0].start); l.end = Math.max(l.end, back[back.length - 1].end); }
      if (!(l.end > l.start)) l.end = l.start + Math.max(.3, span || 0);
    } else {
      if (!(l.end > l.start)) { l.end = next ? next.start : duration > l.start ? Math.min(duration, guess) : guess; if (next && l.end - guess >= 7) l.end = guess; }
      if (next && l.end > next.start && l.end - next.start <= .3) l.end = next.start;
      if (!(l.end > l.start)) l.end = l.start + .3;
    }
    l.start = round(l.start); l.end = round(l.end);
  }
  return lines;
}

/** Separate translation or romanisation track, matched by time and, when that fails, by order. */
function attach(lines: Draft[], text: string, key: 'translation' | 'roman', h: Hints): void {
  const format = sniff(text); let rows: { start: number; text: string; credit?: boolean }[];
  if (format === 'plain') rows = text.split(/\r\n|\r|\n/).map((t) => ({ start: NaN, text: tidy(t) }));
  else rows = read(text, format).lines.map((l) => ({ start: l.words?.length ? Math.min(l.start, l.words[0].start) : l.start, text: l.text || (l.words ? tidy(l.words.map((w) => decode(w.text)).join('')) : ''), credit: l.credit }));
  rows = splitCredits(rows.filter((r) => r.text), h).body.filter((r) => r.text && !(isCredit(r.text) && !lines.some((l) => isCredit(l.text))));
  if (!rows.length) return;
  const real = rows.filter((r) => !/^\/+$/.test(r.text));
  if (format === 'plain') { if (rows.length === lines.length) lines.forEach((l, i) => { l[key] ??= rows[i].text; }); return; }
  const best = new Map<Draft, { d: number; text: string }>(); let missed = 0;
  for (const r of real) {
    let hit: Draft | undefined, d = Infinity; for (const l of lines) { const x = Math.abs(l.start - r.start); if (x < d) { d = x; hit = l; } }
    if (!hit || d > .9) { missed++; continue; }
    const had = best.get(hit); if (!had || d < had.d) best.set(hit, { d, text: r.text }); else missed++;
  }
  if (missed > real.length * .4 && rows.length === lines.length) { lines.forEach((l, i) => { l[key] ??= rows[i].text; }); return; }
  for (const [l, b] of best) l[key] ??= b.text;
}
