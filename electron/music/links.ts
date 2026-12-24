// Share links people paste into the search box.
import type { OnlineSource } from '../../src/shared/types.ts';
import type { Fetch } from './http.ts';

export interface Link { source: OnlineSource; kind: 'album' | 'track' | 'playlist'; id: string }

const NETEASE = /(^|\.)music\.163\.com$/, QQ = /(^|\.)y\.qq\.com$/, SHORT = /^(163cn\.tv|c\d*\.y\.qq\.com|url\.cn)$/;
export const findUrl = (text: string): string | undefined => /https?:\/\/[^\s<>"'，。；！？）】]+/i.exec(text)?.[0];

export function readLink(text: string): Link | null {
  let url: URL;
  try { url = new URL(findUrl(text)?.replace('/#/', '/') ?? ''); } catch { return null; }
  const path = url.pathname, q = url.searchParams;
  if (NETEASE.test(url.hostname)) {
    const id = q.get('id') ?? /\/(\d{1,20})(?:\/|$)/.exec(path)?.[1] ?? '';
    const kind = /album/.test(path) ? 'album' : /song/.test(path) ? 'track' : /playlist/.test(path) ? 'playlist' : null;
    return kind && /^\d{1,20}$/.test(id) ? { source: 'netease', kind, id } : null;
  }
  if (QQ.test(url.hostname)) {
    const album = /\/album(?:Detail)?\/([A-Za-z\d]+)/i.exec(path)?.[1] ?? q.get('albummid') ?? q.get('albumMid') ?? (/album/i.test(path) ? q.get('albumId') ?? q.get('albumid') ?? q.get('id') : null);
    if (album && /^[A-Za-z\d]{1,32}$/.test(album)) return { source: 'qq', kind: 'album', id: album };
    const song = /\/song(?:Detail)?\/([A-Za-z\d]{14})/i.exec(path)?.[1] ?? q.get('songmid');
    if (song && /^[A-Za-z\d]{14}$/.test(song)) return { source: 'qq', kind: 'track', id: song };
    const list = /\/playlist\/(\d+)/.exec(path)?.[1] ?? q.get('disstid') ?? (/playlist|taoge/i.test(path) ? q.get('id') : null);
    if (list && /^\d{1,20}$/.test(list)) return { source: 'qq', kind: 'playlist', id: list };
  }
  return null;
}

/** Follows a short link by its Location headers only, and only among the two services' own hosts. */
export async function followLink(text: string, fetch: Fetch): Promise<Link | null> {
  let url = findUrl(text)?.replace(/^http:/i, 'https:');
  for (let hop = 0; url && hop < 5; hop++) {
    const link = readLink(url);
    if (link) return link;
    const host = new URL(url).hostname;
    if (!SHORT.test(host) && !NETEASE.test(host) && !QQ.test(host)) return null;
    const r = await fetch(url, { redirect: 'manual', credentials: 'omit', signal: AbortSignal.timeout(8000) }).catch(() => null);
    void r?.body?.cancel().catch(() => {});
    const to = r?.headers.get('location');
    url = to ? new URL(to, url).href.replace(/^http:/, 'https:') : undefined;
  }
  return null;
}
