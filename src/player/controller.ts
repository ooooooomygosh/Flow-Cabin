// Decides what plays. Sound itself is the engine's business, so this file runs in a test with a pretend engine and a pretend clock.
import type { Store } from '../lib/store.ts';
import type { Events } from '../lib/bus.ts';
import type { Album, MusicErrorCode, Playable, Track } from '../shared/types.ts';
import type { PlayerState } from './index.ts';
import type { Clock } from './clock.ts';
import type { Cause, Cue, DeckError, Engine } from './engine.ts';
import { EMPTY, cutAfter, following, insert, make, moved, preceding, shuffled, without, type Queue } from './queue.ts';
import { crossSeconds, levelGain, recordOf, volumeGain } from './gain.ts';
import { Heard } from './heard.ts';
import { codeOf, explain, isOnline, said, stopped, trialOver } from './words.ts';

export interface RecordChange { album: Album | null; track: Track; cover?: string; /** Aborted when the listener does something else meanwhile. */ signal?: AbortSignal }
export interface Deps {
  engine: Engine; clock: Clock;
  resolve(t: Track): Promise<Playable>;
  /** Asks an address that gave no sound what is wrong. null when it sees nothing wrong. */
  reason(url: string): Promise<MusicErrorCode | null>;
  prefs(): { crossfade: number; level: boolean; ritual: boolean };
  emit<K extends keyof Events>(k: K, e: Events[K]): void;
  /** Opens an album that came without its tracks. */
  open(a: Album): Promise<Track[]>;
  /** Asks the scene to change the record, or null when nobody is there to see it. */
  ritual(e: RecordChange): Promise<void> | null;
  online(): boolean;
  /** Play was pressed with nothing on the turntable. */
  nothing?(): void;
  random?(): number;
}
/** A song on a deck and what came with its address. All times in this file are seconds of the song; only the engine counts from the start of the file. */
interface Loaded {
  cue: Cue; url: string;
  /** Where it is, or should be while the engine cannot tell. */
  at: number;
  /** A preview is cut from the middle: it begins at second `from` and ends at second `limit` of the song. */
  from: number; limit: number | undefined;
  gain: number | undefined; peak: number | undefined;
}
interface Session extends Omit<Loaded, 'cue'> {
  track: Track; key: number; cue: Cue | null;
  /** The engine has started this cue. */
  live: boolean;
  heard: Heard | null;
  /** One fresh address per trouble. */
  mended: boolean; mending: boolean;
  /** A preview that was heard to its end. */
  over: boolean;
}
interface Ahead { key: number; track: Track; got: Loaded | null; failed: boolean; ac: AbortController; done: Promise<void> }

const PRELOAD = 25, RITUAL = 4000, SKIP = 1500, GIVE_UP = 4, STALL = 12, DOZE = 20, LONG_PAUSE = 600_000, ASLEEP = 20_000;
const trouble = (code: MusicErrorCode) => Object.assign(new Error(code), { code });
/** Where a wish lands: nothing comes before the first second of a preview, and behind its end are its last few. */
const within = (s: { from: number; limit?: number }, sec: number) => Math.max(s.from, s.limit !== undefined && sec > s.limit - 1 ? s.limit - 5 : sec);

export type Controller = ReturnType<typeof createController>;
export function createController(store: Store<PlayerState>, d: Deps) {
  const { engine, clock } = d;
  let q: Queue = EMPTY, cur: Session | null = null, ahead: Ahead | null = null;
  /** Every change of what should be playing gets a new number. Whoever comes back late with an old one stops. */
  let run = 0, load: AbortController | null = null, ask = 0, lastSkip = 0;
  let fails = 0, /** The one lying on the turntable. */ lastRecord: string | null = null, handing = false, endedLate = false;
  /** Cut off from the service in the middle of things: when to try again. 0 when not. */
  let retryAt = 0;
  let waiting: { ac: AbortController; go: () => void } | null = null;
  let stopTicks: (() => void) | null = null, skipTimer: (() => void) | null = null, slow: (() => void) | null = null, longPause: (() => void) | null = null, dozeTimer: (() => void) | null = null;
  let lastTick = 0, lastPos = 0, still = 0, dimmed = false, /** Seconds the next first sound takes to come up. 0: it is there at once. */ slowly = 0;

  const get = () => store.get(), show = (p: Partial<PlayerState>) => store.set(p);
  const showQueue = (p: Partial<PlayerState> = {}) => show({ queue: q.tracks as Track[], index: q.index, ...p });
  const position = (): number => (cur?.live && cur.cue && !cur.mending ? engine.read().position + cur.from : cur?.at ?? get().time);
  /** Of the whole song, also while only a piece of it is on the deck. */
  const lengthOf = () => (cur?.live && cur.limit === undefined ? engine.read().duration : 0) || cur?.track.duration || cur?.limit || get().duration || 0;
  /** Along the queue as if by the button: repeating one song does not hold it back. */
  const step = (from = q) => following(from, get().repeat === 'one' ? 'all' : get().repeat, false, d.random);

  /* loudness */
  /** For the current entry of `of`. Some services tell the loudness only with the address. */
  function gainOf(of: Queue, told: { gain?: number; peak?: number }): number {
    if (!d.prefs().level) return 1;
    const { tracks, index: i } = of, t = tracks[i], same = (x?: Track) => !!x && x.id !== t.id && recordOf(x) === recordOf(t);
    return levelGain(t.gain == null && t.albumGain == null ? { ...t, gain: told.gain, peak: told.peak } : t, of.home === null && (same(tracks[i - 1]) || same(tracks[i + 1])));
  }

  /* loading */
  /** The current entry of `of`, silent on a deck, waiting at second `at`. */
  async function fetchCue(of: Queue, at: number, signal: AbortSignal, again = false): Promise<Loaded> {
    const t = of.tracks[of.index], p = await d.resolve(t); if (signal.aborted) throw signal.reason;
    if (!p.url) throw trouble('gone');
    const piece = !!p.trialSeconds && p.trialSeconds < (t.duration ?? Infinity) - 2, from = (piece && p.trialFrom) || 0, limit = piece ? from + p.trialSeconds! : undefined;
    if (at < from || (limit !== undefined && at > limit - 1)) at = from; // a preview that was heard to its end starts over
    try { return { cue: await engine.cue(p.url, at - from, gainOf(of, p), signal), url: p.url, at, from, limit, gain: p.gain, peak: p.peak }; } catch (e) {
      const cause = (e as DeckError).cause as Cause | undefined; if (signal.aborted || cause === 'stopped') throw e;
      const told = await why(cause, t, p.url); if (signal.aborted) throw e;
      if (!told && !again && isOnline(t)) return fetchCue(of, at, signal, true); // the way there may have been cut, the address may have run out
      throw trouble(told ?? codeFor(cause, t));
    }
  }
  /** A deck only knows that no sound came. For an online song the service can say why. */
  const why = async (cause: Cause | undefined, t: Track, url: string): Promise<MusicErrorCode | null> => (!isOnline(t) ? null : !d.online() ? 'offline' : cause === 'timeout' ? null : d.reason(url));
  function codeFor(cause: Cause | undefined, t: Track): MusicErrorCode {
    return cause === 'format' ? 'unsupported' : cause === 'network' && !isOnline(t) ? 'gone' : cause === 'timeout' && isOnline(t) ? 'busy' : 'unknown';
  }
  /** The song is on its deck. A seek made while it was loading still counts. */
  function take(s: Session, got: Loaded, asked: number): void {
    const wish = s.at; Object.assign(s, got); if (wish !== asked) { s.at = within(s, wish); engine.seek(got.cue, s.at - s.from); }
    lastPos = s.at; still = 0; show({ time: s.at });
  }
  const busy = (on: boolean) => { slow?.(); slow = null; if (!on) show({ loading: false }); else if (!get().loading) slow = clock.after(250, () => show({ loading: true })); }; // most waits are too short to mention

  /* the life of one track */
  function open(s: Session): void {
    s.heard = new Heard(clock.now()); s.heard.tick(clock.now(), s.at); lastRecord = recordOf(s.track); d.emit('track:start', { track: s.track });
  }
  function close(finished: boolean): void {
    const s = cur; if (!s?.heard) return;
    if (get().playing) s.heard.tick(clock.now(), position());
    const h = s.heard; s.heard = null; d.emit('track:end', { track: s.track, startedAt: h.startedAt, seconds: h.seconds, finished });
  }
  function dropAhead(): void { const a = ahead; ahead = null; if (!a) return; a.ac.abort(new Error('stopped')); if (a.got) engine.drop(a.got.cue); }
  function endWait(): void { const w = waiting; waiting = null; if (w) { w.ac.abort(); w.go(); } }
  function calm(): void { endWait(); skipTimer?.(); skipTimer = null; longPause?.(); longPause = null; endedLate = false; still = 0; retryAt = 0; }
  function ticking(on: boolean): void { if (on && !stopTicks) { lastTick = clock.now(); lastPos = position(); stopTicks = clock.every(250, tick); } else if (!on) { stopTicks?.(); stopTicks = null; } }

  /** Put the current queue entry on. `put` is set when the listener chose a record, as opposed to moving along the queue. */
  async function begin(o: { at?: number; put?: { album: Album | null } } = {}): Promise<void> {
    const id = ++run, at = o.at ?? 0, quick = clock.now() - lastSkip < 450; lastSkip = clock.now();
    calm(); overslept(); handing = false; engine.unjoin(); load?.abort(new Error('stopped')); close(false);
    const track = q.tracks[q.index]; if (!track) { rest(); return; }
    const key = q.keys[q.index], ritual = o.put !== undefined && recordOf(track) !== lastRecord; if (!ritual) lastRecord = recordOf(track);
    let next: Ahead | null = null; if (ahead && ahead.key === key && !ahead.failed && at === 0 && !cur?.mending) { next = ahead; ahead = null; } else dropAhead();
    if (cur?.cue && !cur.live) engine.drop(cur.cue);
    const s: Session = (cur = { track, key, cue: null, url: '', at, from: 0, limit: undefined, gain: undefined, peak: undefined, live: false, heard: null, mended: false, mending: false, over: false });
    const ac = (load = next?.ac ?? new AbortController());
    engine.clear(ritual ? 0.7 : 0.22);
    showQueue({ playing: true, error: null, time: at, duration: track.duration ?? 0, buffered: 0 }); ticking(true); busy(true);
    const changed = ritual ? changeRecord(o.put!.album, track) : null;
    try {
      if (quick && !next) { await new Promise<void>((r) => clock.after(170, r)); if (id !== run) return; } // someone leafing through: only ask for the last one
      if (next) { await next.done; if (id !== run) { if (next.got) engine.drop(next.got.cue); return; } }
      const got = next?.got ?? await fetchCue(q, at, ac.signal);
      if (id !== run) { engine.drop(got.cue); return; }
      take(s, got, at); busy(false);
      if (changed) { await changed; if (id !== run) return; }
      if (get().playing) await sound(s);
    } catch (e) { if (id === run && cur === s) fail(e); }
  }
  /** First sound of a cue, or the first after its address was renewed. */
  async function sound(s: Session): Promise<void> {
    if (s.live || !s.cue) return; s.live = true; busy(true); hush(); // headphones may need a moment to wake up
    try { await engine.start(s.cue, s.at > 0 ? 0.12 : 0.012); } catch (e) {
      if (cur !== s) return; const cause = (e as DeckError).cause;
      if (cause === 'blocked') { s.live = false; deaf(); return; }
      if (cause !== 'stopped') { s.live = false; throw trouble(await why(cause, s.track, s.url) ?? codeFor(cause, s.track)); }
      return;
    }
    if (cur !== s) return; busy(false); rise(); if (!s.heard) open(s);
  }
  /** The fader waits at nothing only while a song starts, and comes up from its first sound on: until then it may have to be fetched, or the way to the loudspeaker opened. */
  const hush = () => { if (slowly) engine.dim(0, 0); }, rise = (seconds = slowly) => { if (slowly) engine.dim(1, seconds); slowly = 0; };
  /** The loudspeaker did not answer, or the browser wants a click first. */
  function deaf(): void { halt(); d.emit('toast', { text: '耳机或音箱没有响应，再按一次播放' }); }
  function changeRecord(album: Album | null, track: Track): Promise<void> {
    d.emit('record:change', { album, track, cover: track.cover });
    if (!d.prefs().ritual) return Promise.resolve();
    const ac = new AbortController(), asked = d.ritual({ album, track, cover: track.cover, signal: ac.signal }); if (!asked) return Promise.resolve();
    return new Promise<void>((done) => {
      const w = (waiting = { ac, go: () => { stop(); done(); } }), stop = clock.after(RITUAL, () => { if (waiting === w) waiting = null; done(); });
      const over = () => { stop(); if (waiting === w) waiting = null; done(); }; asked.then(over, over);
    });
  }
  /** The entry to go on with when this one cannot play, or null. Without a network only the songs on this machine will do. */
  function onward(cut: boolean): Queue | null {
    const online = (a: Queue | null) => !!a && isOnline(a.tracks[a.index]); let to = step();
    if (cut) for (let i = q.tracks.length; i > 0 && online(to); i--) to = step(to!);
    return !to || to.keys[to.index] === q.keys[q.index] || (cut && online(to)) ? null : to;
  }
  /** `midway`: it was already sounding. */
  function fail(e: unknown, midway = false): void {
    const s = cur!, code = codeOf(e), cut = code === 'offline', on = get().playing || retryAt > 0, last = ++fails >= GIVE_UP; endWait(); busy(false);
    if (s.cue) { engine.drop(s.cue); s.cue = null; } s.live = false;
    const words = said(e) ?? explain(code, s.track); show({ error: { code, message: words }, loading: false });
    // The service is out of reach, so the next song would fare no better. This one stays, at its second, until the service is back.
    if (midway ? cut || code === 'busy' : cut && !onward(cut)) {
      s.heard?.stop(clock.now(), s.at); if (!on) return;
      if (get().playing) { halt(); d.emit('toast', { text: cut ? stopped(code) : words }); }
      retryAt = clock.now() + Math.min(60_000, 1500 * 2 ** fails); ticking(true); return;
    }
    close(false); s.at = 0; retryAt = 0; if (!on) return;
    if (last || !onward(cut)) { halt(); if (last) d.emit('toast', { text: stopped(code) }); fails = 0; return; }
    const id = run; skipTimer = clock.after(SKIP, () => { if (id !== run) return; const to = onward(cut); if (to) { q = to; void begin(); } else halt(); }); // the queue may change until then
  }
  /** Cut off, and time to try again. The page hears of it only when it works. */
  async function rejoin(): Promise<void> {
    const s = cur!, id = run, asked = s.at, ac = (load = new AbortController()); retryAt = Infinity;
    try {
      const got = await fetchCue(q, asked, ac.signal, true); if (id !== run) { engine.drop(got.cue); return; }
      calm(); take(s, got, asked); s.mended = false; show({ error: null, playing: true }); await sound(s);
    } catch (e) { if (id === run && cur === s) fail(e, true); }
  }
  function giveUp(): void { if (!retryAt) return; run++; retryAt = 0; load?.abort(new Error('stopped')); ticking(false); }
  /** The address stopped working or the data dried up in the middle: get a new one and go on from the same second. */
  async function mend(cause: Cause): Promise<void> {
    const s = cur; if (!s || s.mending) return;
    const id = run, asked = position(), again = s.mended, ac = (load = new AbortController()); s.at = asked; s.mended = s.mending = true; handing = false; engine.unjoin(); dropAhead(); busy(true);
    engine.clear(0.03); s.cue = null; s.live = false;
    try {
      if (again) throw trouble(await why(cause, s.track, s.url) ?? codeFor(cause, s.track));
      const got = await fetchCue(q, asked, ac.signal, true); if (id !== run) { engine.drop(got.cue); return; }
      s.mending = false; take(s, got, asked); busy(false); if (get().playing) await sound(s);
    } catch (e) { if (id === run && cur === s) { s.mending = false; fail(e, true); } }
  }

  /* moving on by itself */
  function comingUp(): { q: Queue; key: number; track: Track } | null {
    if (get().sleep === 'track') return null;
    if (memo.q !== q || memo.repeat !== get().repeat) memo = { q, repeat: get().repeat, next: following(q, get().repeat, true, d.random) }; // a new shuffled round is drawn once, not on every look
    const n = memo.next; return n && { q: n, key: n.keys[n.index], track: n.tracks[n.index] };
  }
  let memo: { q: Queue | null; repeat: PlayerState['repeat']; next: Queue | null } = { q: null, repeat: 'all', next: null };
  function prepare(to: { q: Queue; key: number; track: Track }): void {
    if (ahead?.key === to.key) return; dropAhead();
    const ac = new AbortController(), a: Ahead = { key: to.key, track: to.track, got: null, failed: false, ac, done: Promise.resolve() }; ahead = a;
    a.done = fetchCue(to.q, 0, ac.signal).then((g) => { if (ac.signal.aborted) engine.drop(g.cue); else a.got = g; }, () => { a.failed = true; });
  }
  function recheck(): void { if (!ahead) return; const to = comingUp(); if (to?.key === ahead.key) return; handing = false; engine.unjoin(); dropAhead(); }
  async function hand(to: { q: Queue; key: number; track: Track }, cross: number): Promise<void> {
    const id = run, a = ahead!, got = a.got!; handing = true;
    try { await (cross > 0 ? engine.cross(got.cue, cross) : engine.join(got.cue)); } catch {
      if (id !== run || !handing) return; handing = false; if (ahead === a) { a.failed = true; engine.drop(got.cue); a.got = null; } if (endedLate) over(); return;
    }
    if (id !== run) return;
    handing = false; endedLate = false; close(true); run++; load?.abort(); load = a.ac; ahead = null; const now = comingUp(); q = now?.key === a.key ? now.q : to.q; fails = 0; still = 0; lastPos = got.at;
    cur = { ...got, track: a.track, key: a.key, live: true, heard: null, mended: false, mending: false, over: false };
    showQueue({ error: null, loading: false, time: got.at, duration: lengthOf(), buffered: engine.read().buffered + got.from }); open(cur);
  }
  /** The track ran to its end without a hand-over. */
  function over(): void {
    const s = cur; if (!s) return;
    if (s.limit !== undefined) { trial(s); return; }
    if (get().sleep === 'track') { close(true); q = (get().repeat !== 'one' && step()) || q; doze(); rest(); return; }
    const to = comingUp(); close(true); fails = 0;
    if (!to) { rest(0); return; }
    q = to.q; void begin();
  }
  /** Stop with an entry of the queue ready to be started again. */
  function rest(index = q.index): void {
    run++; calm(); load?.abort(new Error('stopped')); dropAhead(); engine.clear(0.12); if (cur?.cue && !cur.live) engine.drop(cur.cue); cur = null; ticking(false); busy(false); rise(0.01);
    q = q.tracks.length ? { ...q, index } : EMPTY; laid(); showQueue({ playing: false, time: 0, duration: q.tracks[index]?.duration ?? 0, buffered: 0 });
  }
  /** The scene has put the record of the current entry down by itself. */
  function laid(): void { const t = q.tracks[q.index]; lastRecord = t ? recordOf(t) : null; }
  function trial(s: Session): void { const sec = s.limit! - s.from; s.over = true; halt(); if (get().sleep === 'track') doze(); d.emit('toast', { text: trialOver(s.track, sec), action: { label: '下一首', run: next } }); }

  /* four times a second */
  function tick(): void {
    const s = cur, now = clock.now(), gap = now - lastTick; lastTick = now; if (!s) return;
    if (retryAt) { if (gap > ASLEEP) giveUp(); else if (now >= retryAt && d.online()) void rejoin(); return; }
    if (!get().playing || !s.live || s.mending) return;
    const p = position(); s.heard?.tick(now, p);
    // The laptop was closed. Nobody expects music when it is opened again.
    if (gap > ASLEEP && p - lastPos < 2) { lastPos = p; pause(); overslept(); return; }
    still = p > lastPos + 0.02 || p < lastPos - 0.3 ? 0 : still + gap / 1000; lastPos = p;
    if (still > STALL) { still = 0; void mend('timeout'); return; }
    if (s.heard && s.heard.seconds > 0 && p > s.at + 10) { s.mended = false; fails = 0; }
    const len = lengthOf(), buffered = engine.read().buffered + s.from, end = s.limit ?? len; show({ time: p, duration: len, buffered });
    const left = end - p, sleep = get().sleep; if (typeof sleep === 'number' && sleep <= now) { pause(); doze(); return; } // its own timer is late when the laptop was closed for a while
    if (sleep !== null && !dimmed) { const t = sleep === 'track' ? left : (sleep - now) / 1000, f = sleep === 'track' ? Math.min(DOZE, (end - s.from) / 3) : DOZE; if (t <= f && t > 0) { dimmed = true; engine.dim(0, t); } }
    if (s.limit !== undefined) { if (left <= 0.13) trial(s); return; } // a preview stops and says so: nothing follows by itself
    const to = comingUp(); if (!to || handing) return;
    const full = len > 0 && buffered >= len - 0.5 && p - s.at > 4;
    if (left < PRELOAD || full) prepare(to);
    if (!ahead?.got) return;
    const x = crossSeconds(s.track, to.track, d.prefs().crossfade, len, to.track.duration ?? 0);
    if (x > 0 ? left <= x + 0.13 : left <= 0.85) void hand(to, x);
  }
  function halt(): void { // stops time keeping but keeps everything in place
    const s = cur, p = position(); if (s) { if (s.live) { s.heard?.stop(clock.now(), p); engine.pause(); } s.at = Math.max(0, p); }
    ticking(false); busy(false); rise(0.01); handing = false; show({ playing: false, time: p });
    longPause?.(); longPause = clock.after(LONG_PAUSE, () => { if (!get().playing) { giveUp(); close(false); } }); // coming back hours later is a new listen
  }

  /* sleep timer */
  function doze(): void { show({ sleep: null }); dozeTimer?.(); dozeTimer = null; clock.after(400, () => { if (dimmed) { dimmed = false; engine.dim(1, 0); } }); }
  function setSleep(v: number | 'track' | null): void {
    dozeTimer?.(); dozeTimer = null; if (dimmed) { dimmed = false; engine.dim(1, 1.2); }
    const at = v === 'track' ? 'track' : v !== null && v > 0 ? clock.now() + v * 60_000 : null; show({ sleep: at }); recheck();
    if (typeof at === 'number') dozeTimer = clock.after(at - clock.now(), () => { pause(); doze(); });
  }

  /** A time that went by while the laptop was closed or nothing was on: it was meant for the music of then. */
  function overslept(): void { const { sleep } = get(); if (typeof sleep === 'number' && sleep <= clock.now()) setSleep(null); }

  /* commands */
  /** `seconds`: the song comes up out of silence. */
  function play(seconds = 0): void {
    if (!get().playing) slowly = seconds; if (!q.tracks.length) { d.nothing?.(); return; } const s = cur;
    if (get().playing) { endWait(); return; } // already on its way: skip the rest of the record change
    overslept();
    if (!s || s.over || get().error) { fails = 0; void begin({ at: s?.over ? 0 : get().time }); return; }
    calm(); if (dimmed) { dimmed = false; engine.dim(1, 0.3); } show({ playing: true }); lastPos = s.at; ticking(true);
    if (s.mending || !s.cue) { busy(true); return; } // still loading: it starts by itself
    if (!s.live) { void sound(s).catch((e) => { if (cur === s) fail(e); }); return; }
    const id = run; busy(true); hush(); engine.resume().then(() => { if (id !== run || cur !== s) return; busy(false); rise(); if (s.heard) s.heard.tick(clock.now(), position()); else open(s); }, (e: DeckError) => { if (id !== run || cur !== s || e.cause === 'stopped') return; if (e.cause === 'blocked') deaf(); else void mend(e.cause); });
  }
  function pause(): void { if (!get().playing) { giveUp(); return; } calm(); engine.unjoin(); halt(); }
  function next(): void { const n = step(); if (!q.tracks.length) return; fails = 0; if (!n) { close(false); rest(0); return; } q = n; void begin(); }
  function prev(): void {
    if (!q.tracks.length) return; fails = 0;
    if (position() - (cur?.from ?? 0) > 3 && !get().error) { seek(0); return; }
    const n = preceding(q, get().repeat); if (!n) { if (get().error || !cur) void begin(); else seek(0); return; } q = n; void begin();
  }
  function seek(sec: number): void {
    if (!q.tracks.length || !Number.isFinite(sec) || (get().error && !retryAt)) return;
    const len = lengthOf(), to = Math.max(0, len ? Math.min(sec, len - 0.25) : sec), s = cur;
    if (s) { s.at = within(s, to); s.over = false; handing = false; still = 0; endedLate = false; if (s.cue) engine.seek(s.cue, s.at - s.from); lastPos = s.at; show({ time: s.at }); endWait(); } else show({ time: to });
  }
  function jump(i: number): void { if (!(i in q.tracks)) return; fails = 0; q = { ...q, index: i }; void begin(); }

  async function putOn(tracks: readonly Track[], index: number, from: PlayerState['from'], album: Album | null): Promise<void> {
    ask++; if (!tracks.length) return;
    q = make(tracks, index, get().shuffle, d.random); fails = 0; show({ from }); await begin({ put: { album } });
  }
  async function playAlbum(album: Album, index = 0): Promise<void> {
    const from = { kind: 'album' as const, id: album.id, title: album.title }; let { tracks } = album;
    if (!tracks?.length) {
      const id = ++ask, was = run;
      try { tracks = await d.open(album); } catch (e) { if (id === ask) d.emit('toast', { text: codeOf(e) === 'offline' ? '网络断了，这张唱片打不开' : '这张唱片打不开，过一会儿再试' }); return; }
      if (id !== ask || was !== run) return; // something else was put on meanwhile
      if (!tracks.length) { d.emit('toast', { text: '这张唱片里没有能放的歌' }); return; }
    }
    await putOn(tracks, index, from, { ...album, tracks });
  }
  function enqueue(tracks: readonly Track[], where: 'next' | 'end'): void { if (!tracks.length) return; const empty = !q.tracks.length; q = empty ? make(tracks, 0, get().shuffle, d.random) : insert(q, tracks, where); if (empty) { laid(); showQueue({ time: 0, duration: q.tracks[0].duration ?? 0, from: null, error: null }); } else showQueue(); recheck(); }
  function removeAt(i: number): void {
    if (!(i in q.tracks)) return; const here = i === q.index, on = get().playing, last = here && i === q.tracks.length - 1; q = without(q, i);
    if (!here) { showQueue(); recheck(); return; }
    close(false); if (q.tracks.length && last) q = { ...q, index: 0 };
    if (on && q.tracks.length && !(last && get().repeat === 'off')) void begin(); else { show({ error: null }); if (!q.tracks.length) show({ from: null }); rest(q.index); }
  }
  function moveInQueue(from: number, to: number): void { q = moved(q, from, to); showQueue(); recheck(); }
  /** Gives back the way to undo it: every song where it was, also in the order it has without shuffle. */
  function clearUpcoming(): () => void {
    const was = q, cut = (q = cutAfter(q)); showQueue(); recheck();
    return () => {
      const here = new Set(q.keys); if (!cut.keys.some((k) => here.has(k))) return; // something else was put on meanwhile
      q = q.keys.join() === cut.keys.join() ? shuffled({ ...was, index: was.keys.indexOf(q.keys[q.index]) }, get().shuffle, d.random) : insert(q, was.tracks.slice(was.index + 1), 'end'); showQueue(); recheck();
    };
  }
  /** Sleeves too large to be saved with the queue are put back when the shelf has been read. */
  function dress(coverOf: (t: Track) => string | undefined): void {
    const tracks = q.tracks.map((t) => { const cover = t.cover ? undefined : coverOf(t); return cover ? { ...t, cover } : t; }); if (tracks.every((t, i) => t === q.tracks[i])) return;
    q = { ...q, tracks }; if (cur) cur.track = tracks[q.index]; showQueue(); recheck();
  }
  function setShuffle(on: boolean): void { q = shuffled(q, on, d.random); showQueue({ shuffle: on }); recheck(); regain(); }
  function cycleRepeat(): void { show({ repeat: ({ off: 'all', all: 'one', one: 'off' } as const)[get().repeat] }); recheck(); }
  function regain(): void {
    if (cur?.cue) engine.gain(cur.cue, gainOf(q, cur));
    const to = comingUp(); if (to && ahead?.got && ahead.key === to.key) engine.gain(ahead.got.cue, gainOf(to.q, ahead.got));
  }
  const louder = () => engine.volume(volumeGain(get().volume, get().muted));

  engine.on = {
    ended(c) { if (cur?.cue !== c || !get().playing) return; if (handing) { endedLate = true; return; } over(); },
    failed(c, cause) { if (cur?.cue === c) { if (get().playing) void mend(cause); else { close(false); engine.drop(c); cur = null; } } }, // while paused nothing is said: the next press loads it afresh
    waiting(c, on) { if (cur?.cue === c && !handing) busy(on && get().playing); },
  };
  return {
    playAlbum, playTracks: (t: readonly Track[], i: number, from: PlayerState['from']) => putOn(t, i, from, null),
    enqueue, jump, removeAt, moveInQueue, clearUpcoming, dress, play, pause, next, prev, seek, position, setShuffle, cycleRepeat, setSleep, regain,
    toggle: () => { if (get().playing) pause(); else play(); },
    setVolume(v: number) { if (Number.isFinite(v)) { show({ volume: Math.max(0, Math.min(1, v)), muted: false }); louder(); } },
    toggleMute() { show(get().volume === 0 ? { muted: false, volume: 0.3 } : { muted: !get().muted }); louder(); }, // pulled down to nothing is silence already
    louder,
    /** The listener is back from somewhere, perhaps with a membership: a preview that waits for its turn is asked for again. */
    refresh() { if (ahead?.got?.limit !== undefined && !handing) dropAhead(); },
    queue: () => q,
    /** From the saved document: everything in place, nothing sounding. */
    restore(r: Queue, time: number) { q = r; laid(); showQueue({ playing: false, time, duration: r.tracks[r.index]?.duration ?? 0 }); louder(); },
    /** The window is closing: whatever was heard so far counts. */
    leave() { close(false); },
  };
}
