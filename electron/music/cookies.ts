// Cookie headers as plain maps. Values never leave the main process and are never logged.
export type Jar = Record<string, string>;

const ATTRIBUTES = new Set(['path', 'domain', 'expires', 'max-age', 'samesite', 'secure', 'httponly', 'priority', 'partitioned']);

export function parseCookies(header: string): Jar {
  const jar: Jar = {};
  for (const part of header.split(/[;\r\n]/)) {
    const at = part.indexOf('=');
    if (at < 1) continue;
    const key = part.slice(0, at).trim(), value = part.slice(at + 1).trim();
    if (/^[\w.-]+$/.test(key) && value && !ATTRIBUTES.has(key.toLowerCase())) jar[key] = value;
  }
  return jar;
}

export const cookieHeader = (jar: Jar): string => Object.entries(jar).filter(([, v]) => v !== '').map(([k, v]) => `${k}=${v}`).join('; ');

const digits = (v: string | undefined) => (v ?? '').replace(/\D/g, '').replace(/^0+/, '');

/** The QQ number (or WeChat uin) the login belongs to. */
export const qqUin = (jar: Jar): string => digits(Number(jar.login_type) === 2 ? jar.wxuin || jar.uin || jar.p_uin : jar.uin || jar.qqmusic_uin || jar.wxuin || jar.p_uin);
/** Only these keys open the music service. A web login alone (p_skey, skey) does not. */
export const qqKey = (jar: Jar): string => jar.qm_keyst || jar.qqmusic_key || jar.music_key || jar.wxskey || '';

export const signedIn = {
  qq: (header: string) => { const jar = parseCookies(header); return !!(qqUin(jar) && qqKey(jar)); },
  netease: (header: string) => !!parseCookies(header).MUSIC_U,
};
