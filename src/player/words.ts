// What went wrong, in words a listener can act on.
import type { MusicErrorCode, Track } from '../shared/types.ts';

const CODES: MusicErrorCode[] = ['login', 'vip', 'region', 'gone', 'busy', 'offline', 'unsupported', 'unknown'];
export function codeOf(e: unknown): MusicErrorCode {
  const c = (e as { code?: unknown } | null)?.code;
  return CODES.includes(c as MusicErrorCode) ? (c as MusicErrorCode) : 'unknown';
}
const SITE: Partial<Record<Track['source'], string>> = { qq: 'QQ 音乐', netease: '网易云' };
export const isOnline = (t: Track) => t.source === 'qq' || t.source === 'netease';
export function explain(code: MusicErrorCode, t: Track): string {
  const site = SITE[t.source] ?? '', mid = /^\w/.test(site) ? ` ${site}` : site; // Latin letters keep their distance from the characters before them
  switch (code) {
    case 'login': return `登录${mid || '账号'}后才能听这首`;
    case 'vip': return `这首要${mid}会员才能听`;
    case 'region': return '这首在你所在的地区听不了';
    case 'gone': return isOnline(t) ? `${site}已经下架了这首` : '找不到这个文件，可能被移走或改名了';
    case 'busy': return `${site || '对方'}没有回应，过一会儿再试`;
    case 'offline': return '网络断了，连上再放';
    case 'unsupported': return '这个文件的格式放不了';
    default: return '这首放不出来';
  }
}
/** The shell knows more than the code: that an album has to be bought, or that a member was given nothing. */
export const said = (e: unknown): string | undefined => { const c = codeOf(e), m = (e as { message?: unknown } | null)?.message; return (c === 'vip' || c === 'busy') && typeof m === 'string' && /\p{Script=Han}/u.test(m) ? m : undefined; };
export function stopped(code: MusicErrorCode): string {
  if (code === 'offline') return '网络断了，连上就接着放';
  if (code === 'login') return '接连几首都要登录才能听，先停在这里';
  return '接连几首都放不出来，先停在这里';
}
export const trialOver = (t: Track, seconds: number) => `这首只能试听 ${Math.round(seconds)} 秒，${SITE[t.source] ?? ''}会员可以听完`;
