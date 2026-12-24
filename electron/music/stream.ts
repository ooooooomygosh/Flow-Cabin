// cabin://stream/<source>/<id>?q=…: the page plays this address, and the bytes come from the service behind it.
// The address holds everything needed to ask again, so it keeps working after a restart or once the service's own
// short-lived link has run out.
import type { MusicErrorCode, OnlineSource, Playable, Quality, Track } from '../../src/shared/types.ts';
import { MusicError, SOURCE_NAME, asMusicError, fail, networkError } from './errors.ts';
import type { Fetch } from './http.ts';
import { DESKTOP_UA } from './http.ts';
import { isAudioUrl } from './policy.ts';
import type { Provider, Upstream } from './provider.ts';

const REFERER: Record<OnlineSource, string> = { qq: 'https://y.qq.com/', netease: 'https://music.163.com/' };
const TYPES: Record<string, string> = { flac: 'audio/flac', mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', wav: 'audio/wav' };
const STATUS: Record<MusicErrorCode, number> = { login: 401, vip: 403, region: 451, gone: 404, busy: 503, offline: 502, unsupported: 415, unknown: 500 };
/** The page reads the sound with WebAudio, which needs these on every answer, errors included. */
const OPEN = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Accept-Ranges, Content-Length, Content-Range, X-Cabin-Error', 'Cache-Control': 'no-store' };
const KEEP = 60, RETRIES = 3;

export interface StreamOptions {
  fetch: Fetch;
  providers: Record<OnlineSource, Provider>;
  allowed?: (url: string) => boolean;
  now?: () => number;
  /** ms without a single byte before the connection counts as dead. */
  stall?: number;
}
interface Opened { reply: Response; start: number; total?: number; stop: () => void }

const readTotal = (h: Headers) => { const m = /^bytes (?:(\d+)-\d+|\*)\/(\d+)$/.exec(h.get('content-range') ?? ''); return m ? { start: Number(m[1] ?? 0), total: Number(m[2]) } : null; };

/** Only what the source asks back for: numbers and words as they are, true as "true", false left out. */
export function streamUrl(source: OnlineSource, id: string, quality: Quality, ref: Track['ref'] = {}): string {
  const q = new URLSearchParams({ q: quality });
  for (const [k, v] of Object.entries(ref)) if (v !== false && v !== '' && k !== 'q' && k !== 'why') q.set(k, String(v));
  return `cabin://stream/${source}/${id}?${q}`;
}
export function readStreamUrl(address: string): { source: OnlineSource; id: string; quality: Quality; ref: NonNullable<Track['ref']> } | null {
  let url: URL;
  try { url = new URL(address); } catch { return null; }
  const m = /^\/?(qq|netease)\/([A-Za-z\d]{1,32})$/.exec(url.pathname), quality = url.searchParams.get('q');
  if (url.hostname !== 'stream' || !m || (quality !== 'standard' && quality !== 'high' && quality !== 'lossless')) return null;
  const { q: _q, ...ref } = Object.fromEntries(url.searchParams);
  return { source: m[1] as OnlineSource, id: m[2], quality, ref };
}

export function createStream({ fetch, providers, allowed = isAudioUrl, now = Date.now, stall = 20_000 }: StreamOptions) {
  /** A fresh link per song, shared by the many range requests of one listening. */
  const links = new Map<string, { up: Promise<Upstream>; until: number }>();

  function link(address: string, again = false): Promise<Upstream> {
    const known = links.get(address);
    if (known && !again && now() < known.until) return known.up;
    const at = readStreamUrl(address);
    if (!at) return Promise.reject(fail.gone());
    const up = providers[at.source].stream(at.id, at.quality, at.ref).then((u) => {
      const urls = u.urls.filter(allowed);
      if (!urls.length) throw fail.unknown(new Error('no allowed host'));
      return { ...u, urls };
    });
    const entry = { up, until: Infinity };
    links.delete(address);
    links.set(address, entry);
    if (links.size > KEEP) links.delete(links.keys().next().value!);
    up.then((u) => { entry.until = Math.max(now() + 5000, u.expires - 30_000); }, () => { if (links.get(address) === entry) links.delete(address); });
    return up;
  }

  /** Asks the servers in turn. null means every one of them refused, so the link is used up. */
  async function knock(up: Upstream, source: OnlineSource, range: string | null, outer?: AbortSignal): Promise<Opened | null> {
    let trouble: unknown;
    for (const url of up.urls) {
      const control = new AbortController(), stop = () => control.abort();
      outer?.addEventListener('abort', stop, { once: true });
      const late = setTimeout(stop, 10_000);
      try {
        // A redirect would lead past the list of allowed hosts. Chromium cancels an https Referer on a plain http
        // address unless told otherwise, and some sound is still served that way.
        const reply = await fetch(url, { signal: control.signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'unsafe-url', headers: { Referer: REFERER[source], 'User-Agent': DESKTOP_UA, 'Accept-Encoding': 'identity', ...(range ? { Range: range } : {}) } });
        const type = reply.headers.get('content-type') ?? '';
        if (reply.status === 416 || ((reply.status === 200 || reply.status === 206) && !/html|json|xml/i.test(type))) {
          const part = readTotal(reply.headers), length = Number(reply.headers.get('content-length')) || undefined;
          return { reply, stop, start: reply.status === 206 ? part?.start ?? 0 : 0, total: part?.total ?? (reply.status === 200 ? length : undefined) };
        }
        stop();
        trouble = undefined;
      } catch (error) {
        if (outer?.aborted) throw error;
        trouble = error;
      } finally { clearTimeout(late); }
    }
    if (trouble) throw networkError(trouble, SOURCE_NAME[source]);
    return null;
  }

  /** Opens the song at `range`, asking the service for a new link once when the old one no longer works. */
  async function open(address: string, range: string | null, signal?: AbortSignal): Promise<Opened & { file: string }> {
    const source = readStreamUrl(address)!.source, first = link(address), used = links.get(address);
    let up = await first, got: Opened | null = null, trouble: unknown;
    try { got = await knock(up, source, range, signal); } catch (error) { if (signal?.aborted) throw error; trouble = error; }
    // Another request may have fetched the new link in the meantime.
    if (!got) { up = await link(address, links.get(address) === used); got = await knock(up, source, range, signal); }
    if (!got) { links.delete(address); throw trouble instanceof MusicError ? trouble : fail.busy(SOURCE_NAME[source]); }
    return { ...got, file: new URL(up.urls[0]).pathname };
  }

  /** The bytes, carried on from where they stopped when the connection breaks or a long pause outlives it. */
  function carry(address: string, first: Opened, length: number | undefined, signal: AbortSignal): ReadableStream<Uint8Array> {
    let at = first, reader = first.reply.body!.getReader(), sent = 0, failures = 0, over = false;
    const chunk = async () => {
      let timer: NodeJS.Timeout | undefined;
      try {
        return await Promise.race([reader.read(), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('stalled')), stall); })]);
      } finally { clearTimeout(timer); }
    };
    const end = () => { over = true; at.stop(); reader.cancel().catch(() => {}); };
    signal.addEventListener('abort', end, { once: true });
    return new ReadableStream<Uint8Array>({
      async pull(out) {
        while (!over) {
          try {
            const { done, value } = await chunk();
            if (!done) {
              if (!value.byteLength) continue;
              sent += value.byteLength;
              failures = 0;
              out.enqueue(value);
              return;
            }
            if (length === undefined || sent >= length) { over = true; out.close(); return; }
            throw new Error('cut short');
          } catch (error) {
            if (over) return;
            at.stop();
            // Without a known length there is no telling where to go on.
            if (length === undefined || ++failures > RETRIES) { over = true; out.error(error); return; }
            try {
              const next = await open(address, `bytes=${first.start + sent}-${first.start + length - 1}`, signal);
              if (over || next.reply.status !== 206 || next.start !== first.start + sent || next.total !== first.total) { next.stop(); throw new Error('another file'); }
              at = next;
              reader = next.reply.body!.getReader();
            } catch (again) { if (!over) { over = true; out.error(again); } return; }
          }
        }
      },
      cancel: end,
    }, { highWaterMark: 0 });
  }

  const problem = (error: unknown): Response => {
    const e = asMusicError(error);
    return new Response(e.message, { status: STATUS[e.code], headers: { ...OPEN, 'Content-Type': 'text/plain; charset=utf-8', 'X-Cabin-Error': e.code } });
  };

  return {
    async resolve(track: Track, source: OnlineSource, id: string, quality: Quality): Promise<Playable & { trialFrom?: number; gain?: number; peak?: number }> {
      let url = streamUrl(source, id, quality, track.ref); const known = links.has(url); let up = await link(url);
      if (known && up.trial) up = await link(url, true); // a membership bought meanwhile counts at the next press
      // A preview gets an address of its own. Chromium keeps the sound of an address and would play the piece again in place of the whole song.
      if (up.trial) { const piece = `${url}&piece=${up.trial.from}-${up.trial.to}`; links.set(piece, links.get(url)!); url = piece; }
      return {
        url, quality: up.quality,
        // A preview is a file of its own, cut from the middle: its first second is second `trialFrom` of the song.
        ...(up.trial ? { trialSeconds: Math.max(1, Math.round(up.trial.to - up.trial.from)), trialFrom: up.trial.from } : {}),
        ...(up.gain !== undefined ? { gain: up.gain } : {}), ...(up.peak !== undefined ? { peak: up.peak } : {}),
      };
    },

    async handle(req: Request): Promise<Response> {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...OPEN, 'Access-Control-Allow-Methods': 'GET, HEAD', 'Access-Control-Allow-Headers': 'Range' } });
      const range = req.headers.get('range')?.trim() || null, head = req.method === 'HEAD';
      if (!head && req.method !== 'GET') return new Response(null, { status: 405, headers: { ...OPEN, Allow: 'GET, HEAD, OPTIONS' } });
      if (!readStreamUrl(req.url)) return problem(fail.gone());
      if (range && !/^bytes=(?:\d{1,15}-\d{0,15}|-\d{1,15})$/.test(range)) return new Response(null, { status: 416, headers: OPEN });
      try {
        const got = await open(req.url, head ? 'bytes=0-0' : range, req.signal), { reply, total } = got;
        if (reply.status === 416) { got.stop(); return new Response(null, { status: 416, headers: { ...OPEN, ...(total !== undefined ? { 'Content-Range': `bytes */${total}` } : {}) } }); }
        const headers = new Headers({ ...OPEN, 'Accept-Ranges': 'bytes', 'Content-Type': TYPES[/\.(\w+)$/.exec(got.file)?.[1].toLowerCase() ?? ''] ?? reply.headers.get('content-type') ?? 'audio/mpeg' });
        if (head) { got.stop(); if (total !== undefined) headers.set('Content-Length', String(total)); return new Response(null, { status: 200, headers }); }
        const length = Number(reply.headers.get('content-length')) || undefined;
        if (length !== undefined) headers.set('Content-Length', String(length));
        if (reply.status === 206) headers.set('Content-Range', reply.headers.get('content-range') ?? '');
        return new Response(reply.body ? carry(req.url, got, length, req.signal) : null, { status: reply.status, headers });
      } catch (error) {
        return problem(req.signal.aborted ? fail.unknown(error) : error);
      }
    },

    /** Links belong to an account; drop them when it changes. */
    forget(source: OnlineSource): void { for (const k of [...links.keys()]) if (k.startsWith(`cabin://stream/${source}/`)) links.delete(k); },
  };
}
