// How the name of a song is set when it stands large on the wall. Pure.
import { isCJK } from './script.ts';

/** 「晚安（深夜现场）」 is one name and one remark: the remark is written small. */
export function part(title: string): [name: string, remark: string] {
  const m = /^(.*\S)\s*[（(【[]([^（）()【】[\]]+)[）)】\]]\s*$/u.exec(title.trim()); if (m) return [m[1], m[2].trim()];
  const d = /^(.{2,}?)\s+[-–—]\s+((?:live|remaster|acoustic|demo|remix|instrumental|\d{4}|现场|伴奏|纯音乐|重制).*)$/iu.exec(title.trim()); return d ? [d[1], d[2].trim()] : [title.trim() || '未命名', ''];
}
/** Width of a text in em, roughly: a Chinese character is one, a letter about half. */
export const ems = (s: string): number => [...s].reduce((n, c) => n + (isCJK(c) || /[\u3000-\u303f\uff00-\uffef]/.test(c) ? 1 : /[MW@&]/.test(c) ? .95 : /[A-Zmw]/.test(c) ? .8 : /[ilj.,'’!|]/.test(c) ? .32 : c === ' ' ? .28 : .58), 0);
/** Size of the name beside the size of a sung line: short names are large, long ones keep to two or three rows. */
export function sizeOf(name: string): number {
  const w = ems(name); return Math.round(Math.max(.72, Math.min(1.56, w <= 13 ? 14 / Math.max(w, 1) : Math.min(1.02, 24 / w))) * 100) / 100;
}
/** The end of a name that has to stay on one line with what follows it: the last word, or the last two characters. */
export function tailOf(name: string): number {
  const a = [...name], last = /[^\s]{1,12}$/.exec(name)?.[0] ?? '', latin = last && ![...last].some(isCJK) && name.length - last.length > 0 && /\s/.test(name[name.length - last.length - 1]); return latin ? name.length - last.length : a.slice(0, -2).join('').length;
}
/** At most this many em of a name, never half a word. */
export function shorten(name: string, max: number): string {
  if (ems(name) <= max) return name; let s = ''; for (const c of name) { if (ems(s + c) > max - 1) break; s += c; }
  const cut = s.replace(/[\s/,，、·\-–—]*\S*$/u, ''); return `${(![...s.slice(-1)].some(isCJK) && ems(cut) > max / 2 ? cut : s).trim()}…`;
}
const SMALL = /^[的地得了着过吗呢吧啊们里上下中]$/u;
/** The same name with its words held together (U+2060), so that a narrow wall breaks 写给 / 晚风的信 and not 写给晚 / 风的信. A small word stays with the one before it,
 *  and single signs in a row stay together: mostly they are a word the browser does not know. The last sign never stands on a row of its own. */
export function whole(name: string): string {
  if (!isCJK(name) || typeof Intl.Segmenter !== 'function') return name; let out = '', run = 0, lone = false; // how many signs hang together already, 0: a new row may begin here
  for (const { segment: w, index } of new Intl.Segmenter('zh', { granularity: 'word' }).segment(name)) {
    const a = [...w], small = SMALL.test(w); if (!isCJK(w) || a.length > 5) { out += w; run = 0; continue; }
    const last = index + w.length === name.length, on = (run > 0 && (small || (a.length === 1 && lone && run < 3))) || (last && a.length === 1 && isCJK(name[index - 1] ?? '')); out += (on ? '\u2060' : '') + a.join('\u2060'); run = small ? 0 : on ? run + a.length : a.length; lone = a.length === 1;
  }
  return out;
}
