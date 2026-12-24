// The main window's side: says what is playing, does what the small windows ask: the animals, the player and the words on the desktop.
import { bridge } from '../bridge/index.ts';
import { focus, pauseFocus, reading, resumeFocus, sayer, startBreak, stayFocus, stopFocus } from '../focus/index.tsx';
import { begin } from '../focus/begin.ts';
import { RECORDED_FROM, breakLength, waits } from '../focus/machine.ts';
import { told } from '../focus/told.ts';
import { ended, lineItem, nextItem, plan } from '../plan/index.ts';
import { goldNow, hourNow, roomLight, scene, skyAt } from '../scene/state.ts';
import { on } from '../lib/bus.ts';
import { library, toggleHeart } from '../library/index.tsx';
import { names } from '../lib/format.ts';
import { INK_TINT, tintOf } from '../lib/tint.ts';
import { nav, roomOf } from '../app/nav.ts';
import { findLyrics, lyrics, reloadLyrics } from '../lyrics/index.tsx';
import { current, cycleRepeat, jump, levels, next, playTracks, player, position, prev, seek, setVolume, toggle, toggleMute, toggleShuffle } from '../player/index.ts';
import { AHEAD, type FromFloat, type Here, type More, type Next, type ToFloat } from '../float/protocol.ts';
import { floats, initFloats, out } from '../float/state.ts';
import type { Small } from '../float/shape.ts';
import { initPets, outside, pets } from './pets.ts';
import { CHANNEL, changed, onward, wordsOf, type Command, type FromMini, type MiniState } from './protocol.ts';

export function initMiniHost(): void {
  initPets(); initFloats(); if (typeof BroadcastChannel === 'undefined') return;
  const ch = new BroadcastChannel(CHANNEL), say = (m: ToFloat) => ch.postMessage(m), heard: Record<'mini' | Small, number> = { mini: 0, player: 0, words: 0 }, fades: Partial<Record<Small, ReturnType<typeof setTimeout>>> = {};
  let last: MiniState | null = null, tint = INK_TINT, tinted: string | undefined, queued = false, done: MiniState['done'] = null, pulse: ReturnType<typeof setInterval> | undefined, quiet: ReturnType<typeof setTimeout> | undefined;
  const here = (who: 'mini' | Small) => Date.now() - heard[who] < 20_000, open = () => here('mini') || afloat(), afloat = () => here('player') || here('words'); // nobody listening: nothing is built or sent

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
  const soon = () => { if (queued || !open()) return; queued = true; queueMicrotask(() => { queued = false; tell(); also(); }); };
  const words = () => { if (!here('mini')) return; const l = lyrics.get(); say({ t: 'words', trackId: l.trackId, lines: l.status === 'ok' && l.data && l.data.kind !== 'plain' ? l.data.lines : [], offset: l.offset, translation: l.translation }); };

  // What only the player and the words need: how it is set, all the words of the song, and what comes next.
  let sent: string | null = null, listed: string | null = null;
  const place = (): Here => {
    const s = scene.get(), h = hourNow(s.hour), light = roomLight(h), sky = skyAt(h), f = focus.get(), works = f.mode === 'focus' && f.pausedAt == null && !waits(f), r = (n: number) => Math.round(n * 50) / 50; // the weather changes by the hour: not every hundredth of it is worth a message
    return { id: roomOf(nav.get().view), style: s.style, light, wish: { sky: sky === 'night' ? light : sky, grey: s.grey, snow: r(s.snow), rain: r(s.rain), wind: r(s.wind), cloud: r(s.cloud), fog: r(s.fog), thunder: r(s.thunder), gold: r(goldNow(h)), white: s.white, writing: f.mode === 'idle' || works, busy: works, sleepy: h >= 1 && h < 5, travel: 1 } };
  };
  const also = (force = false) => {
    if (!afloat()) return; const p = player.get(), more: More = { t: 'more', volume: p.volume, muted: p.muted, shuffle: p.shuffle, repeat: p.repeat, loading: p.loading, floats: floats.get(), here: place() }, text = JSON.stringify(more);
    if (force || text !== sent) { sent = text; say(more); }
    if (!here('player')) return; const rows = p.queue.slice(Math.max(0, p.index), p.index + 1 + AHEAD).map((t, i) => ({ at: Math.max(0, p.index) + i, id: t.id, title: t.title, artist: names(t.artists), album: t.album, cover: t.cover })), list: Next = { t: 'next', now: p.index, rows, more: Math.max(0, p.queue.length - p.index - 1 - AHEAD) }, key = `${p.index}/${p.queue.length}/${rows.map((r) => r.id).join()}`;
    if (force || key !== listed) { listed = key; say(list); }
  };
  const sheet = () => { if (!afloat()) return; const l = lyrics.get(); say({ t: 'sheet', trackId: l.trackId, status: l.status, failed: !!l.failed, data: l.data, offset: l.offset, font: l.font, translation: l.translation, roman: l.roman }); };
  const float = (m: FromFloat): void => {
    const { who } = m; if (m.t === 'gone') { heard[who] = 0; out.set({ [who]: false }); return; }
    if (m.t === 'floats') { floats.set(m.set); soon(); return; }
    const fresh = !here(who) || m.t === 'hello'; heard[who] = Date.now(); if (!out.get()[who]) out.set({ [who]: true }); clearTimeout(fades[who]); fades[who] = setTimeout(() => { if (!here(who)) out.set({ [who]: false }); }, 20_500);
    if (m.t !== 'do') { if (fresh) { tell(true); also(true); sheet(); } else { say({ t: 'here' }); tell(); also(); } return; }
    const { what, at } = m, n = typeof at === 'number' && Number.isFinite(at) ? at : null;
    if (what === 'shuffle') toggleShuffle(); else if (what === 'repeat') cycleRepeat(); else if (what === 'mute') toggleMute(); else if (what === 'volume') { if (n != null) { if (player.get().muted && n > 0) toggleMute(); setVolume(Math.max(0, Math.min(1, n))); } }
    else if (what === 'jump') { if (n != null) jump(n); } else if (what === 'find') { bridge.window.show(); findLyrics(); } else if (what === 'again-words') reloadLyrics(); else if (what === 'translate') lyrics.set((l) => ({ translation: !l.translation })); else if (what !== 'close') act(what, n);
    soon();
  };

  ch.onmessage = (e: MessageEvent<FromMini | FromFloat>) => {
    const m = e.data; if (!m || typeof m !== 'object') return;
    if ('who' in m) { float(m); return; }
    if (m.t === 'gone') { heard.mini = 0; last = null; outside.set({ on: false }); return; }
    if (m.t === 'pets') { pets.set(m.set); soon(); return; } // the number of keys comes even after it has gone, and is no sign of life
    if (!outside.get().on) outside.set({ on: true }); clearTimeout(quiet); quiet = setTimeout(() => { if (!here('mini')) outside.set({ on: false }); }, 20_500);
    if (m.t === 'put') { heard.mini = Date.now(); void bridge.library.get().then((local) => { library.set({ local }); const ids = new Set(m.ids), all = local.tracks.filter((t) => ids.has(t.id)); if (all.length) void playTracks(all); }); return; }
    if (m.t === 'hello' || m.t === 'ping') { const fresh = !here('mini') || m.t === 'hello'; heard.mini = Date.now(); listen(); if (fresh) { tell(true); words(); } else { say({ t: 'here' }); tell(); } return; }
    if (m.t !== 'do') return;
    heard.mini = Date.now(); if (m.what === 'close') bridge.window.mini(false); else act(m.what, typeof m.at === 'number' && Number.isFinite(m.at) ? m.at : null);
    soon();
  };
  const act = (what: Exclude<Command, 'close'>, at: number | null): void => {
    if (what === 'toggle') toggle(); else if (what === 'next') next(); else if (what === 'prev') prev();
    else if (what === 'seek') { if (at != null) seek(at); }
    else if (what === 'heart') { const t = current(); if (t) toggleHeart(t); }
    else if (what === 'focus') { if (focus.get().pausedAt == null) pauseFocus(); else resumeFocus(); }
    else if (what === 'begin') { done = null; begin(); } else if (what === 'again') { done = null; begin({ again: true }); } else if (what === 'rest') { done = null; startBreak(); } else if (what === 'stay') stayFocus(); else if (what === 'stop') stopFocus(); else if (what === 'read') done = null;
    else if (what === 'show') bridge.window.show();
  };
  sayer.on.push(() => here('mini')); // whoever sits on the desktop brings the news itself
  on('focus:end', (e) => { if (e.finished && e.seconds >= RECORDED_FROM) { done = { at: Date.now(), ...wordsOf(e.note, e.seconds) }; soon(); } }); on('focus:start', () => { done = null; });
  on('break:end', () => { if (told.get().what === 'rested') { done = { at: Date.now(), what: '歇好了', time: '', rested: true }; soon(); } });
  // The beat, for the headphones: only while somebody listens there.
  const listen = () => { const on = here('mini') && player.get().playing; if (on === !!pulse) return; if (!on) { clearInterval(pulse); pulse = undefined; return; } let was = 0, at = 0; pulse = setInterval(() => { if (!here('mini') || !player.get().playing) { clearInterval(pulse); pulse = undefined; return; } const v = levels().beat, now = performance.now(); if (v > .45 && was <= .45 && now - at > 260) { at = now; say({ t: 'beat', v: Math.min(1, v) }); } was = v; }, 40); };
  pets.subscribe(soon); floats.subscribe(soon); plan.subscribe(soon); scene.subscribe(soon); nav.subscribe((s, p) => { if (s.view !== p.view) soon(); });
  player.subscribe(() => { soon(); listen(); }); focus.subscribe(soon); library.subscribe((s, p) => { if (s.hearts !== p.hearts) soon(); });
  lyrics.subscribe((s, p) => { if (s.data !== p.data || s.status !== p.status || s.trackId !== p.trackId || s.offset !== p.offset || s.translation !== p.translation) words(); if (s.data !== p.data || s.status !== p.status || s.failed !== p.failed || s.trackId !== p.trackId || s.offset !== p.offset || s.translation !== p.translation || s.roman !== p.roman || s.font !== p.font) sheet(); });
  addEventListener('pagehide', () => say({ t: 'bye' }));
}
