import type { MusicErrorCode, OnlineSource } from '../../src/shared/types.ts';

export const SOURCE_NAME: Record<OnlineSource, string> = { qq: 'QQ 音乐', netease: '网易云音乐' };

/** The message is written for the listener and shown as it is. */
export class MusicError extends Error {
  readonly code: MusicErrorCode;
  constructor(code: MusicErrorCode, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'MusicError';
    this.code = code;
  }
}

/** Chinese text needs a space only before Latin letters: 登录 QQ 音乐 but 登录网易云音乐. */
const after = (text: string, name: string) => (/^[\w]/.test(name) ? `${text} ${name}` : text + name);

export const fail = {
  signIn: (s: OnlineSource) => new MusicError('login', `${after('登录', SOURCE_NAME[s])}后才能放这首`),
  signInFor: (s: OnlineSource, what: string) => new MusicError('login', `${after('登录', SOURCE_NAME[s])}后才能${what}`),
  expired: (s: OnlineSource) => new MusicError('login', `${SOURCE_NAME[s]}的登录过期了，重新登录一次`),
  vip: () => new MusicError('vip', '这首歌需要会员'),
  buy: () => new MusicError('vip', '这首歌要单独购买专辑才能放'),
  region: () => new MusicError('region', '这首歌在你所在的地区放不了'),
  gone: (what = '这首歌') => new MusicError('gone', `${what}已经下架，或者找不到了`),
  busy: (name: string, cause?: unknown) => new MusicError('busy', `${name}有点忙，过一会儿再试`, cause),
  silent: (name: string, cause?: unknown) => new MusicError('busy', `${name}没有回应，过一会儿再试`, cause),
  offline: (name: string, cause?: unknown) => new MusicError('offline', `${after('连不上', name)}，看看网络`, cause),
  unsupported: () => new MusicError('unsupported', '这个文件的格式放不了'),
  unknown: (cause?: unknown) => new MusicError('unknown', '没能放出来，换一首试试', cause),
};

/** What went wrong on the wire, in words. Node, undici and Chromium all describe it differently. */
export function networkError(error: unknown, name: string): MusicError {
  if (error instanceof MusicError) return error;
  const e = error as { name?: string; message?: string; code?: string; cause?: { code?: string } } | undefined;
  const text = `${e?.name ?? ''} ${e?.message ?? ''} ${e?.code ?? ''} ${e?.cause?.code ?? ''}`;
  if (/TimeoutError|AbortError|timed?[ _-]?out|TIMEDOUT/i.test(text)) return fail.silent(name, error);
  return fail.offline(name, error);
}

/** Anything thrown, as a MusicError. */
export const asMusicError = (error: unknown): MusicError => (error instanceof MusicError ? error : fail.unknown(error));

/** Electron drops custom fields of an Error that crosses IPC, so send this instead. */
export function describeError(error: unknown): { code: MusicErrorCode; message: string } {
  const e = asMusicError(error);
  return { code: e.code, message: e.message };
}
