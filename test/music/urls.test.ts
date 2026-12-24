import test from 'node:test';
import assert from 'node:assert/strict';
import { cookieHeader, parseCookies, qqKey, qqUin, signedIn } from '../../electron/music/cookies.ts';
import { followLink, readLink } from '../../electron/music/links.ts';
import { anyCover, isAudioUrl, isCoverUrl, isLoginUrl, neteaseCover, ownsCookie, qqCover } from '../../electron/music/policy.ts';
import { readId } from '../../electron/music/provider.ts';
import { readStreamUrl, streamUrl } from '../../electron/music/stream.ts';

test('sound comes from the two services only', () => {
  for (const ok of ['https://aqqmusic.tc.qq.com/a.mp3', 'http://ws.stream.qqmusic.qq.com/a.flac', 'https://m801.music.126.net/x.mp3', 'https://isure.stream.qqmusic.qq.com/a']) assert.ok(isAudioUrl(ok), ok);
  for (const no of ['https://qqmusic.qq.com.evil.test/a', 'https://evilmusic.126.net/a', 'https://x.tc.qq.com/a', 'https://user@m8.music.126.net/a', 'https://m8.music.126.net:8080/a', 'file:///etc/hosts', 'http://127.0.0.1/a', '']) assert.ok(!isAudioUrl(no), no);
});
test('covers travel through the cabin at a good size', () => {
  const real = (u?: string) => new URL(u ?? '').searchParams.get('u');
  assert.equal(real(qqCover('000MkMni19ClKG', 800)), 'https://y.gtimg.cn/music/photo_new/T002R800x800M000000MkMni19ClKG.jpg');
  assert.equal(real(neteaseCover('http://p1.music.126.net/a==/1.jpg?param=130y130', 500)), 'https://p1.music.126.net/a==/1.jpg?param=500y500');
  assert.ok(qqCover('000MkMni19ClKG', 500)?.startsWith('cabin://img/?u=https%3A%2F%2F')); assert.equal(real(anyCover('//qpic.y.qq.com/a/600')), 'https://qpic.y.qq.com/a/600');
  assert.equal(qqCover('', 800), undefined); assert.equal(qqCover('../../x', 800), undefined); assert.equal(neteaseCover('', 800), undefined); assert.equal(anyCover('https://evil.test/a.jpg'), undefined);
  assert.ok(!isCoverUrl('http://y.gtimg.cn/a.jpg')); assert.ok(!isCoverUrl('https://y.gtimg.cn.evil.test/a.jpg'));
});
test('the sign-in window stays with the service and its identity providers', () => {
  assert.ok(isLoginUrl('qq', 'https://xui.ptlogin2.qq.com/cgi-bin/xlogin')); assert.ok(isLoginUrl('qq', 'https://open.weixin.qq.com/connect/qrconnect')); assert.ok(isLoginUrl('netease', 'https://music.163.com/#/login')); assert.ok(isLoginUrl('netease', 'https://graph.qq.com/oauth2.0/show'));
  for (const no of ['http://music.163.com/', 'https://www.qq.com/', 'https://163.com.evil.test/', 'javascript:alert(1)', 'file:///x']) assert.ok(!isLoginUrl('netease', no), no);
  assert.ok(!isLoginUrl('qq', 'https://music.163.com/')); assert.ok(ownsCookie('qq', '.y.qq.com')); assert.ok(!ownsCookie('qq', '.163.com')); assert.ok(!ownsCookie('netease', 'notnetease.com'));
});
test('cookies are read without their attributes', () => {
  const jar = parseCookies('uin=o0123456; Path=/; qm_keyst=Q_H_L_abc; Expires=Wed, 01 Jan 2030 00:00:00 GMT; empty=; HttpOnly');
  assert.deepEqual(jar, { uin: 'o0123456', qm_keyst: 'Q_H_L_abc' }); assert.equal(qqUin(jar), '123456'); assert.equal(qqKey(jar), 'Q_H_L_abc'); assert.equal(cookieHeader({ a: '1', b: '' }), 'a=1');
  assert.equal(qqUin({ login_type: '2', wxuin: '0998', uin: '1' }), '998');
  assert.ok(signedIn.qq('uin=1; qqmusic_key=k')); assert.ok(!signedIn.qq('uin=1; p_skey=web-only')); assert.ok(signedIn.netease('MUSIC_U=x')); assert.ok(!signedIn.netease('MUSIC_A=guest'));
});
test('share links', () => {
  const at = (s: string) => { const l = readLink(s); return l && `${l.source} ${l.kind} ${l.id}`; };
  assert.equal(at('https://music.163.com/#/album?id=34780579&userid=1'), 'netease album 34780579'); assert.equal(at('分享单曲《纸船》https://music.163.com/song/1910486894/?userid=2（来自网易云音乐）'), 'netease track 1910486894');
  assert.equal(at('https://y.music.163.com/m/playlist?id=3778678'), 'netease playlist 3778678'); assert.equal(at('https://y.qq.com/n/ryqq/albumDetail/000MkMni19ClKG'), 'qq album 000MkMni19ClKG');
  assert.equal(at('https://i.y.qq.com/v8/playsong.html?songmid=0039MnYb0qxYhV'), 'qq track 0039MnYb0qxYhV'); assert.equal(at('https://i.y.qq.com/n2/m/share/details/taoge.html?id=9551322102'), 'qq playlist 9551322102');
  assert.equal(at('https://evil.test/album?id=1'), null); assert.equal(at('纸船'), null); assert.equal(at('https://music.163.com/#/artist?id=1'), null);
});
test('short links are followed inside the two services only', async () => {
  const asked: string[] = [], go = (map: Record<string, string>) => async (u: string) => { asked.push(u); return new Response(null, map[u] ? { status: 302, headers: { location: map[u] } } : { status: 200 }); };
  assert.deepEqual(await followLink('http://163cn.tv/AbC', go({ 'https://163cn.tv/AbC': 'http://y.music.163.com/m/album?id=9' })), { source: 'netease', kind: 'album', id: '9' });
  assert.deepEqual(asked, ['https://163cn.tv/AbC']);
  asked.length = 0; assert.equal(await followLink('https://c6.y.qq.com/base/fcgi-bin/u?__=x', go({ 'https://c6.y.qq.com/base/fcgi-bin/u?__=x': 'https://evil.test/album?id=9' })), null); assert.equal(asked.length, 1, 'the foreign host is never asked');
  assert.equal(await followLink('https://evil.test/x', go({})), null); assert.equal(asked.length, 1);
});
test('ids and stream addresses', () => {
  assert.deepEqual(readId('qq:album:000MkMni19ClKG', 'album'), { source: 'qq', id: '000MkMni19ClKG' }); assert.deepEqual(readId('netease:42'), { source: 'netease', id: '42' }); assert.equal(readId('qq:album:000MkMni19ClKG'), null); assert.equal(readId('local:42'), null); assert.equal(readId('qq:../x'), null);
  const url = streamUrl('qq', '0039MnYb0qxYhV', 'high', { media: '003Qui1q2u1Zho', fee: false, song: 97773, why: 'vip' });
  assert.equal(url, 'cabin://stream/qq/0039MnYb0qxYhV?q=high&media=003Qui1q2u1Zho&song=97773');
  assert.deepEqual(readStreamUrl(url), { source: 'qq', id: '0039MnYb0qxYhV', quality: 'high', ref: { media: '003Qui1q2u1Zho', song: '97773' } });
  for (const no of ['cabin://stream/qq/a%2Fb?q=high', 'cabin://img/qq/abc?q=high', 'cabin://stream/spotify/abc?q=high', 'cabin://stream/qq/abc?q=best', 'nonsense']) assert.equal(readStreamUrl(no), null, no);
});
