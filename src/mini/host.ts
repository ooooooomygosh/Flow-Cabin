// The main window's side: says what is playing, does what the small window asks.
import { bridge } from '../bridge/index.ts';
import { focus, pauseFocus, reading, resumeFocus, sayer, startBreak, stayFocus, stopFocus } from '../focus/index.tsx';
import { begin } from '../focus/begin.ts';
import { RECORDED_FROM, breakLength, waits } from '../focus/machine.ts';
import { told } from '../focus/told.ts';
import { ended, lineItem, nextItem, plan } from '../plan/index.ts';
import { scene } from '../scene/state.ts';
import { on } from '../lib/bus.ts';
import { library, toggleHeart } from '../library/index.tsx';
import { names } from '../lib/format.ts';
import { INK_TINT, tintOf } from '../lib/tint.ts';
import { lyrics } from '../lyrics/index.tsx';
import { current, levels, next, playTracks, player, position, prev, seek, toggle } from '../player/index.ts';
import { initPets, outside, pets } from './pets.ts';
import { CHANNEL, changed, onward, wordsOf, type FromHost, type FromMini, type MiniState } from './protocol.ts';

export function initMiniHost(): void {
  initPets(); if (typeof BroadcastChannel === 'undefined') return;
  const ch = new BroadcastChannel(CHANNEL), say = (m: FromHost) => ch.postMessage(m);
  let heard = 0, last: MiniState | null = null, tint = INK_TINT, tinted: string | undefined, queued = false, done: MiniState['done'] = null, pulse: ReturnType<typeof setInterval> | undefined, quiet: ReturnType<typeof setTimeout> | undefined;
  const open = () => Date.now() - heard < 20_000; // nobody listening: nothing is built or sent

  const now = (): MiniState => {
    const p = player.get(), t = current(), f = focus.get(), stamp = Date.now(), r = f.mode === 'idle' ? null : reading(stamp), rung = waits(f), off = plan.get().items.find((i) => i.id === ended.get().id)?.doneAt != null;
    return {
      t: 'state', playing: p.playing && !p.loading, error: p.error?.message, at: position(), stamp, duration: p.duration || t?.duration || 0, tint: { ground: tint.ground, accent: tint.accent },
      track: t ? { id: t.id, title: t.title, album: t.album, artist: names(t.artists), cover: t.cover, hearted: library.get().hearts.some((h) => h.id === t.id) } : null,
      focus: r && f.mode !== 'idle' ? { mode: f.mode, running: f.pausedAt == null, elapsed: r.elapsed, left: r.left, stamp, note: f.note, rang: rung } : null,
      pets: pets.get(), style: scene.get().style, plan: { focus: f.countUp ? 0 : f.focusMin, rest: breakLength(f.round + (f.mode === 'focus' && r && r.elapsed >= (f.length ?? 900) ? 1 : 0), f).minutes, next: lineItem()?.title ?? (f.note.trim() || null), again: onward(off, nextItem() != null) },
      done: rung ? { at: f.rangAt!, ...wordsOf(f.note, f.length ?? 0) } : done && stamp - done.at < 30 * 60_000 ? done : null,
    };
  };
  const tell = (force = false) => {
    const s = now(); if (force || changed(last, s)) { last = s; say(s); }
    const src = current()?.cover; if (src !== tinted) { tinted = src; void tintOf(src).then((c) => { if (tinted === src) { tint = c; soon(); } }, () => {}); }
  };
  // A microtask, not a timer: timers crawl while this window is hidden, which is exactly when the small one is up.
  const soon = () => { if (queued || !open()) return; queued = true; queueMicrotask(() => { queued = false; tell(); }); };
  const words = () => { if (!open()) return; const l = lyrics.get(); say({ t: 'words', trackId: l.trackId, lines: l.status === 'ok' && l.data && l.data.kind !== 'plain' ? l.data.lines : [], offset: l.offset, translation: l.translation }); };

  ch.onmessage = (e: MessageEvent<FromMini>) => {
    const m = e.data; if (!m || typeof m !== 'object') return;
    if (m.t === 'gone') { heard = 0; last = null; outside.set({ on: false }); return; }
    if (m.t === 'pets') { pets.set(m.set); soon(); return; } // the number of keys comes even after it has gone, and is no sign of life
    if (!outside.get().on) outside.set({ on: true }); clearTimeout(quiet); quiet = setTimeout(() => { if (!open()) outside.set({ on: false }); }, 20_500);
    if (m.t === 'put') { heard = Date.now(); void bridge.library.get().then((local) => { library.set({ local }); const ids = new Set(m.ids), all = local.tracks.filter((t) => ids.has(t.id)); if (all.length) void playTracks(all); }); return; }
    if (m.t === 'hello' || m.t === 'ping') { const fresh = !open() || m.t === 'hello'; heard = Date.now(); listen(); if (fresh) { tell(true); words(); } else { say({ t: 'here' }); tell(); } return; }
    if (m.t !== 'do') return;
    heard = Date.now();
    if (m.what === 'toggle') toggle(); else if (m.what === 'next') next(); else if (m.what === 'prev') prev();
    else if (m.what === 'seek') { if (typeof m.at === 'number' && Number.isFinite(m.at)) seek(m.at); }
    else if (m.what === 'heart') { const t = current(); if (t) toggleHeart(t); }
    else if (m.what === 'focus') { if (focus.get().pausedAt == null) pauseFocus(); else resumeFocus(); }
    else if (m.what === 'begin') { done = null; begin(); } else if (m.what === 'again') { done = null; begin({ again: true }); } else if (m.what === 'rest') { done = null; startBreak(); } else if (m.what === 'stay') stayFocus(); else if (m.what === 'stop') stopFocus(); else if (m.what === 'read') done = null;
    else if (m.what === 'show') bridge.window.show(); else if (m.what === 'close') bridge.window.mini(false);
    soon();
  };
  sayer.on.push(open); // whoever sits on the desktop brings the news itself
  on('focus:end', (e) => { if (e.finished && e.seconds >= RECORDED_FROM) { done = { at: Date.now(), ...wordsOf(e.note, e.seconds) }; soon(); } }); on('focus:start', () => { done = null; });
  on('break:end', () => { if (told.get().what === 'rested') { done = { at: Date.now(), what: '歇好了', time: '', rested: true }; soon(); } });
  // The beat, for the headphones: only while somebody listens there.
  const listen = () => { const on = open() && player.get().playing; if (on === !!pulse) return; if (!on) { clearInterval(pulse); pulse = undefined; return; } let was = 0, at = 0; pulse = setInterval(() => { if (!open() || !player.get().playing) { clearInterval(pulse); pulse = undefined; return; } const v = levels().beat, now = performance.now(); if (v > .45 && was <= .45 && now - at > 260) { at = now; say({ t: 'beat', v: Math.min(1, v) }); } was = v; }, 40); };
  pets.subscribe(soon); plan.subscribe(soon); scene.subscribe((s, p) => { if (s.style !== p.style) soon(); });
  player.subscribe(() => { soon(); listen(); }); focus.subscribe(soon); library.subscribe((s, p) => { if (s.hearts !== p.hearts) soon(); });
  lyrics.subscribe((s, p) => { if (s.data !== p.data || s.status !== p.status || s.trackId !== p.trackId || s.offset !== p.offset || s.translation !== p.translation) words(); });
  addEventListener('pagehide', () => say({ t: 'bye' }));
}
