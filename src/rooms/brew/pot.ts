// What a break is called in the kitchen, how full the jug is, and the cups of the day.
import { dayOf } from '../../days/model.ts';

export type KindId = 'espresso' | 'pour' | 'milk' | 'slow';
export interface Kind { id: KindId; name: string; min: number }
export const MENU: readonly Kind[] = [{ id: 'espresso', name: '浓缩', min: 3 }, { id: 'pour', name: '手冲', min: 5 }, { id: 'milk', name: '奶咖', min: 10 }, { id: 'slow', name: '慢煮', min: 20 }];
/** A break may have been started anywhere and last any time: it is the cup that takes about that long. */
export const kindOf = (minutes: number): Kind => MENU[minutes <= 4 ? 0 : minutes <= 7 ? 1 : minutes <= 14 ? 2 : 3];
export const kindBy = (id: unknown): Kind => MENU.find((k) => k.id === id) ?? MENU[1];

const unit = (x: number) => Math.max(0, Math.min(1, x));
/** 0…1. `from` is what was in the jug already when more time was added: it only ever rises. */
export const fillOf = (from: number, progress: number): number => unit(from) + (1 - unit(from)) * unit(progress);
/** Whole minutes for "five more": what is left, and five on top. */
export const longer = (leftSec: number, more = 5): number => Math.max(more, Math.ceil(leftSec / 60) + more);

/** Coffee that has been standing for this long is poured away. */
export const COLD = 45 * 60_000;
export function readyWords(kind: Kind, ms: number): string { return ms < 6 * 60_000 ? `${kind.name}好了，趁热喝` : ms < 20 * 60_000 ? `${kind.name}不烫了，正好喝` : `${kind.name}放凉了一点`; }

export interface Cup { /** Epoch ms when the break began. */ at: number; kind: KindId; min: number }
/** A break shorter than this was no cup. Seconds. */
export const SIP = 60;
export const pourInto = (cups: Cup[], c: Cup): Cup[] => [...cups.filter((x) => dayOf(x.at) === dayOf(c.at) && x.at !== c.at), c].sort((a, b) => a.at - b.at).slice(-40);
export const cupsOn = (cups: Cup[], now: number): Cup[] => cups.filter((c) => dayOf(c.at) === dayOf(now));
export function reviveCups(d: unknown): Cup[] {
  if (!Array.isArray(d)) return []; const fine = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
  return (d as Partial<Cup>[]).filter((c): c is Cup => !!c && typeof c === 'object' && fine(c.at) && c.at < 9e15 && fine(c.min) && MENU.some((k) => k.id === c.kind)).map((c) => ({ at: c.at, kind: c.kind, min: Math.round(c.min) })).slice(-40);
}

/** What was left of a session when a cup was asked for in the middle of it. */
export interface Rest { min: number; note: string; /** Epoch ms when it was put down. */ at: number }
/** Less than this is not worth coming back for. Minutes. */
const CRUMB = 2;
/** `left`: seconds the plan still had, null when it had no end or was fulfilled. */
export const putDown = (left: number | null, note: string, at: number): Rest | null => { const min = left == null ? 0 : Math.round(left / 60); return min >= CRUMB ? { min, note: note.trim(), at } : null; };
/** It is taken up again the same day or not at all. Until four in the morning it is still the same evening. */
export const stillWaiting = (r: Rest | null | undefined, now: number): Rest | null => (r && dayOf(r.at) === dayOf(now) ? r : null);
export const reviveRest = (d: unknown): Rest | null => { const r = d as Partial<Rest> | null; return r && typeof r === 'object' && typeof r.min === 'number' && r.min >= CRUMB && r.min <= 240 && typeof r.at === 'number' && r.at > 0 ? { min: Math.round(r.min), note: typeof r.note === 'string' ? r.note.slice(0, 80) : '', at: r.at } : null; };
/** The timer knows no session shorter than five minutes, so a small rest is rounded up, and the words say so. */
export const restWords = (r: Rest): string => (r.min < 5 ? '再做 5 分钟收个尾' : `做完剩下的 ${r.min} 分钟`);

/** One minute: six breaths, four seconds in and six out. */
export const BREATHS = 6, IN = 4, OUT = 6;
/** How deep the breath is at this second, 0 empty … 1 full, and whether it goes in or out. null when the minute is over. */
export function breathAt(sec: number): { k: number; way: 'in' | 'out'; n: number } | null {
  const n = Math.floor(sec / (IN + OUT)); if (sec < 0 || n >= BREATHS) return null; const t = sec - n * (IN + OUT), soft = (x: number) => .5 - .5 * Math.cos(Math.PI * unit(x));
  return t < IN ? { k: soft(t / IN), way: 'in', n } : { k: 1 - soft((t - IN) / OUT), way: 'out', n };
}
