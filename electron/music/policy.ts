// Which hosts the cabin talks to for sound and pictures, and which pages the sign-in window may show.
import type { OnlineSource } from '../../src/shared/types.ts';

const AUDIO = ['qqmusic.qq.com', 'music.tc.qq.com', 'aqqmusic.tc.qq.com', 'music.126.net', 'music.163.com'];
const COVERS = ['y.gtimg.cn', 'y.qq.com', 'music.126.net', 'qpic.cn', 'qlogo.cn'];
const PAGES: Record<OnlineSource, string[]> = {
  // QQ and WeChat both sign in on qq.com.
  qq: ['qq.com'],
  // NetEase's own accounts, then the services it lets people sign in with.
  netease: ['163.com', 'netease.com', '126.com', 'graph.qq.com', 'ptlogin2.qq.com', 'open.weixin.qq.com', 'api.weibo.com', 'passport.weibo.com', 'passport.weibo.cn', 'login.sina.com.cn', 'passport.sina.cn'],
};

const under = (host: string, list: string[]) => list.some((h) => host === h || host.endsWith(`.${h}`));
function web(url: string, protocols: string[]): URL | null {
  try {
    const u = new URL(url);
    return protocols.includes(u.protocol) && !u.username && !u.password && !u.port ? u : null;
  } catch { return null; }
}

/** Both services still hand out plain http links for sound. */
export const isAudioUrl = (url: string): boolean => { const u = web(url, ['https:', 'http:']); return !!u && under(u.hostname, AUDIO); };
export const isCoverUrl = (url: string): boolean => { const u = web(url, ['https:']); return !!u && under(u.hostname, COVERS); };
export const isLoginUrl = (source: OnlineSource, url: string): boolean => { const u = web(url, ['https:']); return !!u && under(u.hostname, PAGES[source]); };
export const ownsCookie = (source: OnlineSource, domain: string): boolean => under(domain.replace(/^\./, '').toLowerCase(), source === 'qq' ? ['qq.com'] : ['163.com', 'netease.com']);

const proxied = (url: string): string | undefined => (isCoverUrl(url) ? `cabin://img/?u=${encodeURIComponent(url)}` : undefined);

/** Lists get 500 px, an opened album 800 px: the same picture later lies on the turntable. */
export type CoverSize = 500 | 800;
export const qqCover = (mid: string, size: CoverSize): string | undefined =>
  (/^[A-Za-z\d_]{6,48}$/.test(mid) ? proxied(`https://y.gtimg.cn/music/photo_new/T002R${size}x${size}M000${mid}.jpg`) : undefined);
export const neteaseCover = (url: string, size: CoverSize): string | undefined => {
  const base = url.replace(/^http:/, 'https:').split('?')[0];
  return base ? proxied(`${base}?param=${size}y${size}`) : undefined;
};
/** Playlist covers and avatars, which may live anywhere the service keeps pictures. */
export const anyCover = (url: string): string | undefined => {
  const u = url.startsWith('//') ? `https:${url}` : url.replace(/^http:/, 'https:');
  return proxied(u);
};
