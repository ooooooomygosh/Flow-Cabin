// NetEase Cloud Music. Endpoints and fields follow NeteaseCloudMusicApi (MIT, Binaryify) and
// Simple Music's netease-client (GPL-3.0, Yyyangshenghao/simple-music); see NOTICE.txt.
import type { Album, Playlist, Quality, RawLyrics, Track } from '../../src/shared/types.ts';
import type { Jar } from './cookies.ts';
import { cookieHeader, parseCookies } from './cookies.ts';
import { MusicError, SOURCE_NAME, fail } from './errors.ts';
import { DESKTOP_UA, ask } from './http.ts';
import type { Fetch } from './http.ts';
import type { Dict } from './json.ts';
import { arr, num, obj, parse, plainText, str } from './json.ts';
import { dropCredits, isEmpty, isInstrumental, isTimed, toLrc, words } from './lyric-text.ts';
import { weapi } from './netease-crypto.ts';
import { anyCover, isAudioUrl, neteaseCover } from './policy.ts';
import type { CoverSize } from './policy.ts';
import { LIST_LIMIT, PAGE_SIZE, QUALITY_NAME, albumId, inOrder, playlistId, tidy, trackId } from './provider.ts';
import type { AccountState, Provider, Upstream } from './provider.ts';

const WHO = SOURCE_NAME.netease;
const LEVELS: Record<Quality, string[]> = { lossless: ['lossless', 'exhigh', 'standard'], high: ['exhigh', 'standard'], standard: ['standard'] };
const BITRATE: Record<string, number> = { lossless: 999000, exhigh: 320000, standard: 128000 };
const LEVEL_NAME: Record<string, string> = { lossless: QUALITY_NAME.lossless, hires: QUALITY_NAME.lossless, exhigh: QUALITY_NAME.high, higher: '较高', standard: QUALITY_NAME.standard };

/** Release dates are midnight in China. */
export function day(ms: unknown): string | undefined {
  const t = num(ms);
  return t > 0 || t < -1 ? new Date(t + 8 * 3600_000).toISOString().slice(0, 10) : undefined;
}
const people = (v: unknown): string[] => arr(v).map((a) => str(obj(a).name)).filter(Boolean);

export function mapSong(raw: unknown, size: CoverSize, privilege?: unknown): Track | null {
  const s = obj(raw), al = obj(s.al ?? s.album), id = str(s.id), title = str(s.name);
  if (!/^\d+$/.test(id) || !title) return null;
  const p = obj(privilege ?? s.privilege), released = day(s.publishTime ?? al.publishTime), status = num(p.st ?? s.st);
  // Negative status: withdrawn, or not licensed where the listener is. Paid songs stay playable as previews.
  const why = status === -200 || s.noCopyrightRcmd ? 'gone' : status < 0 ? 'region' : undefined;
  return tidy<Track>({
    id: trackId('netease', id), source: 'netease', title, artists: people(s.ar ?? s.artists),
    album: str(al.name) || undefined, albumId: num(al.id) ? albumId('netease', str(al.id)) : undefined,
    cover: neteaseCover(str(al.picUrl), size), duration: Math.round(num(s.dt ?? s.duration)) / 1000 || undefined,
    no: num(s.no) || undefined, disc: parseInt(str(s.cd), 10) || 1, year: released ? Number(released.slice(0, 4)) : undefined,
    ref: { fee: num(s.fee), ...(why ? { why } : {}) },
    playable: why ? false : undefined,
  });
}

export function mapAlbum(raw: unknown, size: CoverSize): Album | null {
  const a = obj(raw), id = str(a.id), title = str(a.name);
  if (!num(id) || !title) return null;
  const released = day(a.publishTime), artists = people(a.artists);
  return tidy<Album>({
    id: albumId('netease', id), source: 'netease', title, artists: artists.length ? artists : people([a.artist]),
    cover: neteaseCover(str(a.picUrl), size), year: released ? Number(released.slice(0, 4)) : undefined, released,
    label: str(a.company) || undefined, about: plainText(a.description || a.briefDesc), trackCount: num(a.size) || undefined,
  });
}

export function mapPlaylist(raw: unknown): Playlist | null {
  const p = obj(raw), id = str(p.id), title = str(p.name);
  return num(id) && title ? tidy<Playlist>({ id: playlistId('netease', id), source: 'netease', title, cover: neteaseCover(str(p.coverImgUrl), 500) ?? anyCover(str(p.coverImgUrl)), trackCount: num(p.trackCount) }) : null;
}

export function mapLyrics(body: Dict): RawLyrics | null {
  const text = (key: string) => dropCredits(str(obj(body[key]).lyric));
  const yrc = text('yrc'), lrc = text('lrc'), from = '网易云';
  if (body.nolyric || body.pureMusic || isInstrumental(lrc) || isInstrumental(yrc)) return { format: 'instrumental', text: '', from };
  if (!isEmpty(yrc)) return tidy<RawLyrics>({ format: 'yrc', text: yrc, translation: toLrc(text('ytlrc') || text('tlyric')), roman: toLrc(text('yromalrc') || text('romalrc')), from });
  if (isEmpty(lrc)) return null;
  if (!isTimed(lrc)) return { format: 'plain', text: words(lrc).join('\n'), from };
  return tidy<RawLyrics>({ format: 'lrc', text: lrc, translation: toLrc(text('tlyric')), roman: toLrc(text('romalrc')), from });
}

export interface NeteaseOptions { fetch: Fetch; cookie(): Promise<string>; uid(): Promise<string | undefined>; now?: () => number; /** What the account check said, remembered for a while. */ state?: () => Promise<AccountState> }

export function createNetease({ fetch, cookie, uid, now = Date.now, state }: NeteaseOptions): Provider {
  async function send(path: string, data: Dict): Promise<{ body: Dict; headers: Headers; jar: Jar }> {
    const jar = parseCookies(await cookie());
    const r = await ask(fetch, `https://music.163.com/weapi/${path}`, {
      // The cookie must not travel to wherever a redirect might point.
      who: WHO, method: 'POST', redirect: 'error',
      headers: { Referer: 'https://music.163.com/', 'User-Agent': DESKTOP_UA, 'Content-Type': 'application/x-www-form-urlencoded', Cookie: cookieHeader({ os: 'pc', ...jar }) },
      body: new URLSearchParams(weapi({ ...data, csrf_token: jar.__csrf ?? '' })).toString(),
    });
    return { body: parse(r.text), headers: r.headers, jar };
  }
  /** One call whose own status is checked too: NetEase answers HTTP 200 to almost everything. */
  async function call(path: string, data: Dict = {}, what?: string): Promise<Dict> {
    const { body, jar } = await send(path, data), code = num(body.code);
    if (code === 200) return body;
    if (code === 301) throw jar.MUSIC_U ? fail.expired('netease') : fail.signInFor('netease', '看到这些');
    if (code === 404 || code === 401 || code === 400) throw fail.gone(what);
    throw fail.busy(WHO, new Error(`code ${code || 'none'}`));
  }

  async function songs(ids: string[], size: CoverSize): Promise<Track[]> {
    const parts: string[][] = [];
    for (let i = 0; i < ids.length; i += 500) parts.push(ids.slice(i, i + 500));
    const found = new Map<string, Track>();
    for (const part of parts) {
      const body = await call('v3/song/detail', { c: JSON.stringify(part.map((id) => ({ id: Number(id) }))) });
      const rights = new Map(arr(body.privileges).map((p) => [str(obj(p).id), p]));
      for (const s of arr(body.songs)) { const t = mapSong(s, size, rights.get(str(obj(s).id))); if (t) found.set(t.id, t); }
    }
    return ids.map((id) => found.get(trackId('netease', id))).filter((t): t is Track => !!t);
  }

  /** Nothing to play: find out why, so the page can say something useful. */
  async function refusal(id: string, d: Dict): Promise<never> {
    const signed = !!parseCookies(await cookie()).MUSIC_U;
    const detail = await call('v3/song/detail', { c: JSON.stringify([{ id: Number(id) }]) }).catch(() => ({}) as Dict);
    const song = obj(arr(detail.songs)[0]), rights = obj(arr(detail.privileges)[0]);
    const fee = num(d.fee) || num(rights.fee) || num(song.fee), status = num(rights.st);
    if (status === -200 || song.noCopyrightRcmd) throw fail.gone();
    if (status < 0) throw fail.region();
    if (!signed) throw fail.signIn('netease');
    if (fee !== 4 && fee !== 1 && num(d.code) !== -110) throw str(song.id) ? fail.region() : fail.gone();
    // The same answer comes back for a guest and for a sign-in that ran out, so the account has the last word.
    const me = await (state ?? provider.account)().catch(() => null);
    if (me?.state === 'expired') throw fail.expired('netease');
    if (fee === 4) throw fail.buy();
    throw me?.profile.vip ? new MusicError('busy', `${WHO}没给这首歌，过一会儿再试`) : fail.vip();
  }

  const provider: Provider = {
    source: 'netease',

    async search(kind, query, page) {
      const offset = page * PAGE_SIZE;
      const result = obj((await call('cloudsearch/pc', { s: query, type: kind === 'album' ? 10 : 1, limit: PAGE_SIZE, offset, total: true })).result);
      const rows = arr(kind === 'album' ? result.albums : result.songs), total = num(kind === 'album' ? result.albumCount : result.songCount);
      return {
        albums: kind === 'album' ? rows.map((a) => mapAlbum(a, 500)).filter((a): a is Album => !!a) : [],
        tracks: kind === 'track' ? rows.map((s) => mapSong(s, 500)).filter((t): t is Track => !!t) : [],
        more: rows.length > 0 && offset + rows.length < total,
      };
    },

    tracks: (ids) => songs(ids, 500),

    async album(id) {
      const body = await call(`v1/album/${id}`, {}, '这张专辑'), album = mapAlbum(body.album, 800);
      if (!album) throw fail.gone('这张专辑');
      const tracks = arr(body.songs).map((s) => mapSong(s, 800)).filter((t): t is Track => !!t)
        // Songs repeat the album without its date, and sometimes without its picture.
        .map((t) => tidy({ ...t, album: album.title, albumId: album.id, cover: album.cover ?? t.cover, year: album.year }));
      return { ...album, tracks: inOrder(tracks), trackCount: tracks.length || album.trackCount };
    },

    async playlist(id) {
      const p = obj((await call('v6/playlist/detail', { id, n: 0, s: 0 }, '这张歌单')).playlist), list = mapPlaylist(p);
      if (!list) throw fail.gone('这张歌单');
      const ids = arr(p.trackIds).map((t) => str(obj(t).id)).filter((x) => /^\d+$/.test(x)).slice(0, LIST_LIMIT);
      const tracks = await songs(ids, 500);
      return tidy<Playlist>({ ...list, cover: list.cover ?? tracks[0]?.cover, trackCount: num(p.trackCount) || tracks.length, tracks });
    },

    async mine() {
      const user = await uid();
      if (!user) throw fail.signInFor('netease', '看到你的收藏');
      const albums: Album[] = [], playlists: Playlist[] = [];
      await Promise.all([
        (async () => {
          for (let offset = 0; offset < 1000; offset += 100) {
            const body = await call('album/sublist', { limit: 100, offset, total: true }), rows = arr(body.data);
            for (const r of rows) { const a = mapAlbum(r, 500); if (a) albums.push(a); }
            if (!body.hasMore || !rows.length) break;
          }
        })(),
        (async () => {
          for (let offset = 0; offset < 1000; offset += 100) {
            const body = await call('user/playlist', { uid: user, limit: 100, offset, includeVideo: true }), rows = arr(body.playlist);
            for (const r of rows) { const p = mapPlaylist(r); if (p) playlists.push(p); }
            if (!body.more || !rows.length) break;
          }
        })(),
      ]);
      return { albums, playlists };
    },

    async account() {
      const { body, headers } = await send('w/nuser/account/get', {});
      const code = num(body.code), profile = obj(body.profile), account = obj(body.account), id = str(profile.userId) || str(account.id);
      if (code === 301 || (code === 200 && !num(id))) return { state: 'expired' };
      if (code !== 200) throw fail.busy(WHO, new Error(`code ${code || 'none'}`));
      // A successful check may hand out a fresh key with a later expiry date.
      const renewed = /MUSIC_U=([\w-]{32,})/.exec(headers.get('set-cookie') ?? '')?.[1];
      return {
        state: 'ok', renewed: renewed ? `MUSIC_U=${renewed}` : undefined,
        profile: { uid: id, name: str(profile.nickname) || undefined, avatar: anyCover(str(profile.avatarUrl)), vip: num(profile.vipType) > 0 || num(account.vipType) > 0 },
      };
    },

    async stream(id, quality) {
      let last: Dict = {}, preview: Upstream | undefined;
      for (const level of LEVELS[quality]) {
        const body = await call('song/enhance/player/url/v1', { ids: `[${id}]`, level, encodeType: 'flac' })
          // The older address endpoint often still answers when the newer one is refused for safety checks.
          .catch(() => call('song/enhance/player/url', { ids: `[${id}]`, br: BITRATE[level] }));
        const d = obj(arr(body.data)[0]), url = str(d.url), cut = obj(d.freeTrialInfo);
        last = d;
        if (!isAudioUrl(url)) { if (num(d.fee) !== 8) break; continue; }
        const secure = url.replace(/^http:/, 'https:');
        const found = tidy<Upstream>({
          urls: [...new Set([secure, url])], quality: LEVEL_NAME[str(d.level)] ?? (num(d.br) > 400000 ? QUALITY_NAME.lossless : num(d.br) > 256000 ? QUALITY_NAME.high : QUALITY_NAME.standard),
          expires: now() + (num(d.expi) || 1200) * 1000, gain: num(d.gain) || undefined, peak: num(d.gain) ? num(d.peak) || undefined : undefined,
        });
        if (num(cut.end) <= 0) return found;
        preview ??= { ...found, trial: { from: num(cut.start), to: num(cut.end) } };
        if (num(d.fee) !== 8) break;
      }
      return preview ?? await refusal(id, last);
    },

    async lyrics(id) {
      const { body } = await send('song/lyric/v1', { id: Number(id), cp: false, tv: 0, lv: 0, rv: 0, kv: 0, yv: 0, ytv: 0, yrv: 0 });
      if (num(body.code) !== 200) throw fail.busy(WHO, new Error(`code ${num(body.code) || 'none'}`));
      return mapLyrics(body);
    },
  };
  return provider;
}
