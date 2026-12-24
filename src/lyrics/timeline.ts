// When each line lights up, when it lets go, and which one the page is held at. Pure.
import type { LyricLine, Lyrics } from './types.ts';

/** Silence this long gets the three breathing dots. */
export const GAP = 7;
/** A line stays through shorter silences: letting go and coming back would only flicker. */
const HOLD = 3;
const OVERLAP = .12;

/** Rows that are no lines: a silence, the names after the last line, the title above the first. */
export const SILENCE = -1, NAMES = -2, TITLE = -3;
export interface Row { /** Index into the lines, or one of the above. */ line: number; on: number; off: number }

/** `title`: the name of the song stands above the first line and has the page until that one begins. */
export function timeline(data: Lyrics, title = false): Row[] {
  const { lines, kind } = data, rows: Row[] = []; let quiet = 0;
  for (const [i, l] of lines.entries()) {
    const prev = lines[i - 1], before = prev ? rows[rows.length - 1].on + .3 : 0;
    // The move starts a little before the voice, so the line has arrived when it is sung.
    const lead = kind === 'word' ? Math.min(.5, Math.max(.16, l.start - (prev?.end ?? 0))) : .22;
    const on = Math.max(0, Math.min(l.start, Math.max(before, l.start - lead)));
    if (l.start - quiet >= GAP) {
      const from = prev ? quiet + .4 : 0;
      if (prev) { const p = rows[rows.length - 1]; p.off = Math.min(p.off, from); }
      rows.push({ line: -1, on: from, off: on });
    } else if (prev && l.start - quiet < HOLD) { const p = rows[rows.length - 1]; if (quiet - l.start <= OVERLAP) p.off = on; }
    rows.push({ line: i, on, off: l.end + (kind === 'word' ? .15 : 0) });
    quiet = Math.max(quiet, l.end);
  }
  const last = rows[rows.length - 1]; if (last && kind === 'word') last.off += 2;
  // A broken end time must not hold the page for longer than two more lines.
  for (let i = 0; i < rows.length; i++) { const cap = rows[i + 3]; if (cap) rows[i].off = Math.min(rows[i].off, cap.on); }
  if (title) rows.unshift({ line: TITLE, on: -Infinity, off: rows.find((r) => r.line >= 0)?.on ?? Infinity });
  return rows;
}

export interface Moment { /** Row the page is held at. */ focus: number; lit: number[]; /** Nothing changes before this time. */ until: number; since: number }
export function momentAt(rows: Row[], t: number): Moment {
  const lit: number[] = []; let last = 0, until = Infinity, since = -Infinity;
  for (const [i, r] of rows.entries()) {
    for (const x of [r.on, r.off]) if (x > t) until = Math.min(until, x); else since = Math.max(since, x);
    if (r.on <= t) { last = i; if (t < r.off) lit.push(i); }
    if (r.on > t + 60) break;
  }
  return { focus: lit[0] ?? last, lit, until, since };
}

/** Index of the line being sung, -1 in a gap. `until` is when to look again. */
export function lineAt(lines: LyricLine[], t: number): { index: number; until: number } {
  let lo = 0, hi = lines.length - 1, at = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (lines[m].start <= t) { at = m; lo = m + 1; } else hi = m - 1; }
  const next = lines[at + 1]?.start ?? Infinity;
  if (at < 0) return { index: -1, until: next };
  const end = holdEnd(lines, at);
  return t < end ? { index: at, until: Math.min(end, next) } : { index: -1, until: next };
}
/** Short silences belong to the line before them. */
function holdEnd(lines: LyricLine[], i: number): number {
  const end = lines[i].end, next = lines[i + 1]?.start;
  return next == null ? end + 1.2 : next - end < HOLD ? Math.max(end, next) : end + 1.2;
}
