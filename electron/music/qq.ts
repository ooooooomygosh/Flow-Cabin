// QQ Music. Requests and fields follow Simple Music's qq-client (GPL-3.0, Yyyangshenghao/simple-music)
// and the cabin's own version 3 adapters; see NOTICE.txt.
import type { Album, Playlist, Quality, RawLyrics, Track } from '../../src/shared/types.ts';
import { cookieHeader, parseCookies, qqKey, qqUin } from './cookies.ts';
import type { Jar } from './cookies.ts';
import { MusicError, SOURCE_NAME, fail } from './errors.ts';
import { ask, createQueue, sleep } from './http.ts';
import type { Fetch } from './http.ts';
import type { Dict } from './json.ts';
import { arr, num, obj, parse, plainText, str, unescapeHtml } from './json.ts';
import { isEmpty, isInstrumental, isTimed, toLrc, words } from './lyric-text.ts';
import { anyCover, isAudioUrl, qqCover } from './policy.ts';
import type { CoverSize } from './policy.ts';
import { LIST_LIMIT, PAGE_SIZE, QUALITY_NAME, albumId, inOrder, playlistId, tidy, trackId } from './provider.ts';
import type { Provider, Upstream } from './provider.ts';
import { decryptQrc, qrcBody } from './qrc.ts';

const WHO = SOURCE_NAME.qq;
const API = 'https://u.y.qq.com/cgi-bin/musicu.fcg';
const HEADERS = { Referer: 'https://y.qq.com/', 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36' };
const SEARCH = 'music.search.SearchCgiService';
const REFUSED = 2001;
/** After two refusals in a row, searches use the suggestion box for this long instead of knocking again. */
const COOL_OFF = 45_000;

/** File names on the music servers: a prefix for the format, then the media id. */
const FILES: { prefix: string; ext: string; quality: string; from: Quality }[] = [
  { prefix: 'F000', ext: 'flac', quality: QUALITY_NAME.lossless, from: 'lossless' },
  { prefix: 'M800', ext: 'mp3', quality: QUALITY_NAME.high, from: 'high' },
  { prefix: 'M500', ext: 'mp3', quality: QUALITY_NAME.standard, from: 'standard' },
  { prefix: 'C400', ext: 'm4a', quality: QUALITY_NAME.standard, from: 'standard' },
];
const RANK: Record<Quality, number> = { lossless: 0, high: 1, standard: 2 };

/** The liked list has no number of its own: it is folder 201 of whoever is signed in. */
export const LIKED = 'liked';
const isMid = (v: string) => /^[A-Za-z\d]{14}$/.test(v);

const people = (v: unknown): string[] => arr(v).map((a) => str(obj(a).name) || str(obj(a).title)).filter(Boolean);
/** Search highlights matches with <em>. */
const clean = (v: unknown) => unescapeHtml(str(v).replace(/<\/?em>/g, ''));

export function mapSong(raw: unknown, size: CoverSize, signed = false): Track | null {
  const row = obj(raw), s = obj(row.songInfo ?? row.track_info ?? row), album = obj(s.album), file = obj(s.file), volume = obj(s.volume);
  const mid = str(s.mid), title = clean(s.title) || clean(s.name);
  if (!isMid(mid) || !title) return null;
  const albumMid = str(album.mid), released = str(s.time_public) || str(album.time_public), preview = str(arr(s.vs)[0]);
  // Bit 1 allows playing, bit 14 a preview. Only meaningful for a signed-in listener: guests get neither.
  const flags = num(obj(s.action).switch), shut = signed && flags > 0 && !(flags & 0b10) && !(flags & (1 << 14)), fee = num(obj(s.pay).pay_play) === 1;
  const gain = Math.round(num(volume.gain) * 100) / 100;
  return tidy<Track>({
    id: trackId('qq', mid), source: 'qq', title, artists: people(s.singer),
    album: clean(album.title) || clean(album.name) || undefined, albumId: albumMid ? albumId('qq', albumMid) : undefined,
    cover: qqCover(str(album.pmid) || albumMid, size), duration: num(s.interval) || undefined,
    no: num(s.index_album) || undefined, disc: num(s.index_cd) + 1, year: num(released.slice(0, 4)) || undefined,
    gain: gain || undefined, peak: gain ? Math.round(num(volume.peak) * 1000) / 1000 || undefined : undefined,
    ref: tidy({
      song: num(s.id), media: str(file.media_mid) || mid, fee, ...(shut ? { why: fee ? 'vip' : 'region' } : {}),
      ...(isMid(preview) && num(file.size_try) ? { preview, from: num(file.try_begin) / 1000, to: num(file.try_end) / 1000 } : {}),
    }),
    playable: shut ? false : undefined,
  });
}

const year = (date: string) => num(date.slice(0, 4)) || undefined;
const date = (v: unknown) => (/^\d{4}-\d{2}-\d{2}$/.test(str(v)) && !str(v).startsWith('0000') ? str(v) : undefined);

/** Some rows join their singers with a slash, which one well-known band has in its own name. */
const splitNames = (names: string): string[] => names.split(/(?<!\bAC)\s*\/\s*/i).map((n) => n.trim()).filter(Boolean);

/** Rows from search, a singer's records and the collection all name the same things differently. */
export function mapAlbumRow(raw: unknown, size: CoverSize): Album | null {
  const a = obj(raw), mid = str(a.albumMID ?? a.albumMid ?? a.albummid ?? a.mid), title = clean(a.albumName ?? a.albumname ?? a.name);
  if (!isMid(mid) || !title) return null;
  const released = date(a.publicTime ?? a.publishDate ?? a.pubtime ?? a.publish_date), singers = people(a.singer_list ?? a.singerList ?? a.singers);
  return tidy<Album>({
    id: albumId('qq', mid), source: 'qq', title,
    artists: singers.length ? singers : splitNames(clean(a.singerName ?? a.singername ?? a.singer)),
    cover: qqCover(str(a.pmid) || mid, size), released, year: released ? year(released) : undefined,
    trackCount: num(a.song_count ?? a.totalNum ?? a.songnum ?? a.total_song_num) || undefined,
  });
}

export function mapAlbumDetail(raw: unknown, size: CoverSize): Album | null {
  const d = obj(raw), b = obj(d.basicInfo), mid = str(b.albumMid), title = clean(b.albumName);
  if (!isMid(mid) || !title) return null;
  const released = date(b.publishDate);
  return tidy<Album>({
    id: albumId('qq', mid), source: 'qq', title, artists: people(obj(d.singer).singerList), cover: qqCover(str(b.pmid) || mid, size),
    released, year: released ? year(released) : undefined, label: clean(obj(d.company).name) || undefined, about: plainText(b.desc),
  });
}

export function mapPlaylist(raw: unknown): Playlist | null {
  const p = obj(raw), liked = str(p.dirid) === '201', id = liked ? LIKED : str(p.dissid ?? p.tid ?? p.id ?? p.disstid), title = clean(p.diss_name ?? p.dissname ?? p.title ?? p.name);
  if (!(liked || num(id)) || !title) return null;
  return tidy<Playlist>({ id: playlistId('qq', id), source: 'qq', title, cover: anyCover(str(p.diss_cover) || str(p.logo) || str(p.picurl) || str(p.cover)), trackCount: num(p.song_cnt ?? p.songnum ?? p.total_song_num ?? p.song_count) });
}

/** `lyric`, `trans` and `roma` are hex when encrypted and base64 or plain text otherwise. */
export function readField(v: unknown): string {
  const raw = str(v);
  if (!raw) return '';
  if (raw.length % 16 === 0 && /^[\dA-F]+$/i.test(raw)) try { return qrcBody(decryptQrc(raw)); } catch { return ''; }
  if (raw.length % 4 === 0 && /^[A-Za-z\d+/]+={0,2}$/.test(raw)) return qrcBody(unescapeHtml(Buffer.from(raw, 'base64').toString('utf8')));
  return qrcBody(unescapeHtml(raw));
}
export function mapLyrics(d: Dict): RawLyrics | null {
  const text = readField(d.lyric), from = 'QQ 音乐';
  if (isInstrumental(text)) return { format: 'instrumental', text: '', from };
  if (isEmpty(text)) return null;
  const extra = { translation: toLrc(readField(d.trans)), roman: toLrc(readField(d.roma)) };
  if (/^\[\d+,\d+\].*\(\d+,\d+\)/m.test(text)) return tidy<RawLyrics>({ format: 'qrc', text, ...extra, from });
  if (isTimed(text)) return tidy<RawLyrics>({ format: 'lrc', text, ...extra, from });
  return { format: 'plain', text: words(text).join('\n'), from };
}

export interface QQOptions { fetch: Fetch; cookie(): Promise<string>; now?: () => number; wait?: (ms: number) => Promise<void>; gap?: number }

export function createQQ({ fetch, cookie, now = Date.now, wait = sleep, gap = 300 }: QQOptions): Provider {
  const queue = createQueue(gap, now, wait);
  const singers = new Map<string, string>();
  let shape = 0, refusedUntil = 0;

  const jar = async (): Promise<Jar> => parseCookies(await cookie());
  const post = (url: string, body: string, j: Jar, urgent: boolean) => queue(() => ask(fetch, url, {
    who: WHO, method: 'POST', redirect: 'error', body, headers: { ...HEADERS, 'Content-Type': 'application/json;charset=UTF-8', ...(qqKey(j) ? { Cookie: cookieHeader(j) } : {}) },
  }), urgent);

  type Ask1 = { module: string; method: string; param: Dict };
  /** Several questions travel in one request; each answer keeps its own code. */
  async function call(parts: Record<string, Ask1>, { comm, urgent = false }: { comm?: Dict | null; urgent?: boolean } = {}): Promise<Record<string, { code: number; data: Dict }>> {
    const j = await jar(), key = qqKey(j);
    const common = comm === undefined ? { ct: key ? 19 : 24, cv: 0, format: 'json', uin: qqUin(j) || '0', ...(key ? { authst: key } : {}) } : comm;
    const body = parse((await post(API, JSON.stringify({ ...(common ? { comm: common } : {}), ...parts }), j, urgent)).text);
    if (!('code' in body)) throw fail.busy(WHO, new Error('no answer'));
    return Object.fromEntries(Object.keys(parts).map((k) => { const p = obj(body[k]); return [k, { code: num(body.code) || num(p.code), data: obj(p.data) }]; }));
  }
  /** The older web endpoints, still used for profiles and collections. */
  async function get(url: string, params: Dict): Promise<Dict> {
    const j = await jar(), u = new URL(url);
    for (const [k, v] of Object.entries({ format: 'json', inCharset: 'utf8', outCharset: 'utf-8', notice: 0, platform: 'yqq.json', needNewCode: 0, ...params })) u.searchParams.set(k, String(v));
    return parse((await queue(() => ask(fetch, u.href, { who: WHO, redirect: 'error', headers: { ...HEADERS, ...(qqKey(j) ? { Cookie: cookieHeader(j) } : {}) } }))).text);
  }
  const needsLogin = (code: number) => code === 1000 || code === 301;

  /** The two request forms QQ's own programs use take turns; the one that answered last goes first. */
  async function askSearch(type: 0 | 2, query: string, page: number): Promise<Dict | null> {
    if (now() < refusedUntil) return null;
    const j = await jar();
    for (let attempt = 0; attempt < 2; attempt++) {
      const desktop = shape === 1, name = desktop ? SEARCH : 'req';
      const param = { search_type: type, query, page_num: page + 1, num_per_page: PAGE_SIZE, ...(desktop ? {} : { grp: 1 }) };
      const { code, data } = (await call({ [name]: { module: SEARCH, method: 'DoSearchForQQMusicDesktop', param } }, { comm: desktop ? null : { ct: '19', cv: '1859', uin: qqUin(j) || '0' } }))[name];
      // A refusal may also come as an empty page with a negative filter mark.
      if (code === 0 && !(num(obj(data.meta).is_filter) < 0 && !num(obj(data.meta).sum))) return data;
      if (code !== 0 && code !== REFUSED) throw fail.busy(WHO, new Error(`code ${code}`));
      shape = 1 - shape;
      if (!attempt) await wait(1200);
    }
    refusedUntil = now() + COOL_OFF;
    return null;
  }

  async function details(mids: string[], size: CoverSize): Promise<Album[]> {
    if (!mids.length) return [];
    const found = await call(Object.fromEntries(mids.map((m, i) => [`a${i}`, { module: 'music.musichallAlbum.AlbumInfoServer', method: 'GetAlbumDetail', param: { albumMId: m } }])));
    return mids.map((_, i) => mapAlbumDetail(found[`a${i}`].data, size)).filter((a): a is Album => !!a).map(({ about: _about, ...a }) => a);
  }

  async function songs(mids: string[], size: CoverSize): Promise<Track[]> {
    if (!mids.length) return [];
    const signed = !!qqKey(await jar()), { req } = await call({ req: { module: 'music.trackInfo.UniformRuleCtrl', method: 'CgiGetTrackInfo', param: { mids, types: mids.map(() => 0) } } });
    const found = new Map(arr(req.data.tracks).map((t) => mapSong(t, size, signed)).filter((t): t is Track => !!t).map((t) => [t.id, t]));
    return mids.map((m) => found.get(trackId('qq', m))).filter((t): t is Track => !!t);
  }

  async function discography(singer: string, page: number): Promise<{ albums: Album[]; more: boolean }> {
    const { list } = await call({ list: { module: 'music.musichallAlbum.AlbumListServer', method: 'GetAlbumList', param: { singerMid: singer, order: 0, begin: page * PAGE_SIZE, num: PAGE_SIZE } } });
    const rows = arr(list.data.albumList), total = num(list.data.total);
    return { albums: rows.map((a) => mapAlbumRow(a, 500)).filter((a): a is Album => !!a), more: total ? (page + 1) * PAGE_SIZE < total : rows.length === PAGE_SIZE };
  }

  /** While search is refused: the suggestion box knows a few hits, and a singer's records can be listed in full. */
  async function suggest(kind: 'album' | 'track', query: string, page: number) {
    const known = singers.get(query);
    if (page > 0) {
      if (kind === 'album' && known) return { tracks: [], ...await discography(known, page), partial: true };
      throw fail.busy(WHO, new Error('refused'));
    }
    const box = await get('https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg', { key: query, is_xml: 0 });
    if (num(box.code)) throw fail.busy(WHO, new Error(`code ${num(box.code)}`));
    const items = (key: string) => arr(obj(obj(box.data)[key]).itemlist).map(obj);
    const mids = (key: string) => items(key).map((i) => str(i.mid)).filter(isMid).slice(0, 8);
    if (kind === 'track') return { albums: [], tracks: await songs(mids('song'), 500), more: false, partial: true };
    const singer = items('singer').find((s) => isMid(str(s.mid)) && str(s.name).toLowerCase() === query.toLowerCase());
    if (singer) singers.set(query, str(singer.mid));
    const [hits, all] = await Promise.all([details(mids('album'), 500), singer ? discography(str(singer.mid), 0) : { albums: [], more: false }]);
    return { tracks: [], albums: [...hits, ...all.albums.filter((a) => !hits.some((h) => h.id === a.id))], more: all.more, partial: true };
  }

  async function signedJar(what: string): Promise<Jar> {
    const j = await jar();
    if (!qqKey(j)) throw fail.signInFor('qq', what);
    return j;
  }

  return {
    source: 'qq',
    tracks: (ids) => songs(ids, 500),

    async search(kind, query, page) {
      const data = await askSearch(kind === 'album' ? 2 : 0, query, page);
      if (!data) return suggest(kind, query, page);
      const body = obj(data.body), meta = obj(data.meta), signed = !!qqKey(await jar());
      const rows = arr(obj(kind === 'album' ? body.album : body.song).list), seen = new Set<string>();
      const once = (x: { id: string } | null) => !!x && !seen.has(x.id) && !!seen.add(x.id);
      return {
        albums: kind === 'album' ? rows.map((r) => mapAlbumRow(r, 500)).filter((a): a is Album => once(a)) : [],
        tracks: kind === 'track' ? rows.map((r) => mapSong(r, 500, signed)).filter((t): t is Track => once(t)) : [],
        more: rows.length > 0 && num(meta.nextpage) !== -1 && (page + 1) * PAGE_SIZE < num(meta.sum),
      };
    },

    async album(id) {
      // Old links carry a number instead of the letters-and-digits id.
      const byNumber = /^\d{1,12}$/.test(id);
      const list = (mid: string, begin: number) => ({ module: 'music.musichallAlbum.AlbumSongList', method: 'GetAlbumSongList', param: { albumMid: mid, albumID: 0, begin, num: 300, order: 2 } });
      const first = await call({
        info: { module: 'music.musichallAlbum.AlbumInfoServer', method: 'GetAlbumDetail', param: byNumber ? { albumId: Number(id) } : { albumMId: id } },
        ...(byNumber ? {} : { songs: list(id, 0) }),
      });
      const album = mapAlbumDetail(first.info.data, 800);
      // 104400 answers an id nobody has. Anything else without an album is the service having a bad moment.
      if (!album) throw first.info.code && first.info.code !== 104400 ? fail.busy(WHO, new Error(`code ${first.info.code}`)) : fail.gone('这张专辑');
      const mid = album.id.split(':')[2], signed = !!qqKey(await jar());
      let page = first.songs ?? (await call({ songs: list(mid, 0) })).songs;
      const rows = [...arr(page.data.songList)], total = num(page.data.totalNum);
      while (rows.length < total && arr(page.data.songList).length) {
        page = (await call({ songs: list(mid, rows.length) })).songs;
        rows.push(...arr(page.data.songList));
      }
      if (!rows.length && page.code) throw fail.busy(WHO, new Error(`code ${page.code}`));
      const tracks = rows.map((r) => mapSong(r, 800, signed)).filter((t): t is Track => !!t)
        .map((t) => tidy({ ...t, album: album.title, albumId: album.id, cover: album.cover ?? t.cover, year: album.year ?? t.year }));
      return { ...album, tracks: inOrder(tracks), trackCount: tracks.length };
    },

    async playlist(id) {
      const liked = id === LIKED;
      if (liked) await signedJar('看到你喜欢的歌');
      const signed = !!qqKey(await jar()), tracks: Track[] = [], seen = new Set<string>();
      let head: Dict = {}, total = 0;
      for (let begin = 0; begin < LIST_LIMIT;) {
        const { list } = await call({ list: { module: 'music.srfDissInfo.DissInfo', method: 'CgiGetDiss', param: { disstid: liked ? 0 : Number(id), dirid: liked ? 201 : 0, tag: true, song_begin: begin, song_num: 300, userinfo: true, orderlist: true, onlysonglist: false } } });
        if (list.code) throw needsLogin(list.code) ? fail.expired('qq') : fail.gone('这张歌单');
        const rows = arr(list.data.songlist);
        if (!begin) head = obj(list.data.dirinfo);
        total = num(list.data.total_song_num) || num(head.songnum) || total;
        for (const r of rows) { const t = mapSong(r, 500, signed); if (t && !seen.has(t.id)) { seen.add(t.id); tracks.push(t); } }
        begin += rows.length;
        if (!rows.length || begin >= total) break;
      }
      const title = clean(head.title) || (liked ? '我喜欢' : '');
      if (!title) throw fail.gone('这张歌单');
      return tidy<Playlist>({ id: playlistId('qq', id), source: 'qq', title, cover: anyCover(str(head.picurl) || str(head.logo)) ?? tracks[0]?.cover, trackCount: total || tracks.length, tracks });
    },

    async mine() {
      const j = await signedJar('看到你的收藏'), uin = qqUin(j);
      const order = (reqtype: number) => get('https://c.y.qq.com/fav/fcgi-bin/fcg_get_profile_order_asset.fcg', { ct: 20, cid: 205360956, userid: uin, reqtype, sin: 0, ein: 299 });
      const [own, lists, records] = await Promise.allSettled([
        get('https://c.y.qq.com/rsc/fcgi-bin/fcg_user_created_diss', { hostuin: uin, hostUin: 0, sin: 0, size: 200, g_tk: 5381, loginUin: uin }), order(3), order(2),
      ]);
      const rows = (r: PromiseSettledResult<Dict>, key: string): unknown[] | null => {
        if (r.status !== 'fulfilled') return null;
        if (needsLogin(num(r.value.code))) throw fail.expired('qq');
        return num(r.value.code) === 0 && key in obj(r.value.data) ? arr(obj(r.value.data)[key]) : null;
      };
      const created = rows(own, 'disslist'), kept = rows(lists, 'cdlist'), collected = rows(records, 'albumlist');
      // One missing part is shown as empty; all three missing means the service did not answer.
      if (!created && !kept && !collected) throw own.status === 'rejected' && own.reason instanceof MusicError ? own.reason : fail.busy(WHO);
      const playlists = [...created ?? [], ...kept ?? []].map(mapPlaylist).filter((p): p is Playlist => !!p && !/qzone|空间背景音乐/i.test(p.title));
      if (!playlists.some((p) => p.id === playlistId('qq', LIKED))) playlists.unshift({ id: playlistId('qq', LIKED), source: 'qq', title: '我喜欢' });
      playlists.sort((a, b) => Number(b.id.endsWith(LIKED)) - Number(a.id.endsWith(LIKED)));
      return { playlists: [...new Map(playlists.map((p) => [p.id, p])).values()], albums: (collected ?? []).map((a) => mapAlbumRow(a, 500)).filter((a): a is Album => !!a) };
    },

    async account() {
      const j = await jar(), uin = qqUin(j);
      if (!uin || !qqKey(j)) return { state: 'expired' };
      const [home, vip] = await Promise.all([
        get('https://c.y.qq.com/rsc/fcgi-bin/fcg_get_profile_homepage.fcg', { cid: 205360838, userid: uin, reqfrom: 1, g_tk: 5381, loginUin: uin, hostUin: 0 }),
        call({ vip: { module: 'VipLogin.VipLoginInter', method: 'vip_login_base', param: {} } }).then((r) => r.vip, () => null),
      ]);
      if (needsLogin(num(home.code)) || (vip && needsLogin(vip.code))) return { state: 'expired' };
      if (!('code' in home)) throw fail.busy(WHO, new Error('no profile'));
      const who = obj(obj(home.data).creator), right = obj(vip?.data.identity);
      let nick = j[`ptnick_${uin}`] ?? '';
      try { nick = decodeURIComponent(nick); } catch { /* Not every client encodes it. */ }
      return {
        state: 'ok',
        profile: {
          uid: uin, name: clean(who.nick) || nick || undefined, avatar: anyCover(str(who.headpic)),
          vip: Object.keys(right).length ? ['vip', 'HugeVip', 'eight', 'twelve'].some((k) => num(right[k]) > 0) : undefined,
        },
      };
    },

    async stream(id, quality, ref) {
      const j = await jar(), uin = qqUin(j) || '0', signed = !!qqKey(j);
      const media = isMid(str(ref.media)) ? ref : { ...(await songs([id], 500))[0]?.ref, ...ref };
      const mids = [...new Set([str(media.media), id])].filter(isMid);
      const wanted = mids.flatMap((m) => FILES.filter((f) => RANK[f.from] >= RANK[quality]).map((f) => ({ name: `${f.prefix}${m}.${f.ext}`, quality: f.quality, trial: false })));
      const preview = str(media.preview);
      if (isMid(preview)) wanted.push({ name: `RS02${preview}.mp3`, quality: QUALITY_NAME.standard, trial: true });
      const { key } = await call({ key: { module: 'vkey.GetVkeyServer', method: 'CgiGetVkey', param: { guid: String(10_000_000 + Math.floor(Math.random() * 89_999_999)), songmid: wanted.map(() => id), songtype: wanted.map(() => 0), filename: wanted.map((w) => w.name), uin, loginflag: 1, platform: '20' } } }, { urgent: true });
      const infos = arr(key.data.midurlinfo).map(obj), paths = new Map(infos.filter((i) => str(i.purl)).map((i) => [str(i.filename), str(i.purl)]));
      const hosts = [...arr(key.data.sip).map(str), 'https://ws.stream.qqmusic.qq.com/', 'https://isure.stream.qqmusic.qq.com/'];
      // Best full file first; media ids that differ from the song id come before the bare guess.
      const hit = [...wanted].filter((w) => paths.has(w.name)).sort((a, b) => Number(a.trial) - Number(b.trial) || FILES.findIndex((f) => a.name.startsWith(f.prefix)) - FILES.findIndex((f) => b.name.startsWith(f.prefix)))[0];
      if (hit) {
        const urls = hosts.map((h) => h.replace(/^http:/, 'https:') + paths.get(hit.name)!).filter(isAudioUrl);
        return tidy<Upstream>({
          urls: [...new Set(urls)].slice(0, 4), quality: hit.quality, expires: now() + (num(key.data.expiration) || 7200) * 1000,
          trial: hit.trial ? { from: num(media.from), to: num(media.to) > num(media.from) ? num(media.to) : num(media.from) + 60 } : undefined,
        });
      }
      if (!signed) throw fail.signIn('qq');
      if (needsLogin(key.code) || infos.some((i) => needsLogin(num(i.result)))) throw fail.expired('qq');
      if (media.fee) throw fail.vip();
      if (key.code) throw fail.busy(WHO, new Error(`code ${key.code}`));
      throw fail.region();
    },

    async lyrics(id) {
      const { words: reply } = await call({ words: { module: 'music.musichallSong.PlayLyricInfo', method: 'GetPlayLyricInfo', param: { ...(isMid(id) ? { songMID: id } : { songID: Number(id) }), crypt: 1, qrc: 1, trans: 1, roma: 1 } } });
      // 24001 and the like: the song exists but nobody has written its words down.
      if (reply.code && reply.code !== 24001 && !str(reply.data.lyric)) throw fail.busy(WHO, new Error(`code ${reply.code}`));
      return mapLyrics(reply.data);
    },
  };
}
