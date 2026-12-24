// What a few letters find among one's own music, and in which order. Pure. Made for twenty thousand songs and an answer within a frame.
import type { Playlist, Track } from '../shared/types.ts';
import { sounds, soundsOf, spelt, type Sounds } from '../library/han.ts';
import { fold, type ShelfItem } from '../library/model.ts';

export type Kind = 'song' | 'album' | 'person' | 'list';
export interface Person { name: string; albums: number; songs: number; cover?: string }
export interface Mine { songs: Track[]; albums: ShelfItem[]; lists: Playlist[]; /** Ids of what the person has a heart on: it stands before its equals. */ hearts?: ReadonlySet<string>; /** Ids of what stands only in a list or with a service: whoever is known from there alone has no page. */ away?: ReadonlySet<string> }
type Of = { song: Track; album: ShelfItem; person: Person; list: Playlist };
export interface Group<K extends Kind = Kind> { kind: K; list: Of[K][]; /** All that were found, also those that are not in the list. */ total: number; /** Nothing here bears the name itself: songs that are only on the record which was found. */ aside?: boolean }

/** One text, however many songs carry it. `rate` belongs to the question number `asked`. */
interface Word { raw: string; text: string; said?: Sounds; asked: number; rate: number }
interface Entry<T> { it: T; name: Word; by: Word[]; /** The record a song is on. */ on?: Word; lift: number }
export interface Index { song: Entry<Track>[]; album: Entry<ShelfItem>[]; person: Entry<Person>[]; list: Entry<Playlist>[] }

const table = new Map<string, Word>();
function word(raw: string): Word { let w = table.get(raw); if (!w) table.set(raw, (w = { raw, text: fold(raw), asked: 0, rate: 0 })); return w; }

/** Built in slices, so that it can be done while nobody waits: every `yield` is a place to pause. */
export function* build(m: Mine): Generator<void, Index> {
  if (table.size > 90_000) table.clear(); let n = 0; const { hearts, away } = m, people = new Map<string, Person>(), out: Index = { song: [], album: [], person: [], list: [] };
  const meet = (names: string[], cover: string | undefined, what: 'albums' | 'songs') => { for (const name of names) { const k = fold(name); if (!k) continue; let p = people.get(k); if (!p) people.set(k, (p = { name, albums: 0, songs: 0, cover })); p[what]++; p.cover ??= cover; } };
  for (const a of m.albums) { out.album.push({ it: a, name: word(a.title), by: a.artists.map(word), lift: a.kept ? .02 : 0 }); if (!away?.has(a.id)) meet(a.artists, a.cover, 'albums'); if (++n % 300 === 0) yield; }
  const twins = new Map<string, Track['source']>(); // the same song from a file and from a service stands there once, the first one wins. Two files are the same only if they say so
  for (const t of m.songs) {
    const twin = `${fold(t.title)}\n${fold(t.artists[0] ?? '')}\n${fold(t.album ?? '')}`; if (++n % 300 === 0) yield; const from = twins.get(twin); if (from && (from !== t.source || (t.artists.length && t.album))) continue; if (!from) twins.set(twin, t.source);
    out.song.push({ it: t, name: word(t.title), by: t.artists.map(word), on: t.album ? word(t.album) : undefined, lift: (hearts?.has(t.id) ? .02 : 0) - (t.playable === false ? .3 : 0) }); if (!away?.has(t.id)) meet(t.artists, t.cover, 'songs');
  }
  for (const p of people.values()) { out.person.push({ it: p, name: word(p.name), by: [], lift: Math.min(.01, p.albums / 1000) }); if (++n % 300 === 0) yield; }
  for (const p of m.lists) out.list.push({ it: p, name: word(p.title), by: [], lift: 0 });
  return out;
}
export function finish(g: Generator<void, Index>): Index { for (;;) { const r = g.next(); if (r.done) return r.value; } }

const typed = (q: string) => /^(?=.*[a-z])[a-z0-9]+$/.test(q);
let asked = 0;
/** 0…1: how well one text answers to the letters. As it is written comes before how it sounds, the beginning before the middle. */
function rateOf(w: Word, q: string, said: boolean): number {
  if (w.asked === asked) return w.rate; w.asked = asked; const t = w.text, i = t.indexOf(q);
  if (i === 0) return (w.rate = t.length === q.length ? 1 : .86 + .08 * (q.length / t.length));
  if (i > 0) return (w.rate = /[a-z0-9]/.test(t[i - 1]) && /[a-z0-9]/.test(q[0]) ? (q.length < 4 ? .2 : .42) : .7); // two or three letters inside a word are there by chance
  if (!said) return (w.rate = 0);
  const s = (w.said ??= sounds(w.text)), at = spelt(s, q); return (w.rate = !at ? 0 : at[0] ? .36 : at[1] === s.length ? .8 : .6);
}
/** What an answer is worth when it is not the name itself: the artist, and the record a song is on. */
const NEAR = .61, FAR = .4;
/** As good as nothing: left out as soon as something answers better. */
const FAINT = .21, SURE = .6;
/** Equal answers: a song first, for that is what one looks for most. */
const FIRST: Record<Kind, number> = { song: .003, album: .002, person: .001, list: 0 };

function rate(all: Entry<unknown>[], kind: Kind, words: string[]): Float64Array {
  const out = new Float64Array(all.length);
  words.forEach((q, k) => {
    asked++; const said = typed(q), year = kind === 'album' && /^(19|20)\d\d$/.test(q) ? Number(q) : 0;
    for (let i = 0; i < all.length; i++) {
      if (k && !out[i]) continue; const e = all[i]; let r = rateOf(e.name, q, said);
      if (r < NEAR) for (const b of e.by) { const x = rateOf(b, q, said) * NEAR; if (x > r) r = x; } if (r < FAR && e.on) { const x = rateOf(e.on, q, said) * FAR; if (x > r) r = x; }
      if (year && r < .3 && (e.it as ShelfItem).year === year) r = .3;
      out[i] = r ? out[i] + r : 0;
    }
  });
  if (words.length < 2) return out;
  asked++; const whole = words.join(' '); for (let i = 0; i < all.length; i++) if (out[i]) out[i] = Math.max((out[i] / words.length) * .95, rateOf(all[i].name, whole, false)); return out;
}
/** The best ones first, equals in the order they had. A typed array sorts numbers many times faster than a list sorts objects. */
function best(all: Entry<unknown>[], rates: Float64Array, most: number): { list: unknown[]; total: number; top: number } {
  let total = 0; for (const r of rates) if (r) total++; const keys = new Float64Array(total); let n = 0;
  for (let i = 0; i < rates.length; i++) if (rates[i]) keys[n++] = Math.round((2 - Math.max(.01, rates[i] + all[i].lift)) * 1e5) * 2 ** 21 + i;
  keys.sort(); const at = (k: number) => k % 2 ** 21; return { list: [...keys.subarray(0, most)].map((k) => all[at(k)].it), total, top: total ? 2 - Math.floor(keys[0] / 2 ** 21) / 1e5 : 0 };
}
/** The groups that have an answer, the one with the best answer first. */
export function seek(index: Index, q: string, most = 60): Group[] {
  const words = fold(q).split(/\s+/).filter(Boolean); if (!words.length) return [];
  const each = (['song', 'album', 'person', 'list'] as const).map((kind) => { const all = index[kind] as Entry<unknown>[]; return { kind, all, rates: rate(all, kind, words) }; });
  if (each.some((e) => e.rates.some((r) => r >= SURE))) for (const { rates } of each) for (let i = 0; i < rates.length; i++) if (rates[i] < FAINT) rates[i] = 0;
  return each.map(({ kind, all, rates }) => ({ kind, ...best(all, rates, most) }))
    .filter((g) => g.total).sort((a, b) => b.top + FIRST[b.kind] - a.top - FIRST[a.kind]).map(({ kind, list, total, top }) => ({ kind, list, total, ...(kind === 'song' && top <= FAR + .02 && { aside: true }) }) as Group);
}

/** What one more service adds to what stands there, so many at most. A song that was refused before is news when it can be heard here. `had`: what stands there, and whether it plays. */
export function news<T extends Pick<Track, 'title' | 'artists' | 'playable'>>(list: T[], had: Map<string, boolean>, most: number): T[] {
  const out: T[] = []; for (const t of list) { if (out.length === most) break; const k = `${fold(t.title)}\n${fold(t.artists[0] ?? '')}`, plays = t.playable !== false, was = had.get(k); if (was || (was === false && !plays)) continue; had.set(k, plays); out.push(t); } return out;
}

/** Which part of a name answered, [from, to) in its letters: 晚风 for wf. null when it was something else than the name. */
export function part(name: string, q: string): [number, number] | null {
  const words = fold(q).split(/\s+/).filter(Boolean); if (!words.length) return null; const plain = fold(name), one = words.length > 1 && plain.includes(words.join(' ')) ? words.join(' ') : words[0];
  if (plain.length === name.length) { const i = plain.indexOf(one); if (i >= 0) return [i, i + one.length]; } // folding may change the length: then nothing is marked, rather than the wrong letters
  if (!typed(one)) return null; const at: number[] = [], chars = [...name]; let n = 0; const said: (readonly string[])[] = [];
  for (const c of chars) { const s = soundsOf(c); if (s.length) { said.push(s); at.push(n); } n += c.length; }
  const hit = spelt(said, one); return hit && [at[hit[0]], at[hit[1] - 1] + 1];
}
