// Finds the words of a song. Exact ids come first, then a strict comparison of title, singer and length:
// showing the wrong song's words is worse than showing none.
import type { LyricCandidate, OnlineSource, RawLyrics, Track } from '../../src/shared/types.ts';
import { ask } from './http.ts';
import type { Fetch } from './http.ts';
import { createLrclib } from './lrclib.ts';
import type { LrclibRecord } from './lrclib.ts';
import { agree, isWordTimed } from './lyric-text.ts';
import { best, score } from './match.ts';
import type { Wanted } from './match.ts';
import { tidy } from './provider.ts';
import type { Provider } from './provider.ts';

const AMLL = 'https://raw.githubusercontent.com/amll-dev/amll-ttml-db/main';

export const wanted = (t: Track): Wanted => tidy({ title: t.title, artist: t.artists.join(' / '), album: t.album, duration: t.duration });
const nativeId = (t: Track) => t.id.slice(t.source.length + 1);

export interface Found {
  lyrics: RawLyrics | null;
  /** false when a source could not be reached, so the answer may improve. */
  sure: boolean;
  trouble?: unknown;
  /** The whole answer, when somebody was still out as this one was given. */
  later?: Promise<Found>;
}
/** How long lines in hand are held back for better timing from elsewhere. */
const PATIENCE = 1800;

export function createLyrics({ fetch, providers, patience = PATIENCE }: { fetch: Fetch; providers: Record<OnlineSource, Provider>; patience?: number }) {
  const lrclib = createLrclib(fetch);

  /** Community-made word timing (CC0), filed under each service's song number. */
  async function amll(source: OnlineSource, id: string): Promise<RawLyrics | null> {
    if (!/^\d{1,20}$/.test(id)) return null;
    const r = await ask(fetch, `${AMLL}/${source === 'qq' ? 'qq' : 'ncm'}-lyrics/${id}.ttml`, { who: 'AMLL' });
    return r.status === 200 && /<tt[\s>]/.test(r.text) ? { format: 'ttml', text: r.text, from: 'AMLL' } : null;
  }
  const numericId = (t: Track): string => (t.source === 'qq' ? String(t.ref?.song ?? '') : nativeId(t));

  /** The same recording at a service, found by name. Searching costs a request, so only the best two are opened. */
  async function matched(source: OnlineSource, want: Wanted): Promise<{ track: Track; lyrics: RawLyrics }[]> {
    const page = await providers[source].search('track', `${want.title} ${want.artist.replace(/ \/ /g, ' ')}`, 0);
    const same = best(want, page.tracks.map((track) => ({ ...wanted(track), track }))).slice(0, 2);
    const found: { track: Track; lyrics: RawLyrics }[] = [];
    for (const { track } of same) {
      const lyrics = await providers[source].lyrics(nativeId(track));
      if (lyrics) found.push({ track, lyrics });
      if (isWordTimed(lyrics) || lyrics?.format === 'instrumental') break;
    }
    return found;
  }

  /**
   * The song's own service is asked first, QQ for a file: word timing from there ends the search. Everyone else is asked at the
   * same time and weighed in the order they are written here. Once there is something to show, they get `patience` and no more.
   */
  async function find(track: Track): Promise<Found> {
    const want = wanted(track), online = track.source === 'qq' || track.source === 'netease' ? track.source : null;
    const known = !!(want.title && want.artist && want.duration);
    const asked: Promise<void>[] = [], got: (RawLyrics | null)[] = [], failed: unknown[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined, hurry!: () => void, weighed = 0;
    const patienceOver = new Promise<false>((r) => { hurry = () => r(false); });
    const from = (work: () => Promise<RawLyrics | null>) => {
      const i = got.push(null) - 1;
      asked.push(Promise.resolve().then(work).then((l) => { got[i] = l; if (l) timer ??= setTimeout(hurry, patience); }, (error: unknown) => { failed[i] = error; }));
    };
    const settles = (l: RawLyrics | null) => !!l && (l.format === 'instrumental' || isWordTimed(l));
    /** True as soon as nobody who is still out could give a better answer. */
    const weigh = async (): Promise<true> => { while (weighed < asked.length) { await asked[weighed]; if (settles(got[weighed++])) break; } return true; };
    /** LRCLIB's own lines come last and only fill a gap, so its "no words" does not count against lines from elsewhere. */
    let filler = -1;
    const found = (whole: boolean): Found => {
      const lines = got.find((l) => l?.format === 'lrc'), trouble = failed.slice(0, weighed).find((e) => e !== undefined);
      return { lyrics: got.find((l, i) => settles(l) && !(lines && i === filler)) ?? lines ?? got.find((l) => l) ?? null, sure: whole && trouble === undefined, trouble };
    };

    try {
      from(online ? () => providers[online].lyrics(nativeId(track)) : async () => (known ? pick(await matched('qq', want)) : null));
      await weigh();
      if (settles(got[0])) return found(true);
      /** The service's own lines are known to be right. Text found by name is compared with them. */
      const own = online && got[0]?.format === 'lrc' ? got[0] : null, fits = (l: RawLyrics) => !own || agree(own.text, l.text);

      if (online) from(() => amll(online, numericId(track)));
      if (known) {
        const records = lrclib.search({ title: want.title, artist: track.artists[0] });
        const library = async (word: boolean) => { const [hit] = best(want, (await records).filter((r) => (r.format === 'yrc') === word)); return hit ? raw(hit) : null; };
        if (!online) {
          const twins = matched('netease', want);
          from(async () => pick(await twins));
          from(async () => { const [hit] = await twins; return hit ? amll('netease', nativeId(hit.track)).catch(() => null) : null; });
        }
        from(async () => { const l = await library(true); return l && fits(l) ? l : null; });
        // A NetEase song often has word timing at QQ only. It is used when its lines agree with NetEase's own.
        if (online === 'netease' && own) from(async () => { const l = pick(await matched('qq', want)); return l && isWordTimed(l) && fits(l) ? l : null; });
        if (!own) { filler = got.length; from(() => library(false)); }
      }
      const all = weigh();
      if (await Promise.race([all, patienceOver])) return found(true);
      return { ...found(false), later: all.then(() => found(true)) };
    } finally { clearTimeout(timer); }
  }

  return {
    find,

    /** Everything that might fit, most likely first, for a person to choose from. */
    async candidates(track: Track, query: string): Promise<LyricCandidate[]> {
      const want = wanted(track), typed = query.trim(), text = typed || `${want.title} ${want.artist.replace(/ \/ /g, ' ')}`;
      const from = async (source: OnlineSource): Promise<LyricCandidate[]> => {
        const page = await providers[source].search('track', text, 0);
        const near = page.tracks.map((t, i) => ({ t, rank: typed ? i : -score(want, wanted(t)).score })).sort((a, b) => a.rank - b.rank).slice(0, 5);
        const all = await Promise.all(near.map(async ({ t }) => {
          const l = await providers[source].lyrics(nativeId(t)).catch(() => null);
          return l && l.format !== 'instrumental' ? tidy<LyricCandidate>({ ...l, ...wanted(t) }) : null;
        }));
        return all.filter((c): c is LyricCandidate => !!c);
      };
      const asked = await Promise.allSettled([from('qq'), from('netease'), lrclib.search({ q: text }).then((r) => r.filter((x) => x.format !== 'instrumental').map((x) => ({ ...raw(x), ...tidy({ title: x.title, artist: x.artist, album: x.album, duration: x.duration }) })))]);
      const list = asked.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
      const [bad] = asked.filter((r) => r.status === 'rejected');
      if (!list.length && bad) throw bad.reason;
      const seen = new Set<string>(), detail = { ttml: 3, qrc: 3, yrc: 3, lrc: 2, plain: 1, instrumental: 0 };
      return list
        .map((c) => ({ c, s: score(want, c).score + detail[c.format] * .02 }))
        .sort((a, b) => b.s - a.s)
        .map((x) => x.c)
        .filter((c) => { const key = `${c.format}|${c.text.replace(/\s+/g, '').slice(0, 400)}`; return !seen.has(key) && !!seen.add(key); })
        .slice(0, 20);
    },
  };
}

const raw = (r: LrclibRecord): RawLyrics => ({ format: r.format, text: r.text, from: r.from });
/** Word timing beats line timing beats plain text, whichever of the matches has it. */
const pick = (found: { lyrics: RawLyrics }[]): RawLyrics | null => {
  const all = found.map((f) => f.lyrics);
  return all.find((l) => isWordTimed(l)) ?? all.find((l) => l.format === 'instrumental') ?? all.find((l) => l.format === 'lrc') ?? all[0] ?? null;
};
