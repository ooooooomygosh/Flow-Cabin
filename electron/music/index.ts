// Online music for the main process: accounts, search, albums, sound and words from QQ Music and NetEase.
import { join } from 'node:path';
import type { Session } from 'electron';
import type { Account, Album, Bridge, LyricCandidate, OnlineSource, Playlist, RawLyrics, SearchKind, SearchPage, Track } from '../../src/shared/types.ts';
import { SOURCES, createAccounts } from './accounts.ts';
import type { Vault } from './accounts.ts';
import { DAY, MINUTE, createCache } from './cache.ts';
import type { Remember } from './cache.ts';
import { cookieHeader, parseCookies, signedIn } from './cookies.ts';
import { MusicError, asMusicError, fail } from './errors.ts';
import type { Fetch } from './http.ts';
import { findUrl, followLink, readLink } from './links.ts';
import type { Link } from './links.ts';
import { PARTITION, clearLogin, openLogin, readCookies } from './login.ts';
import { createLyrics } from './lyrics.ts';
import type { Found } from './lyrics.ts';
import { isWordTimed } from './lyric-text.ts';
import { createNetease } from './netease.ts';
import { readId } from './provider.ts';
import type { AccountState, Provider } from './provider.ts';
import { LIKED, createQQ } from './qq.ts';
import { createStream } from './stream.ts';

export { MusicError, describeError } from './errors.ts';
export { isCoverUrl } from './policy.ts';

export interface MusicContext {
  userData: string;
  partitionSession(name: string): Session;
  localLyrics(trackId: string): Promise<RawLyrics | null>;
  mediaUrl(track: Track): string | null;
}
/** Everything that touches the outside world, replaceable in tests. */
export interface MusicDeps {
  fetch?: Fetch;
  /** Short links are followed by hand, which Electron's own fetch cannot do. */
  plainFetch?: Fetch;
  vault?: Vault;
  openLogin?: (source: OnlineSource) => Promise<string>;
  clearLogin?: (source: OnlineSource) => Promise<void>;
  readCookies?: (source: OnlineSource) => Promise<string>;
  allowed?: (url: string) => boolean;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
  gap?: number;
  /** How long lines in hand wait for better timing from elsewhere. */
  patience?: number;
}
export interface Music {
  api: Omit<Bridge['music'], 'sources'>;
  handleStream(req: Request): Promise<Response>;
}

const QUERY_MAX = 200;
const plain = (a: Album): Album => { const { tracks: _t, about: _a, ...rest } = a; return rest; };

export function createMusic(ctx: MusicContext, deps: MusicDeps = {}): Music {
  const now = deps.now ?? Date.now;
  const session = (s: OnlineSource) => ctx.partitionSession(PARTITION[s]);
  const signIn = deps.openLogin ?? ((s) => openLogin(s, session(s)));
  const signOut = deps.clearLogin ?? ((s) => clearLogin(s, session(s)));
  const browserCookies = deps.readCookies ?? ((s) => readCookies(s, session(s)));

  // A private in-memory session: it follows the system proxy and keeps no cookies of its own.
  let net: Fetch | undefined;
  const fetch: Fetch = deps.fetch ?? ((url, init) => (net ??= (() => { const s = ctx.partitionSession('cabin-music'); return (u: string, i?: RequestInit) => s.fetch(u, i); })())(url, init));

  const cache = createCache(join(ctx.userData, 'music-cache'), now);
  const accounts = createAccounts({ userData: ctx.userData, vault: deps.vault, fromBrowser: browserCookies });
  const providers: Record<OnlineSource, Provider> = {
    qq: createQQ({ fetch, cookie: () => accounts.cookie('qq'), now, wait: deps.wait, gap: deps.gap }),
    netease: createNetease({ fetch, cookie: () => accounts.cookie('netease'), uid: async () => (await accounts.profile('netease')).uid ?? (await check('netease')).uid, state: () => ask('netease'), now }),
  };
  // Lyrics look songs up through the same remembered searches as the page does.
  const remembered = Object.fromEntries(SOURCES.map((s) => [s, { ...providers[s], search: (kind, query, page) => find(s, kind, query, page) } satisfies Provider])) as Record<OnlineSource, Provider>;
  const words = createLyrics({ fetch, providers: remembered, patience: deps.patience });
  const stream = createStream({ fetch, providers, allowed: deps.allowed, now });

  // ---- accounts ----------------------------------------------------------------------------------------------------
  const ask = (s: OnlineSource): Promise<AccountState> => cache.remember({ group: `account-${s}`, key: '', ttl: 10 * MINUTE }, () => providers[s].account());

  /** What the service says about the saved sign-in. Without an answer the saved name is trusted. */
  async function check(s: OnlineSource): Promise<Account & { uid?: string }> {
    const cookie = await accounts.cookie(s), saved = await accounts.profile(s);
    const shown = (p: typeof saved | { uid?: string; name?: string; avatar?: string; vip?: boolean }) => ({ ...(p.uid ? { uid: p.uid } : {}), ...(p.name ? { name: p.name } : {}), ...(p.avatar ? { avatar: p.avatar } : {}), ...(p.vip !== undefined ? { vip: p.vip } : {}) });
    if (!cookie) return { source: s, signedIn: false, ...(saved.known ? { expired: true, ...(saved.name ? { name: saved.name } : {}) } : {}) };
    let state: AccountState;
    try { state = await ask(s); } catch { return { source: s, signedIn: true, ...shown(saved) }; }
    if (state.state === 'expired') return { source: s, signedIn: false, expired: true, ...(saved.name ? { name: saved.name } : {}) };
    const profile = { ...state.profile, vip: state.profile.vip ?? saved.vip };
    const fresh = state.renewed ? cookieHeader({ ...parseCookies(cookie), ...parseCookies(state.renewed) }) : cookie;
    // Signing out while the question was on its way must not bring the account back.
    if ((fresh !== cookie || profile.uid !== saved.uid || profile.name !== saved.name || profile.avatar !== saved.avatar || profile.vip !== saved.vip) && await accounts.cookie(s) === cookie) await accounts.save(s, fresh, profile);
    return { source: s, signedIn: true, ...shown(profile) };
  }
  const account = async (s: OnlineSource): Promise<Account> => { const { uid: _uid, ...a } = await check(s); return a; };

  /** Search results, albums and links look different to another account. */
  async function reset(s: OnlineSource) {
    stream.forget(s);
    for (const group of ['account', 'search', 'album', 'playlist', 'mine']) await cache.clear(`${group}-${s}`);
  }
  const entering = new Map<OnlineSource, Promise<Account>>();
  async function enter(s: OnlineSource): Promise<Account> {
    // The sign-in window may still remember the person from last time.
    const kept = await browserCookies(s).catch(() => '');
    if (signedIn[s](kept)) {
      const before = await accounts.cookie(s), saved = await accounts.profile(s);
      await accounts.save(s, kept, before ? { uid: saved.uid, name: saved.name, avatar: saved.avatar, vip: saved.vip } : {});
      await reset(s);
      const a = await account(s);
      if (a.signedIn) return a;
      await signOut(s);
    }
    const cookie = await signIn(s);
    if (!signedIn[s](cookie)) return account(s);
    await accounts.save(s, cookie, {});
    await reset(s);
    return account(s);
  }

  /** A sign-in that stopped working half way shows up in the account list at once, not ten minutes later. */
  async function watched<T>(s: OnlineSource, work: () => Promise<T>): Promise<T> {
    try { return await work(); } catch (error) {
      if (asMusicError(error).code === 'login' && await accounts.cookie(s)) await cache.clear(`account-${s}`);
      throw error;
    }
  }

  // ---- finding -----------------------------------------------------------------------------------------------------
  const find: (s: OnlineSource, kind: SearchKind, query: string, page: number) => ReturnType<Provider['search']> = (s, kind, query, page) =>
    cache.remember({ group: `search-${s}`, key: JSON.stringify([kind, page, query.toLowerCase()]), ttl: (r) => (r.partial ? MINUTE : 10 * MINUTE) }, () => providers[s].search(kind, query, page));

  const album = (s: OnlineSource, id: string): Promise<Album> => cache.remember({
    group: `album-${s}`, key: id, disk: true, stale: true,
    // What is allowed to play depends on where the listener is, so dimmed songs are asked about again soon.
    ttl: (a) => (a.tracks?.some((t) => t.playable === false) ? 10 * MINUTE : DAY),
  }, () => providers[s].album(id));
  const playlist = (s: OnlineSource, id: string): Promise<Playlist> =>
    cache.remember({ group: `playlist-${s}`, key: id, ttl: id === LIKED ? MINUTE : 5 * MINUTE }, () => providers[s].playlist(id));

  const linkIn = async (text: string): Promise<Link | null> => readLink(text) ?? await followLink(text, deps.plainFetch ?? globalThis.fetch);

  /** A pasted share link behaves like a search with exactly one answer. */
  async function fromLink(s: OnlineSource, kind: SearchKind, text: string): Promise<SearchPage> {
    const link = await linkIn(text), nothing: SearchPage = { albums: [], tracks: [], more: false };
    if (!link || link.source !== s) return nothing;
    if (link.kind === 'playlist') return kind === 'track' ? { ...nothing, tracks: (await playlist(s, link.id)).tracks ?? [] } : nothing;
    if (link.kind === 'album') { const a = await album(s, link.id); return kind === 'album' ? { ...nothing, albums: [plain(a)] } : { ...nothing, tracks: a.tracks ?? [] }; }
    const [track] = await cache.remember({ group: `search-${s}`, key: `track ${link.id}`, ttl: 10 * MINUTE }, () => providers[s].tracks([link.id]));
    if (kind === 'track') return { ...nothing, tracks: track ? [track] : [] };
    const home = track?.albumId && readId(track.albumId, 'album');
    return home ? { ...nothing, albums: [plain(await album(s, home.id))] } : nothing;
  }

  async function open(text: string, kind: 'album' | 'playlist', what: string): Promise<{ source: OnlineSource; id: string }> {
    const id = readId(text.trim(), kind);
    if (id) return id;
    const link = findUrl(text) ? await linkIn(text) : null;
    if (link?.kind !== kind) throw fail.gone(what);
    return link;
  }

  // ---- words -------------------------------------------------------------------------------------------------------
  async function lyrics(track: Track): Promise<RawLyrics | null> {
    const online = track.source === 'qq' || track.source === 'netease';
    // Files are read every time: people edit them.
    if (!online) { const own = await ctx.localLyrics(track.id).catch(() => null); if (own) return own; }
    if (!online && !(track.title && track.artists.length && track.duration)) return null;
    const key = online ? track.id : JSON.stringify([track.title, track.artists, track.album ?? '', Math.round(track.duration ?? 0)]);
    const drawer: Remember<Pick<Found, 'lyrics' | 'sure'>> = {
      group: 'lyrics', key, disk: true, stale: true,
      // Word timing is as good as it gets. Anything less may be bettered by next week. A source that was down is asked again soon.
      ttl: (r) => (!r.sure ? 20 * MINUTE : isWordTimed(r.lyrics) || r.lyrics?.format === 'instrumental' ? 30 * DAY : 7 * DAY),
    };
    const { lyrics: found } = await cache.remember(drawer, async () => {
      const { later, ...r } = await words.find(track);
      if (!r.lyrics && !r.sure) throw r.trouble ?? fail.busy('歌词库');
      // What arrives after the lines are on the page is there when the song plays again.
      void later?.then(({ lyrics, sure }) => cache.put(drawer, { lyrics, sure }));
      return { lyrics: r.lyrics, sure: r.sure };
    });
    return found;
  }

  const api: Music['api'] = {
    accounts: () => Promise.all(SOURCES.map(account)),
    login(s) {
      const running = entering.get(s) ?? enter(s).finally(() => entering.delete(s));
      entering.set(s, running);
      return running;
    },
    async logout(s) {
      await accounts.forget(s);
      await signOut(s).catch(() => { /* The saved sign-in is gone either way. */ });
      await reset(s);
      return { source: s, signedIn: false };
    },
    async search(s, kind, query, page) {
      const text = query.trim().replace(/\s+/g, ' ').slice(0, QUERY_MAX), at = Math.max(0, Math.trunc(page) || 0);
      if (!text) return { albums: [], tracks: [], more: false };
      if (findUrl(text)) return at ? { albums: [], tracks: [], more: false } : watched(s, () => fromLink(s, kind, query));
      const { albums, tracks, more } = await watched(s, () => find(s, kind, text, at));
      return { albums, tracks, more };
    },
    async album(id) { const at = await open(id, 'album', '这张专辑'); return watched(at.source, () => album(at.source, at.id)); },
    async playlist(id) { const at = await open(id, 'playlist', '这张歌单'); return watched(at.source, () => playlist(at.source, at.id)); },
    mine: (s) => watched(s, () => cache.remember({ group: `mine-${s}`, key: '', ttl: MINUTE / 2 }, () => providers[s].mine())),
    async resolve(track, quality) {
      if (track.source !== 'qq' && track.source !== 'netease') {
        const url = ctx.mediaUrl(track) ?? track.url;
        if (!url) throw new MusicError('gone', '找不到这个文件，可能被移走或改名了');
        return { url };
      }
      const at = readId(track.id);
      if (!at || at.source !== track.source) throw fail.gone();
      return watched(at.source, () => stream.resolve(track, at.source, at.id, quality));
    },
    lyrics,
    lyricCandidates: (track, query): Promise<LyricCandidate[]> =>
      cache.remember({ group: 'candidates', key: JSON.stringify([track.id, query.trim()]), ttl: (r) => (r.length ? 10 * MINUTE : 0) }, () => words.candidates(track, query)),
  };
  return { api, handleStream: (req) => stream.handle(req) };
}
