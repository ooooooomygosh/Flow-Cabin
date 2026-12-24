import test from 'node:test';
import assert from 'node:assert/strict';
import { createQQ, mapAlbumDetail, mapAlbumRow, mapLyrics, mapPlaylist, mapSong } from '../../electron/music/qq.ts';
import { LYRIC, QRC_HEX, TRANS_HEX, json, qqSong } from './samples.ts';

const A = '000albumalbum1', S1 = '001aaaaaaaaaa1', S2 = '001aaaaaaaaaa2', SIGNED = 'uin=o0123; qm_keyst=Q_H_L_key';
type Part = { module: string; method: string; param: Record<string, unknown> };
/** Answers by method name; the older web endpoints by file name. */
function service(answers: Record<string, (p: Record<string, unknown>, n: number) => unknown>, cookie = '') {
  const asked: { name: string; body?: Record<string, unknown>; cookie?: string; param?: Record<string, unknown> }[] = []; let clock = 1_000_000;
  const qq = createQQ({
    cookie: async () => cookie, now: () => clock, wait: async (ms) => { clock += ms; }, gap: 300,
    fetch: async (url, init = {}) => {
      const head = init.headers as Record<string, string>;
      if (!url.startsWith('https://u.y.qq.com/')) { const name = new URL(url).pathname.split('/').pop()!, q = Object.fromEntries(new URL(url).searchParams); asked.push({ name, cookie: head.Cookie, param: q }); const f = answers[name]; return f ? json(f(q, asked.filter((a) => a.name === name).length)) : json({ code: -1 }); }
      const body = JSON.parse(String(init.body)) as Record<string, unknown>, out: Record<string, unknown> = { code: 0 };
      for (const [k, v] of Object.entries(body)) if (k !== 'comm') { const p = v as Part; asked.push({ name: p.method, body, cookie: head.Cookie, param: p.param }); const r = answers[p.method]?.(p.param, asked.filter((a) => a.name === p.method).length); out[k] = r === undefined ? { code: 500003 } : typeof r === 'number' ? { code: r } : { code: 0, data: r }; }
      return json(out);
    },
  });
  return { qq, asked, later: (ms: number) => { clock += ms; } };
}
const code = (c: string, text?: RegExp) => (e: unknown) => { assert.equal((e as { code: string }).code, c, (e as Error).message); if (text) assert.match((e as Error).message, text); return true; };
const detail = (mid = A, name = '纸船') => ({ basicInfo: { albumMid: mid, albumName: name, publishDate: '2021-05-06', desc: '第一句\n\n\n\n第二句', pmid: `${mid}_3` }, company: { name: '小屋唱片' }, singer: { singerList: [{ name: '南屏' }] } });
const row = (mid: string, name: string) => ({ albumMID: mid, albumName: name, publicTime: '2021-05-06', singer_list: [{ name: '南屏' }], song_count: 9 });

test('a song row', () => {
  assert.deepEqual(mapSong(qqSong(S1, '折 &amp; 一'), 500), {
    id: `qq:${S1}`, source: 'qq', title: '折 & 一', artists: ['南屏'], album: '纸船', albumId: `qq:album:${A}`, cover: `cabin://img/?u=${encodeURIComponent('https://y.gtimg.cn/music/photo_new/T002R500x500M000000albumalbum1_3.jpg')}`,
    duration: 200, no: 1, disc: 1, year: 2021, gain: -7.6, peak: .946, ref: { song: 97001, media: '003mediamedia1', fee: true, preview: '064previewprev', from: 84.346, to: 142.843 },
  });
  assert.equal(mapSong(qqSong(S1, 'x'), 500)?.playable, undefined, 'guests are not told'); const shut = mapSong(qqSong(S1, 'x'), 500, true); assert.equal(shut?.playable, false); assert.equal(shut?.ref?.why, 'vip');
  assert.equal(mapSong(qqSong(S1, 'x', { action: { switch: 0x4001 } }), 500, true)?.playable, undefined, 'a preview can still be heard'); assert.equal(mapSong(qqSong('short', 'x'), 500), null);
});
test('album rows from search, a singer and the collection', () => {
  assert.deepEqual(mapAlbumRow({ albumMID: A, albumName: '<em>纸</em>船', singerName: '南屏', publicTime: '0000-00-00', song_count: 0 }, 500)?.title, '纸船');
  const a = mapAlbumRow({ albummid: A, albumname: '纸船', singername: '南屏', pubtime: '2021-05-06', songnum: 9 }, 500); assert.deepEqual([a?.id, a?.artists, a?.year, a?.trackCount], [`qq:album:${A}`, ['南屏'], 2021, 9]);
  const names = (singerName: string) => mapAlbumRow({ albumMid: A, albumName: 'x', singerName }, 500)?.artists; assert.deepEqual(names('南屏/林间 / 某人'), ['南屏', '林间', '某人']); assert.deepEqual(names('AC/DC'), ['AC/DC']); assert.deepEqual(names(''), []);
  const d = mapAlbumDetail(detail(), 800); assert.equal(d?.label, '小屋唱片'); assert.equal(d?.about, '第一句\n\n第二句'); assert.equal(d?.released, '2021-05-06'); assert.match(d?.cover ?? '', /800x800/);
  assert.deepEqual(mapPlaylist({ dirid: 201, diss_name: '我喜欢', song_cnt: 5, tid: 9 })?.id, 'qq:playlist:liked'); assert.equal(mapPlaylist({ dissid: 0, dissname: 'x' }), null);
});
test('an album arrives whole in one request', async () => {
  const { qq, asked } = service({ GetAlbumDetail: () => detail(), GetAlbumSongList: () => ({ totalNum: 2, songList: [{ songInfo: qqSong(S2, '二', { index_album: 2 }) }, { songInfo: qqSong(S1, '一') }] }) });
  const a = await qq.album(A); assert.deepEqual(a.tracks?.map((t) => t.title), ['一', '二']); assert.equal(a.trackCount, 2); assert.equal(asked[0].body, asked[1].body); assert.equal(asked[0].cookie, undefined);
  await assert.rejects(service({ GetAlbumDetail: () => 104400, GetAlbumSongList: () => 104400 }).qq.album(A), code('gone', /这张专辑/)); await assert.rejects(service({ GetAlbumDetail: () => 500001 }).qq.album(A), code('busy'));
});
test('a long album is read to its end', async () => {
  const mid = (i: number) => `00${String(i).padStart(12, '0')}`; const { qq } = service({ GetAlbumDetail: () => detail(), GetAlbumSongList: (p) => ({ totalNum: 340, songList: Array.from({ length: p.begin ? 40 : 300 }, (_, i) => ({ songInfo: qqSong(mid(Number(p.begin) + i), `第${i}`, { index_album: Number(p.begin) + i + 1 }) })) }) });
  assert.equal((await qq.album(A)).tracks?.length, 340);
});
test('search asks page one as page one', async () => {
  const { qq, asked } = service({ DoSearchForQQMusicDesktop: (p) => ({ body: { album: { list: [row(A, '纸船'), row(A, '纸船')] }, song: { list: [qqSong(S1, '一')] } }, meta: { sum: 61, nextpage: Number(p.page_num) + 1 } }) });
  const r = await qq.search('album', '纸船', 0); assert.equal(r.albums.length, 1, 'no doubles'); assert.equal(r.more, true); assert.equal(asked[0].param?.page_num, 1); assert.equal(asked[0].param?.search_type, 2);
  assert.equal((await qq.search('track', '纸船', 2)).more, false); assert.equal(asked[1].param?.search_type, 0);
});
test('a refused search backs off, then answers from suggestions', async () => {
  const { qq, asked, later } = service({
    DoSearchForQQMusicDesktop: (_p, n) => (n < 3 ? 2001 : { body: { album: { list: [row(A, '纸船')] } }, meta: { sum: 1, nextpage: -1 } }),
    'smartbox_new.fcg': () => ({ code: 0, data: { album: { itemlist: [{ mid: A }] }, song: { itemlist: [{ mid: S2 }, { mid: S1 }] }, singer: { itemlist: [{ mid: '003singersinge', name: '南屏' }] } } }),
    GetAlbumDetail: () => detail(), CgiGetTrackInfo: () => ({ tracks: [qqSong(S1, '一'), qqSong(S2, '二')] }), GetAlbumList: (p) => ({ total: 31, albumList: [row(A, '纸船'), row(p.begin ? '000albumalbum3' : '000albumalbum2', '别的')] }),
  });
  const count = (n: string) => asked.filter((a) => a.name === n).length;
  const r = await qq.search('album', '南屏', 0); assert.deepEqual(r.albums.map((a) => a.title), ['纸船', '别的']); assert.equal(r.partial, true); assert.equal(r.more, true); assert.equal(count('DoSearchForQQMusicDesktop'), 2, 'both request forms were tried');
  assert.notDeepEqual(Object.keys(asked[0].body!), Object.keys(asked[1].body!));
  assert.deepEqual((await qq.search('track', '南屏', 0)).tracks.map((t) => t.title), ['二', '一']); assert.equal(count('DoSearchForQQMusicDesktop'), 2, 'no knocking while refused');
  assert.equal((await qq.search('album', '南屏', 1)).albums[1].id, 'qq:album:000albumalbum3'); await assert.rejects(qq.search('track', '南屏', 1), code('busy', /QQ 音乐有点忙/));
  later(46_000); const back = await qq.search('album', '南屏', 0); assert.equal(back.partial, undefined); assert.equal(back.albums.length, 1);
});
test('an empty page with a negative filter mark is a refusal too', async () => {
  const { qq, asked } = service({ DoSearchForQQMusicDesktop: () => ({ body: {}, meta: { sum: 0, is_filter: -9 } }), 'smartbox_new.fcg': () => ({ code: 0, data: {} }) });
  assert.deepEqual((await qq.search('album', '没有', 0)).albums, []); assert.ok(asked.some((a) => a.name === 'smartbox_new.fcg'));
});
test('sound: best file first, the right hosts, the right account', async () => {
  const vkey = (names: string[]) => (p: Record<string, unknown>) => ({ expiration: 80400, sip: ['http://ws.stream.qqmusic.qq.com/', 'http://10.0.0.1/', 'https://aqqmusic.tc.qq.com/'], midurlinfo: (p.filename as string[]).map((filename) => ({ filename, purl: names.includes(filename) ? `${filename}?vkey=v` : '', result: 0 })) });
  const ref = { media: '003mediamedia1', preview: '064previewprev', from: 84.3, to: 142.8, fee: true }, ask = (names: string[], cookie = SIGNED) => service({ CgiGetVkey: vkey(names) }, cookie);
  const best = await ask(['M800003mediamedia1.mp3', 'M500003mediamedia1.mp3', 'RS02064previewprev.mp3']).qq.stream(S1, 'lossless', ref);
  assert.equal(best.quality, '高品质'); assert.equal(best.trial, undefined); assert.equal(best.urls[0], 'https://ws.stream.qqmusic.qq.com/M800003mediamedia1.mp3?vkey=v'); assert.ok(best.urls.every((u) => !u.includes('10.0.0.1'))); assert.equal(best.expires, 1_000_000 + 80_400_000);
  const guess = ask(['F000' + S1 + '.flac']); await assert.rejects(guess.qq.stream(S1, 'high', { ...ref, preview: '' }), code('vip'), 'lossless is not taken when high was asked for'); assert.ok(!(guess.asked[0].param?.filename as string[]).some((f) => f.startsWith('F000')));
  const trial = await ask(['RS02064previewprev.mp3']).qq.stream(S1, 'high', ref); assert.deepEqual(trial.trial, { from: 84.3, to: 142.8 });
  const signed = ask(['M500003mediamedia1.mp3']); await signed.qq.stream(S1, 'high', ref); assert.equal((signed.asked[0].body?.comm as Record<string, unknown>).authst, 'Q_H_L_key'); assert.equal(signed.asked[0].param?.uin, '123'); assert.equal(signed.asked[0].cookie, 'uin=o0123; qm_keyst=Q_H_L_key');
  await assert.rejects(ask([], '').qq.stream(S1, 'high', ref), code('login', /登录 QQ 音乐后才能放这首/)); await assert.rejects(ask([]).qq.stream(S1, 'high', ref), code('vip', /需要会员/)); await assert.rejects(ask([]).qq.stream(S1, 'high', { ...ref, fee: false }), code('region'));
  await assert.rejects(service({ CgiGetVkey: () => 1000 }, SIGNED).qq.stream(S1, 'high', ref), code('login', /过期/));
  const bare = service({ CgiGetVkey: vkey(['M500003mediamedia1.mp3']), CgiGetTrackInfo: () => ({ tracks: [qqSong(S1, '一')] }) }, SIGNED); assert.equal((await bare.qq.stream(S1, 'high', {})).quality, '标准', 'the media id is looked up when the track does not carry it');
});
test('a playlist and the liked songs', async () => {
  const pages = { CgiGetDiss: (p: Record<string, unknown>) => ({ dirinfo: { title: '雨天', songnum: 3, picurl: 'http://qpic.y.qq.com/a/600' }, total_song_num: 3, songlist: p.song_begin ? [qqSong('001aaaaaaaaaa3', '三')] : [qqSong(S1, '一'), qqSong(S2, '二')] }) };
  const p = await service(pages).qq.playlist('955'); assert.deepEqual(p.tracks?.map((t) => t.title), ['一', '二', '三']); assert.equal(p.id, 'qq:playlist:955'); assert.equal(p.trackCount, 3);
  await assert.rejects(service(pages).qq.playlist('liked'), code('login', /看到你喜欢的歌/)); const mine = service(pages, SIGNED); await mine.qq.playlist('liked'); assert.deepEqual([mine.asked[0].param?.disstid, mine.asked[0].param?.dirid], [0, 201]);
  await assert.rejects(service({ CgiGetDiss: () => 10 }).qq.playlist('1'), code('gone', /这张歌单/));
});
test('the collection survives one missing part', async () => {
  const lists = { 'fcg_user_created_diss': () => ({ code: 0, data: { disslist: [{ tid: 5, dirid: 3, diss_name: '自己的', song_cnt: 4 }, { tid: 0, dirid: 201, diss_name: '我喜欢', song_cnt: 8 }] } }), 'fcg_get_profile_order_asset.fcg': (p: Record<string, unknown>) => (p.reqtype === '3' ? { code: 0, data: { cdlist: [{ dissid: 6, dissname: '收藏的' }] } } : { code: -5 }) };
  const m = await service(lists, SIGNED).qq.mine(); assert.deepEqual(m.playlists.map((p) => p.title), ['我喜欢', '自己的', '收藏的']); assert.deepEqual(m.albums, []);
  await assert.rejects(service({}, SIGNED).qq.mine(), code('busy')); await assert.rejects(service(lists).qq.mine(), code('login')); await assert.rejects(service({ ...lists, 'fcg_user_created_diss': () => ({ code: 1000 }) }, SIGNED).qq.mine(), code('login', /过期/));
});
test('the account', async () => {
  const { qq } = service({ 'fcg_get_profile_homepage.fcg': () => ({ code: 0, data: { creator: { nick: '屋里&amp;人', headpic: 'http://thirdqq.qlogo.cn/g?b=1' } } }), vip_login_base: () => ({ identity: { vip: 0, HugeVip: 1 } }) }, SIGNED), a = await qq.account();
  assert.ok(a.state === 'ok'); assert.equal(a.profile.name, '屋里&人'); assert.equal(a.profile.vip, true); assert.equal(a.profile.uid, '123');
  assert.equal((await service({ 'fcg_get_profile_homepage.fcg': () => ({ code: 1000 }) }, SIGNED).qq.account()).state, 'expired'); assert.equal((await service({}).qq.account()).state, 'expired');
});
test('words: QRC, plain LRC and silence', () => {
  assert.deepEqual(mapLyrics({ lyric: QRC_HEX, trans: TRANS_HEX, roma: '' }), { format: 'qrc', text: LYRIC, translation: '[00:01.00]Fold a paper boat\n[00:05.20]慢慢的水', from: 'QQ 音乐' });
  const b64 = (s: string) => Buffer.from(s).toString('base64');
  assert.equal(mapLyrics({ lyric: b64('[00:01.00]折一\n[00:02.00]只&#39;船') })?.text, "[00:01.00]折一\n[00:02.00]只'船"); assert.equal(mapLyrics({ lyric: b64('[00:00.00]此歌曲为没有填词的纯音乐，请您欣赏') })?.format, 'instrumental'); assert.equal(mapLyrics({ lyric: '' }), null); assert.equal(mapLyrics({ lyric: 'AB'.repeat(16) }), null, 'damaged data is no lyric');
});
