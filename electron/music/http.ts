import { MusicError, fail, networkError } from './errors.ts';

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export interface Reply { status: number; text: string; headers: Headers }
export interface Ask extends RequestInit {
  /** Named in the error message. */
  who: string;
  timeout?: number;
}

const MAX_CHARS = 12_000_000;
export const DESKTOP_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36';

/** One request with a deadline. Resolves for 2xx and 404, rejects with a MusicError otherwise. */
export async function ask(fetch: Fetch, url: string, { who, timeout = 8000, ...init }: Ask): Promise<Reply> {
  let status: number, text: string, headers: Headers;
  try {
    const r = await fetch(url, { credentials: 'omit', redirect: 'follow', ...init, signal: AbortSignal.timeout(timeout) });
    ({ status, headers } = r);
    text = await r.text();
  } catch (error) { throw networkError(error, who); }
  if (text.length > MAX_CHARS) throw new MusicError('unknown', `${who}的回答读不了，过一会儿再试`);
  if (status === 404 || (status >= 200 && status < 300)) return { status, text, headers };
  throw fail.busy(who, new Error(`HTTP ${status}`));
}

export const sleep = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms); });

/** Starts jobs one after another with a pause between starts. Playback goes to the front of the line. */
export function createQueue(gap: number, now: () => number = Date.now, wait: (ms: number) => Promise<void> = sleep) {
  const line: (() => void)[] = [];
  let next = 0, running = false;
  async function run() {
    if (running) return;
    running = true;
    while (line.length) {
      const pause = next - now();
      if (pause > 0) await wait(pause);
      next = now() + gap;
      line.shift()?.();
    }
    running = false;
  }
  return function add<T>(job: () => Promise<T>, urgent = false): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const start = () => { job().then(resolve, reject); };
      if (urgent) line.unshift(start); else line.push(start);
      void run();
    });
  };
}
