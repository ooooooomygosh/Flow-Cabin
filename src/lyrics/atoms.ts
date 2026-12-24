// Cuts timed words into the pieces the page draws: one per character in Chinese and Japanese, one per word elsewhere. Pure.
import type { LyricWord } from './types.ts';
import { isCJK } from './script.ts';

export interface Atom { text: string; start: number; end: number; /** A space follows. */ space: boolean; /** Must stay on the row of the atom before it. */ glue: boolean }

/** May not begin a row: closing marks, small kana, the long-vowel mark. */
const TAIL = /^[\p{Pe}\p{Pf}、。，．！？：；・…‥～〜ー々ゝゞヽヾぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮ,.!?;:%"'’”)\]}]/u;
/** May not end a row. */
const HEAD = /^[\p{Ps}\p{Pi}“‘]$/u;

/** Characters or whole words, with marks kept beside the letter they belong to. */
export function pieces(text: string): string[] {
  const out: string[] = []; let head = '';
  for (const p of text.match(/\s+|[^\s]/gu) ?? []) {
    const last = out[out.length - 1];
    if (/^\s/.test(p)) { if (last != null && !head) out[out.length - 1] = last.trimEnd() + ' '; continue; }
    if (HEAD.test(p)) { head += p; continue; }
    if (last != null && !head && !last.endsWith(' ') && (TAIL.test(p) || /^\p{M}/u.test(p) || (!isCJK(p) && !isCJK(last[last.length - 1])))) out[out.length - 1] = last + p;
    else { out.push(head + p); head = ''; }
  }
  if (head) { if (out.length) out[out.length - 1] += head; else out.push(head); }
  return out;
}
const weight = (s: string) => Math.max(.5, [...s].reduce((n, c) => n + (isCJK(c) ? 1 : /[\p{L}\p{N}]/u.test(c) ? .5 : 0), 0));

export function atomize(words: LyricWord[]): Atom[] {
  const out: Atom[] = [];
  for (const w of words) {
    const parts = pieces(w.text); if (!parts.length) continue;
    const total = parts.reduce((n, p) => n + weight(p), 0); let at = w.start;
    for (const p of parts) {
      const end = at + ((w.end - w.start) * weight(p)) / total, text = p.trimEnd(), last = out[out.length - 1];
      // A mark timed on its own is sung with the character before it.
      if (last && !last.space && TAIL.test(text) && !/[\p{L}\p{N}]/u.test(text.replace(/^[ー々]/, ''))) { last.text += text; last.end = Math.max(last.end, end); last.space = p !== text; at = end; continue; }
      out.push({ text, start: at, end, space: p !== text, glue: !!last && !last.space && !(isCJK(text[0]) || isCJK(last.text[last.text.length - 1])) || !!last && !last.space && TAIL.test(text) });
      at = end;
    }
    if (/\s$/.test(w.text)) out[out.length - 1].space = true;
  }
  if (out.length) out[out.length - 1].space = false;
  return out;
}

/** Runs that belong together on a row when they fit: phrases between spaces for Chinese and Japanese, the whole line elsewhere. */
export function phrases<T extends { text: string; space: boolean }>(atoms: T[]): T[][] {
  const out: T[][] = [[]];
  for (const [i, a] of atoms.entries()) {
    out[out.length - 1].push(a); const next = atoms[i + 1];
    if (next && a.space && isCJK(a.text[a.text.length - 1]) && isCJK(next.text.replace(/^\p{P}+/u, '')[0] ?? '')) out.push([]);
  }
  return out;
}
