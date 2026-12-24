// The windows' side of the wire: what the main window has said last, a clock that runs on between its messages, and what one asks of it.
import { createStore } from '../lib/store.ts';
import { bridge } from '../bridge/index.ts';
import { hearFrom, lyrics } from '../lyrics/index.tsx';
import { CHANNEL, songTime, type MiniState } from '../mini/protocol.ts';
import type { FloatCommand, FromFloat, More, Next, Sheet, ToFloat } from './protocol.ts';
import type { Floats, Small } from './shape.ts';

/** `seen`: a window that nobody can see draws nothing. */
export interface Link { s: MiniState | null; more: More | null; sheet: Sheet | null; next: Next | null; alive: boolean; seen: boolean }
export const link = createStore<Link>({ s: null, more: null, sheet: null, next: null, alive: true, seen: true });
let ch: BroadcastChannel | undefined, me: Small = 'player';
const send = (m: FromFloat extends infer F ? F extends { who: Small } ? Omit<F, 'who'> : never : never) => { if (import.meta.env.DEV && 'asked' in window) (window.asked as (m: unknown) => void)(m); ch?.postMessage({ ...m, who: me }); };
export const ask = (what: FloatCommand, at?: number): void => send({ t: 'do', what, at });
/** What is chosen here is kept over there. It shows at once, not when the answer comes. */
export const tune = (set: Partial<Floats>): void => { const { more } = link.get(); if (more) link.set({ more: { ...more, floats: { ...more.floats, ...set } } }); send({ t: 'floats', set }); };

export const time = (): number => { const { s } = link.get(); return s ? songTime(s) : 0; };
/** How much of the song is over, 0 … 1. */
export const share = (): number => { const { s } = link.get(); return s && s.duration ? Math.max(0, Math.min(1, songTime(s) / s.duration)) : 0; };

/** Everything that is heard goes through here; the made-up songs for development too. */
export function take(m: ToFloat): void {
  if (m.t === 'bye') { link.set({ alive: false, s: null }); return; }
  link.set({ alive: true, ...(m.t === 'state' && { s: m }), ...(m.t === 'more' && { more: m }), ...(m.t === 'next' && { next: m }), ...(m.t === 'sheet' && { sheet: m }) });
  if (m.t === 'sheet') lyrics.set({ trackId: m.trackId, status: m.status, failed: m.failed, data: m.data, offset: m.offset, font: m.font, translation: m.translation, roman: m.roman, size: 1 });
}

export function connect(who: Small): () => void {
  me = who; hearFrom({ time, running: () => !!link.get().s?.playing, on: (fn) => link.subscribe((a, b) => { if (a.s !== b.s) fn(); }), go: (at) => { ask('seek', at); if (!link.get().s?.playing) ask('toggle'); } });
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('mock')) { let off = () => {}; void import('../dev/float.ts').then((m) => { off = m.pretend(take); }); return () => off(); }
  if (typeof BroadcastChannel === 'undefined') { link.set({ alive: false }); return () => {}; } ch = new BroadcastChannel(CHANNEL); let heard = Date.now();
  ch.onmessage = (e: MessageEvent<ToFloat>) => { if (!e.data || typeof e.data !== 'object') return; heard = Date.now(); take(e.data); }; send({ t: 'hello' });
  // Until the main window answers, keep knocking; after that a ping now and then shows both sides that the other is there. After sleep the silence was the computer's own.
  let n = 0, last = Date.now(); const beat = setInterval(() => { const { s, alive, seen } = link.get(), now = Date.now(); if (now - last > 4000) heard = now; last = now; if (now - heard > (s ? 11_000 : 2500) && alive) link.set({ alive: false, s: null }); if (!link.get().s) send({ t: 'hello' }); else if (++n % (seen ? 5 : 9) === 0) send({ t: 'ping' }); }, 1000);
  const bye = () => send({ t: 'gone' }), off = bridge.window.onVisible((seen) => { heard = Date.now(); link.set({ seen }); if (seen) send({ t: 'hello' }); }); addEventListener('pagehide', bye);
  return () => { clearInterval(beat); bye(); removeEventListener('pagehide', bye); off(); ch?.close(); ch = undefined; };
}
