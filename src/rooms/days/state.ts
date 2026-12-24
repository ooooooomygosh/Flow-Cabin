// The cabinet: which drawer is open, which side of its card is up, and what the listener wrote on the cards.
import { createStore } from '../../lib/store.ts';
import { persist } from '../../lib/persist.ts';
import { dayAt, firstDay } from '../../days/state.ts';
import { isScene, nav } from '../../app/nav.ts';
import { dayNow } from '../../days/index.tsx';
import { dayOf, isBlank, summary, type Day, type Heard } from '../../days/model.ts';
import { TERMS, daysOf, lived, type Span } from './terms.ts';

export const MOST_WORDS = 60;
export const attic = createStore<{ /** The drawer whose card is held up, 1…24. */ card: number | null; back: boolean; /** The year on the card; null is the latest. */ year: number | null; /** How it came: out of its drawer, or after another one. */ came: 'drawer' | 'next' | 'prev' }>({ card: null, back: false, year: null, came: 'drawer' });
/** One line for each term of each year, "2026-24". */
export const cards = createStore<{ lines: Record<string, string> }>({ lines: {} });

let kept = false;
export function keepCards(): void {
  if (kept) return; kept = true; nav.subscribe((s, p) => { if (s.view !== p.view && isScene(s.view) && s.view !== 'days') attic.set({ card: null, back: false, year: null }); }); // a look into the diary leaves the card where it is, another room puts it away
 
  persist(cards, 'postcards', (s) => ({ lines: s.lines }), (d) => ({ lines: Object.fromEntries(Object.entries(d.lines && typeof d.lines === 'object' ? d.lines : {}).filter(([k, v]) => /^\d{4}-\d\d?$/.test(k) && typeof v === 'string' && v).map(([k, v]) => [k, v.slice(0, MOST_WORDS)])) }));
}
export const lineKey = (s: Span) => `${s.year}-${s.no}`;
export function writeLine(s: Span, text: string): void { const t = text.replace(/\s*\n\s*/g, ' ').trim().slice(0, MOST_WORDS), k = lineKey(s); cards.set((c) => { const lines = { ...c.lines }; if (t) lines[k] = t; else delete lines[k]; return { lines }; }); }

const was = (key: string): boolean => { const d = dayAt(key); return !isBlank(d) || !!d.note; };
/** What lies in each of the 24 drawers: the years in which that term was lived here. Empty drawers have none. */
/** Nothing has been heard, done or written here yet. */
export const untouched = (now = Date.now()): boolean => !firstDay(now) && isBlank(dayNow(now));
export function drawers(now = Date.now()): Span[][] { if (untouched(now)) return TERMS.map(() => []); const today = dayOf(now), first = firstDay(now); return TERMS.map((t) => lived(t.no, today, first, was)); }

export interface Told { albums: Heard[]; heard: number; focus: number; /** The month in the diary that has most of these days. */ month: string }
export function told(s: Span, now = Date.now()): Told {
  const today = dayOf(now), days: Day[] = daysOf(s).filter((k) => k <= today).map((k) => (k === today ? dayNow(now) : dayAt(k))), full = days.filter((d) => !isBlank(d) || d.note), t = summary(full), n = new Map<string, number>(); for (const d of full) n.set(d.key.slice(0, 7), (n.get(d.key.slice(0, 7)) ?? 0) + 1);
  return { albums: t.albums.slice(0, 3), heard: t.heard, focus: t.focus, month: [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? (s.to < today ? s.from : today).slice(0, 7) };
}
