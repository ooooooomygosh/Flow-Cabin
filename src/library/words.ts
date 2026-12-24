// Why something does not open or cannot be heard, in words a listener can act on.
import type { OnlineSource, SourceId, Track } from '../shared/types.ts';
import { codeOf } from './store.ts';

export const SOURCE: Record<SourceId, string> = { cabin: '小屋自带', local: '本地', qq: 'QQ 音乐', netease: '网易云音乐' };
export const isOnline = (s: SourceId): s is OnlineSource => s === 'qq' || s === 'netease';
const login = (s?: SourceId) => `登录${s === 'qq' ? ' QQ 音乐' : s === 'netease' ? '网易云音乐' : ''}后才能听`;
/** The shell writes its messages for the listener; anything else is explained here. */
export function explain(e: unknown, source?: SourceId): string {
  const m = (e as { message?: unknown } | null)?.message; if (typeof m === 'string' && /\p{Script=Han}/u.test(m) && m.length < 60) return m;
  return { login: login(source), vip: '要会员才能听', region: '你所在的地区听不了', gone: source === 'local' ? '文件不在电脑上了，可能被移走或改名了' : '已经下架，或者找不到了', busy: '对方有点忙，过一会儿再试', offline: '网络断了，连上再试', unsupported: '这个格式放不了', unknown: '没能打开，过一会儿再试' }[codeOf(e)];
}
/** One sentence of what did not work and why. */
export const failed = (what: string, why: string): string => `${what}，${why.replace(/^没能打开，/, '')}`;
/** Why a song is dimmed, to be read alone or after its name. null when nothing is known against it. */
export function whyNot(t: Track): string | null {
  if (t.playable !== false) return null; const r = t.ref ?? {};
  for (const k of ['why', 'reason']) if (typeof r[k] === 'string' && /\p{Script=Han}/u.test(r[k])) return r[k];
  return { login: login(t.source), vip: '要会员才能听', region: '在这个地区听不了', gone: '已经下架' }[String(r.why ?? r.reason ?? r.code)] ?? '现在听不了';
}
