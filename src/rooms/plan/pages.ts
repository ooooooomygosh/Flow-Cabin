// A long list on the sheet turns like pages: wherever it comes to rest, whole rows show, never half a line of writing.
import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react';

/** Room for the list, eight rows. From `LOW` on the line below it reaches down to the pens in their cup. */
const TALL = 420, LOW = 372;
/** Height of a row of one line. */
const ROW = 52;
interface Span { top: number; low: number }
const spans = (list: HTMLElement): Span[] => ([...list.children] as HTMLElement[]).map((r) => ({ top: r.offsetTop, low: r.offsetTop + r.offsetHeight }));
/** The first row to show so that the one that ends at `low` is the last on the sheet. */
const opening = (rows: Span[], low: number, tall: number): number => rows.find((r) => low - r.top <= tall + 1)?.top ?? 0;

/** Brings a row onto the sheet if it is not wholly there. */
export function reveal(row: HTMLElement | null | undefined, behavior: ScrollBehavior = 'auto'): void {
  const list = row?.closest<HTMLElement>('.pl-list'); if (!row || !list) return; const top = row.offsetTop, low = top + row.offsetHeight;
  if (top < list.scrollTop - 1) list.scrollTo({ top, behavior }); else if (low > list.scrollTop + list.clientHeight + 1) list.scrollTo({ top: opening(spans(list), low, list.clientHeight), behavior });
}

export function usePages(ref: RefObject<HTMLUListElement | null>, on: unknown[]) {
  const [out, setOut] = useState({ above: 0, below: 0 }), [low, setLow] = useState(false);
  const rest = useCallback(() => {
    const list = ref.current; if (!list) return; const rows = spans(list), top = list.scrollTop, low = top + list.clientHeight, seen = rows.filter((r) => r.low <= low + 1), below = rows.length - seen.length, above = rows.filter((r) => r.top < top - 1).length;
    list.classList.remove('on'); list.style.setProperty('--pl-cut', `${below ? Math.max(0, low - (seen.at(-1)?.low ?? low)) : 0}px`); setOut((o) => (o.above === above && o.below === below ? o : { above, below }));
  }, [ref]);
  // The first page is as tall as its rows; blank paper after the last one lets the last page begin with a whole row too.
  useLayoutEffect(() => {
    const list = ref.current!, rows = spans(list), end = rows.at(-1)?.low ?? 0, tall = rows.reduce((h, r) => (r.low <= TALL ? r.low : h), 0) || TALL;
    setLow(Math.min(end, tall) > LOW); list.style.maxHeight = `${tall}px`; list.style.setProperty('--tail', `${end > tall ? tall - (end - opening(rows, end, tall)) : 0}px`); rest();
    list.addEventListener('scrollend', rest); return () => list.removeEventListener('scrollend', rest);
  }, on); // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = useCallback(() => ref.current?.classList.add('on'), [ref]);
  const turn = useCallback(() => {
    const list = ref.current!, rows = spans(list), low = list.scrollTop + list.clientHeight, next = rows.find((r) => r.low > low + 1), end = rows.at(-1)!.low;
    list.scrollTo({ top: next ? Math.min(next.top, opening(rows, end, list.clientHeight)) : 0, behavior: 'smooth' });
  }, [ref]);
  return { ...out, low, onScroll, turn };
}

/** When a day is longer than the paper, what is done makes room for what is not: true when the ticked rows should be put away.
 *  `rows` are the heights of those on the sheet, `put` those of the ones already away; a height never seen counts as one line. */
export const crowded = (rows: number[], put: (number | undefined)[]): boolean => rows.reduce((a, b) => a + b, 0) + put.reduce<number>((a, b) => a + (b ?? ROW), 0) > TALL + 1;
/** Knows whether the ticked ones have to go, and lets the rest move up instead of jumping. */
export function useFold(ref: RefObject<HTMLUListElement | null>, done: string[], on: unknown[]): boolean {
  const [tight, setTight] = useState(false), tall = useRef(new Map<string, number>()), at = useRef(new Map<string, number>()), was = useRef(false);
  useLayoutEffect(() => {
    const rows = [...ref.current!.children] as HTMLElement[], ids = rows.map((r) => r.dataset.id!); rows.forEach((r, i) => tall.current.set(ids[i], r.offsetHeight)); const away = done.filter((id) => !ids.includes(id));
    setTight(crowded(rows.map((r) => r.offsetHeight), away.map((id) => tall.current.get(id)))); const moved = was.current !== away.length > 0 || [...at.current.keys()].some((id) => away.includes(id)), now = new Map(rows.map((r, i) => [ids[i], r.offsetTop]));
    if (moved) rows.forEach((r, i) => { const from = at.current.get(ids[i]), d = from == null ? 0 : from - r.offsetTop; if (d) r.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.22, .8, .24, 1)' }); }); at.current = now; was.current = away.length > 0;
  }, on); // eslint-disable-line react-hooks/exhaustive-deps
  return tight;
}
