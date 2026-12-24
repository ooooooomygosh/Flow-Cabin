import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../src/lib/store.ts';
import type { Album, Track } from '../../src/shared/types.ts';
import type { PlayerState } from '../../src/player/index.ts';
import { createController, type Deps, type RecordChange } from '../../src/player/controller.ts';
import type { Cause, Cue, Engine } from '../../src/player/engine.ts';

const oops = (cause: Cause) => Object.assign(new Error(cause), { cause });
/** A cabin without sound: time only moves when told to, tracks are 60 s long, loading takes 40 ms. */
function cabin(o: Partial<Deps> & { len?: Record<string, number>; prefer?: Partial<ReturnType<Deps['prefs']>>; loadMs?: number } = {}) {
  let now = 1_700_000_000_000, serial = 0; const jobs = new Map<number, { at: number; fn: () => void; every?: number }>();
  const add = (ms: number, fn: () => void, every?: number) => { const id = ++serial; jobs.set(id, { at: now + ms, fn, every }); return () => { jobs.delete(id); }; };
  const clock = { now: () => now, after: (ms: number, fn: () => void) => add(ms, fn), every: (ms: number, fn: () => void) => add(ms, fn, ms) };
  const flush = async () => { for (let i = 0; i < 25; i++) await Promise.resolve(); };
  const pass = async (ms: number) => { const end = now + ms; await flush(); for (;;) { let best: [number, { at: number; fn: () => void; every?: number }] | null = null; for (const e of jobs) if (e[1].at <= end && (!best || e[1].at < best[1].at)) best = e; if (!best) break; now = Math.max(now, best[1].at); if (best[1].every) best[1].at += best[1].every; else jobs.delete(best[0]); best[1].fn(); await flush(); } now = end; await flush(); };
  interface Deck { c: Cue; url: string; from: number; at: number; run: boolean; len: number; stuck?: boolean }
  const decks = new Map<number, Deck>(), log: string[] = []; let live: Deck | null = null, dim = 1, turn = 0, blocked = false; const dims: string[] = [], gains: number[] = [], trims = new Map<number, number>();
  const pos = (k: Deck) => (k.run && !k.stuck ? Math.min(k.len, k.at + (now - k.from) / 1000) : k.at), hold = (k: Deck) => { k.at = pos(k); k.run = false; }, go = (k: Deck) => { k.from = now; k.run = true; const n = now; add((k.len - k.at) * 1000 + 20, () => { if (live === k && k.run && k.from === n) engine.on.ended(k.c); }); };
  const engine: Engine = {
    on: { ended() {}, failed() {}, waiting() {} },
    async cue(url, at, gain, signal) { await new Promise<void>((r) => add(o.loadMs ?? 40, r)); if (signal.aborted) throw oops('stopped'); if (url.includes('broken')) throw oops('format'); const c = { id: ++serial }; decks.set(c.id, { c, url, from: 0, at, run: false, len: o.len?.[url] ?? 60 }); gains.push(gain); trims.set(c.id, gain); assert.ok(decks.size <= 2, `more than two decks: ${[...decks.values()].map((k) => k.url)}`); return c; },
    async start(c) { const k = decks.get(c.id); if (!k) throw oops('stopped'); if (blocked) throw oops('blocked'); if (live && live !== k) decks.delete(live.c.id); live = k; go(k); log.push(`start ${k.url}@${Math.round(k.at)}`); },
    async cross(c, s) { const k = decks.get(c.id)!, a = live!; await Promise.resolve(); live = k; decks.delete(a.c.id); go(k); log.push(`cross ${k.url} ${s.toFixed(1)}`); },
    async join(c) { const k = decks.get(c.id)!, a = live!, t = ++turn; await new Promise<void>((r) => add((a.len - pos(a)) * 1000, r)); if (t !== turn) throw oops('stopped'); live = k; decks.delete(a.c.id); go(k); log.push(`join ${k.url}`); },
    unjoin() { turn++; }, clear() { turn++; if (live) decks.delete(live.c.id); live = null; }, drop(c) { const k = decks.get(c.id); if (k === live) live = null; decks.delete(c.id); },
    pause() { turn++; if (live) hold(live); }, async resume() { if (!live) throw oops('stopped'); if (blocked) throw oops('blocked'); go(live); },
    seek(c, s) { const k = decks.get(c.id); if (k) { k.at = s; if (k.run) go(k); } },
    read: () => (live ? { position: pos(live), duration: live.len, buffered: live.len } : { position: 0, duration: 0, buffered: 0 }), gain(c, v) { gains.push(v); trims.set(c.id, v); }, volume() {}, dim(v, s) { dim = v; dims.push(`${v} in ${s} over ${live?.run ? live.url : 'nothing'}`); }, vinyl() {}, levels: () => ({ rms: 0, low: 0, mid: 0, high: 0, beat: 0 }),
  };
  const store = createStore<PlayerState>({ queue: [], index: -1, from: null, playing: false, loading: false, time: 0, duration: 0, buffered: 0, volume: .8, muted: false, repeat: 'all', shuffle: false, error: null, sleep: null });
  const events: [string, any][] = [], rituals: RecordChange[] = []; let touch: (() => void) | null = null;
  const c = createController(store, { engine, clock, prefs: () => ({ crossfade: 4, level: true, ritual: true, ...o.prefer }), resolve: async (t) => ({ url: t.url ?? t.id }), emit: (k, e) => { events.push([k, e]); }, open: async (a) => a.tracks ?? [], online: () => true, reason: async () => null, ritual: (e) => { rituals.push(e); return new Promise((r) => { touch = r; }); }, ...o });
  return { c, store, pass, log, events, rituals, engine, decks, dims, gains, jobs, get: store.get, needle: () => touch?.(), live: () => live?.url, level: (url: string) => trims.get([...decks.values()].find((k) => k.url === url)!.c.id)!, break: (cause: Cause = 'network') => engine.on.failed(live!.c, cause), dim: () => dim, block: (v: boolean) => { blocked = v; }, stick: () => { live!.stuck = true; live!.at = 5; }, /** The laptop is closed: the hour goes on, the music and every timer stand still. */ sleepFor: (ms: number) => { now += ms; if (live?.run) live.from += ms; for (const j of jobs.values()) j.at += ms; }, names: (k: string) => events.filter((e) => e[0] === k).map((e) => e[1].track?.id ?? e[1].text), ends: () => events.filter((e) => e[0] === 'track:end').map((e) => [e[1].track.id, Math.round(e[1].seconds), e[1].finished]) };
}
const T = (id: string, album: string, no: number, more: Partial<Track> = {}): Track => ({ id, source: 'local', title: id, artists: ['X'], album, albumId: album, no, duration: 60, ...more });
const album = (id: string, n: number): Album => ({ id, source: 'local', title: id, artists: ['X'], tracks: Array.from({ length: n }, (_, i) => T(`${id}${i + 1}`, id, i + 1)) });
const mixed = (n: number) => Array.from({ length: n }, (_, i) => T(`m${i}`, `r${i}`, 1));

test('a chosen record waits for the needle, the next one in the queue does not', async () => {
  const x = cabin(); void x.c.playAlbum(album('a', 3)); await x.pass(1500); assert.equal(x.rituals.length, 1); assert.equal(x.rituals[0].album!.id, 'a'); assert.deepEqual(x.log, []); assert.equal(x.get().playing, true); assert.equal(x.get().loading, false);
  x.needle(); await x.pass(10); assert.deepEqual(x.log, ['start a1@0']); assert.deepEqual(x.names('track:start'), ['a1']); assert.deepEqual(x.names('record:change'), ['a1']);
  x.c.next(); await x.pass(300); assert.equal(x.live(), 'a2'); assert.equal(x.rituals.length, 1);
  void x.c.playAlbum(album('a', 3), 2); await x.pass(300); assert.equal(x.live(), 'a3'); assert.equal(x.rituals.length, 1, 'same record: no change');
  void x.c.playTracks(mixed(3), 1, null); await x.pass(3900); assert.equal(x.live(), undefined); await x.pass(300); assert.equal(x.live(), 'm1', 'never longer than four seconds');
});
test('a command during the record change ends it', async () => {
  const x = cabin(); void x.c.playAlbum(album('a', 3)); await x.pass(500); x.c.next(); assert.equal(x.rituals[0].signal!.aborted, true); await x.pass(300); assert.equal(x.live(), 'a2'); assert.equal(x.rituals.length, 1);
  const y = cabin(); void y.c.playAlbum(album('a', 3)); await y.pass(500); y.c.pause(); await y.pass(5000); assert.deepEqual(y.log, []); assert.equal(y.get().playing, false); y.c.play(); await y.pass(50); assert.deepEqual(y.log, ['start a1@0']);
  const z = cabin(); void z.c.playAlbum(album('a', 3)); await z.pass(500); z.c.seek(30); await z.pass(50); assert.equal(z.live(), 'a1'); assert.ok(Math.abs(z.c.position() - 30) < 0.2);
  const w = cabin({ prefer: { ritual: false } }); void w.c.playAlbum(album('a', 1)); await w.pass(100); assert.equal(w.rituals.length, 0); assert.equal(w.live(), 'a1'); assert.equal(w.names('record:change').length, 1);
});
test('an album runs on without a gap, records of different makers cross over', async () => {
  const x = cabin({ prefer: { ritual: false } }); void x.c.playTracks([...album('a', 2).tracks!, ...album('b', 1).tracks!], 0, null); await x.pass(125_000);
  assert.deepEqual(x.log, ['start a1@0', 'join a2', 'cross b1 4.0']); assert.deepEqual(x.ends().map((e) => [e[0], e[2]]), [['a1', true], ['a2', true]]); assert.equal(x.ends()[0][1], 60); assert.equal(x.get().index, 2);
});
test('ten quick skips end on the right track with one deck', async () => {
  const x = cabin({ prefer: { ritual: false }, loadMs: 90 }); void x.c.playTracks(mixed(30), 0, null); await x.pass(8000); for (let i = 0; i < 10; i++) { x.c.next(); await x.pass(35); } await x.pass(900); assert.equal(x.get().index, 10); assert.equal(x.live(), 'm10'); assert.ok(x.decks.size <= 2); assert.equal(x.names('track:start').at(-1), 'm10'); assert.ok(x.names('track:start').length <= 3);
  for (let i = 0; i < 10; i++) x.c.next(); for (let i = 0; i < 4; i++) x.c.prev(); x.c.toggle(); x.c.toggle(); await x.pass(900); assert.equal(x.live(), 'm16'); assert.equal(x.get().playing, true);
});
test('pause, play and seek; heard seconds leave out the pause', async () => {
  const x = cabin({ prefer: { ritual: false } }); void x.c.playAlbum(album('a', 2)); await x.pass(10_040); x.c.pause(); assert.ok(Math.abs(x.get().time - 10) < 0.1); await x.pass(30_000); assert.ok(Math.abs(x.c.position() - 10) < 0.1); x.c.toggle(); await x.pass(5000); assert.ok(Math.abs(x.c.position() - 15) < 0.2); x.c.seek(40); assert.ok(Math.abs(x.c.position() - 40) < 0.1); await x.pass(2000); x.c.next(); await x.pass(200); assert.deepEqual(x.ends(), [['a1', 17, false]]);
  x.c.prev(); await x.pass(300); assert.equal(x.live(), 'a1'); await x.pass(6000); x.c.prev(); await x.pass(100); assert.equal(x.live(), 'a1'); assert.ok(x.c.position() < 0.5);
});
test('a long pause closes the listen and coming back opens a new one', async () => { const x = cabin({ prefer: { ritual: false } }); void x.c.playAlbum(album('a', 2)); await x.pass(10_040); x.c.pause(); await x.pass(700_000); assert.deepEqual(x.ends(), [['a1', 10, false]]); x.c.play(); await x.pass(3000); assert.deepEqual(x.names('track:start'), ['a1', 'a1']); assert.ok(x.c.position() > 12); });
test('repeat one loops, repeat off stops at the first track', async () => {
  const x = cabin({ prefer: { ritual: false } }); x.c.cycleRepeat(); assert.equal(x.get().repeat, 'one'); void x.c.playAlbum(album('a', 2)); await x.pass(130_000); assert.deepEqual(x.log, ['start a1@0', 'join a1', 'join a1']);
  const y = cabin({ prefer: { ritual: false } }); y.c.cycleRepeat(); y.c.cycleRepeat(); assert.equal(y.get().repeat, 'off'); void y.c.playAlbum(album('a', 2)); await y.pass(130_000); assert.equal(y.get().playing, false); assert.equal(y.get().index, 0); assert.equal(y.live(), undefined); assert.equal(y.ends().length, 2); y.c.play(); await y.pass(100); assert.equal(y.live(), 'a1');
});
test('a track that cannot play says why, then the next one follows; four in a row stop', async () => {
  const x = cabin({ prefer: { ritual: false }, resolve: async (t) => { if (t.id === 'm1') throw Object.assign(new Error(), { code: 'vip' }); return { url: t.id }; } }); void x.c.playTracks(mixed(4), 1, null); await x.pass(100); assert.equal(x.get().error!.code, 'vip'); assert.equal(x.live(), undefined); await x.pass(1700); assert.equal(x.live(), 'm2'); assert.equal(x.get().error, null);
  const y = cabin({ prefer: { ritual: false }, resolve: async () => { throw Object.assign(new Error(), { code: 'busy' }); } }); void y.c.playTracks(mixed(9), 0, null); await y.pass(20_000); assert.equal(y.get().playing, false); assert.equal(y.get().index, 3); assert.equal(y.names('toast').length, 1); assert.equal(y.jobs.size, 1, 'only the long-pause timer is left');
  const z = cabin({ prefer: { ritual: false }, resolve: async (t) => ({ url: `broken ${t.id}` }) }); void z.c.playTracks(mixed(1), 0, null); await z.pass(5000); assert.equal(z.get().error!.code, 'unsupported'); assert.equal(z.get().playing, false);
  const w = cabin({ prefer: { ritual: false }, resolve: async (t) => { if (t.id === 'm1') throw Object.assign(new Error(), { code: 'vip' }); return { url: t.id }; } }); void w.c.playTracks(mixed(4), 1, null); await w.pass(100); w.c.next(); w.c.next(); await w.pass(3000); assert.equal(w.live(), 'm3', 'a command replaces the waiting skip');
});
test('an address that expires is renewed once at the same second', async () => {
  let asked = 0; const x = cabin({ prefer: { ritual: false }, resolve: async (t) => ({ url: `${t.id}${asked++ ? '+' : ''}` }) }), tracks = mixed(3).map((t) => ({ ...t, source: 'qq' as const })); void x.c.playTracks(tracks, 0, null); await x.pass(20_040);
  x.break(); assert.ok(Math.abs(x.c.position() - 20) < 0.2); await x.pass(200); assert.equal(x.live(), 'm0+'); assert.equal(x.log.at(-1), 'start m0+@20'); assert.equal(x.names('track:start').length, 1); await x.pass(1000); x.break(); await x.pass(100); assert.equal(x.get().error!.code, 'unknown', 'the service answers, so it is the song'); await x.pass(1700); assert.equal(x.live(), 'm1+'); assert.ok(asked <= 4);
});
test('data that stops flowing is fetched again', async () => { const x = cabin({ prefer: { ritual: false } }); void x.c.playTracks(mixed(3), 0, null); await x.pass(5000); x.stick(); await x.pass(13_000); assert.equal(x.log.at(-1), 'start m0@5'); });
test('a trial stops at its limit with a word and an offer', async () => {
  const x = cabin({ prefer: { ritual: false }, len: { m0: 30 }, resolve: async (t) => ({ url: t.id, trialSeconds: t.id === 'm0' ? 30 : undefined }) }); void x.c.playTracks(mixed(2).map((t) => ({ ...t, duration: 200 })), 0, null); await x.pass(20_000); assert.equal(x.get().duration, 200); await x.pass(20_000); assert.equal(x.get().playing, false); assert.equal(x.get().index, 0); const say = x.events.find((e) => e[0] === 'toast')![1]; assert.match(say.text, /试听 30 秒/); say.action.run(); await x.pass(200); assert.equal(x.live(), 'm1');
});
test('sleep timer: minutes fade out and stop, end of track moves on and stops', async () => {
  const x = cabin({ prefer: { ritual: false } }); void x.c.playAlbum(album('a', 9)); await x.pass(1000); x.c.setSleep(2); assert.ok((x.get().sleep as number) > 0); await x.pass(99_000); assert.equal(x.dim(), 1); await x.pass(3000); assert.equal(x.dim(), 0); await x.pass(20_000); assert.equal(x.get().playing, false); assert.equal(x.get().sleep, null); assert.equal(x.dim(), 1);
  const y = cabin({ prefer: { ritual: false } }); void y.c.playAlbum(album('a', 9)); await y.pass(35_000); y.c.setSleep('track'); await y.pass(8000); assert.equal(y.dim(), 0); await y.pass(20_000); assert.equal(y.get().playing, false); assert.equal(y.get().index, 1); assert.deepEqual(y.ends(), [['a1', 60, true]]); assert.equal(y.live(), undefined); assert.equal(y.dim(), 1); assert.equal(y.get().sleep, null);
  const z = cabin({ prefer: { ritual: false } }); void z.c.playAlbum(album('a', 9)); z.c.setSleep(1); await z.pass(45_000); assert.equal(z.dim(), 0); z.c.setSleep(null); assert.equal(z.dim(), 1); await z.pass(60_000); assert.equal(z.get().playing, true);
});
test('a closed laptop does not start singing when opened', async () => { const x = cabin({ prefer: { ritual: false } }); void x.c.playAlbum(album('a', 2)); await x.pass(10_040); x.sleepFor(3_600_000); await x.pass(600); assert.equal(x.get().playing, false); x.c.next(); await x.pass(100); assert.equal(x.ends()[0][1], 10); });
test('a sleep timer that ran out while the laptop was closed is over: the next record plays on', async () => {
  for (const put of [(x: ReturnType<typeof cabin>) => void x.c.playAlbum(album('b', 90)), (x: ReturnType<typeof cabin>) => x.c.play()]) { const x = cabin({ prefer: { ritual: false } }); void x.c.playAlbum(album('a', 90)); x.c.setSleep(30); await x.pass(600_040); x.sleepFor(8 * 3_600_000); await x.pass(600); assert.equal(x.get().playing, false); assert.equal(x.get().sleep, null); put(x); await x.pass(3_600_000); assert.equal(x.get().playing, true); assert.equal(x.dim(), 1); }
  const y = cabin({ prefer: { ritual: false } }); void y.c.playAlbum(album('a', 90)); y.c.setSleep(30); await y.pass(600_040); y.c.pause(); y.sleepFor(8 * 3_600_000); void y.c.playAlbum(album('b', 90)); await y.pass(3_600_000); assert.equal(y.get().playing, true, 'also when it was paused before');
  const z = cabin({ prefer: { ritual: false } }); void z.c.playAlbum(album('a', 90)); z.c.setSleep(30); await z.pass(600_040); z.sleepFor(600_000); await z.pass(600); z.c.play(); await z.pass(601_000); assert.equal(z.get().playing, false, 'closed for ten minutes only: it stops at the hour that was wished for, not ten silent minutes later');
});
test('a song that is asked to come up slowly does so from its first sound on, however long it is fetched, and nothing stays quiet when it does not come', async () => {
  const rise = ['0 in 0 over nothing', '1 in 3 over a1'], q = (await import('../../src/player/queue.ts')).make(album('a', 3).tracks!, 0, false);
  for (const loadMs of [40, 4000]) { const x = cabin({ loadMs }); x.c.restore(q, 0); x.c.play(3); await x.pass(loadMs - 10); assert.ok(!x.dims.includes(rise[1])); await x.pass(100); assert.deepEqual(x.dims, rise, `${loadMs}`); x.c.pause(); x.dims.length = 0; x.c.play(3); await x.pass(10); assert.deepEqual(x.dims, ['0 in 0 over nothing', '1 in 3 over a1'], 'and when it goes on'); x.c.next(); x.dims.length = 0; await x.pass(5000); assert.deepEqual(x.dims, [], 'only the first one'); }
  const y = cabin({ loadMs: 4000 }); y.c.restore(q, 0); y.c.play(3); await y.pass(1000); y.c.pause(); y.c.play(); await y.pass(5000); assert.equal(y.live(), 'a1'); assert.equal(y.dim(), 1); assert.ok(!y.dims.includes(rise[1]), 'stopped meanwhile, it is an ordinary start again');
  const z = cabin(); z.c.restore(q, 0); z.block(true); z.c.play(3); await z.pass(500); assert.equal(z.get().playing, false); assert.equal(z.dim(), 1);
  const w = cabin({ nothing: () => { void w.c.playAlbum(album('a', 3)); }, prefer: { ritual: false } }); w.c.play(3); await w.pass(500); assert.deepEqual(w.dims, rise, 'nothing lay there: the record that is put on for it');
});
test('refused autoplay stays quiet and paused, the next press plays', async () => { const x = cabin({ prefer: { ritual: false } }); x.block(true); void x.c.playAlbum(album('a', 2)); await x.pass(500); assert.equal(x.get().playing, false); assert.equal(x.get().error, null); assert.equal(x.names('track:start').length, 0); assert.match(x.names('toast')[0], /再按一次播放/); x.block(false); x.c.play(); await x.pass(100); assert.equal(x.live(), 'a1'); assert.deepEqual(x.names('track:start'), ['a1']); });
test('restored: silent at the same second, plays from there; the record already lies on the turntable', async () => {
  const x = cabin(), q = (await import('../../src/player/queue.ts')).make(album('a', 3).tracks!, 1, false); x.c.restore(q, 33.3); assert.equal(x.get().index, 1); assert.equal(x.c.position(), 33.3); assert.equal(x.get().duration, 60); await x.pass(5000); assert.equal(x.decks.size, 0); x.c.seek(40); assert.equal(x.c.position(), 40);
  x.c.play(); await x.pass(100); assert.equal(x.rituals.length, 0); assert.equal(x.log[0], 'start a2@40');
  const y = cabin(); y.c.enqueue(album('a', 3).tracks!, 'end'); void y.c.playAlbum(album('a', 3), 1); await y.pass(100); assert.equal(y.rituals.length, 0); assert.equal(y.live(), 'a2'); void y.c.playAlbum(album('b', 1)); await y.pass(100); assert.equal(y.rituals.length, 1);
  const z = cabin(); z.c.cycleRepeat(); z.c.cycleRepeat(); void z.c.playTracks([T('p', 'p', 1), T('q', 'q', 1)], 0, null); await z.pass(100); z.needle(); await z.pass(130_000); assert.equal(z.get().index, 0); assert.equal(z.get().playing, false); z.c.play(); await z.pass(100); assert.equal(z.rituals.length, 1, 'the scene has laid p down by itself'); assert.equal(z.live(), 'p');
});
test('the queue may change while a hand-over is being prepared', async () => {
  const x = cabin({ prefer: { ritual: false } }), more = T('new', 'z', 1); void x.c.playAlbum(album('a', 3)); await x.pass(59_500); x.c.enqueue([more], 'next'); await x.pass(2000); assert.equal(x.live(), 'new'); assert.equal(x.get().queue.length, 4);
  const y = cabin({ prefer: { ritual: false } }); void y.c.playAlbum(album('a', 3)); await y.pass(59_500); y.c.enqueue([more], 'end'); await y.pass(2000); assert.equal(y.live(), 'a2'); assert.equal(y.get().queue.length, 4); assert.deepEqual(y.log, ['start a1@0', 'join a2']);
});
test('removing the current track moves on, removing the last one empties the deck', async () => {
  const x = cabin({ prefer: { ritual: false } }); void x.c.playAlbum(album('a', 3)); await x.pass(3000); x.c.removeAt(0); await x.pass(200); assert.equal(x.live(), 'a2'); assert.equal(x.get().index, 0); x.c.removeAt(1); await x.pass(100); assert.equal(x.live(), 'a2'); x.c.removeAt(0); await x.pass(200); assert.equal(x.get().index, -1); assert.equal(x.get().playing, false); assert.equal(x.decks.size, 0); x.c.play(); x.c.next(); x.c.prev(); x.c.seek(4); x.c.jump(3);
  x.c.enqueue(album('b', 2).tracks!, 'next'); assert.equal(x.get().index, 0); assert.equal(x.get().playing, false); x.c.play(); await x.pass(4100); assert.equal(x.live(), 'b1');
});
test('shuffle while playing keeps the sound and the current track', async () => { const x = cabin({ prefer: { ritual: false } }); void x.c.playAlbum(album('a', 8), 3); await x.pass(3000); x.c.setShuffle(true); assert.equal(x.get().queue[x.get().index].id, 'a4'); assert.equal(x.get().index, 0); await x.pass(60_000 * 7 + 3000); assert.equal(new Set(x.names('track:start')).size, 8); x.c.setShuffle(false); assert.deepEqual(x.get().queue.map((t) => t.id), album('a', 8).tracks!.map((t) => t.id)); assert.equal(x.get().queue[x.get().index].id, x.live()); });
test('album gain inside a record, track gain in a mix, none when levelling is off', async () => {
  const g = (t: Track, i: number) => ({ ...t, gain: -6.0206 * (i + 1), albumGain: -6.0206, peak: 1 }), x = cabin({ prefer: { ritual: false } }); void x.c.playTracks(album('a', 2).tracks!.map(g), 1, null); await x.pass(100); assert.ok(Math.abs(x.gains[0] - 0.5) < 1e-3); void x.c.playTracks(mixed(2).map(g), 1, null); await x.pass(300); assert.ok(Math.abs(x.gains.at(-1)! - 0.25) < 1e-3);
  const y = cabin({ prefer: { ritual: false, level: false } }); void y.c.playTracks(mixed(2).map(g), 1, null); await y.pass(300); assert.equal(y.gains[0], 1);
});
test('an album without tracks is opened first, and a later choice wins', async () => {
  let done: ((t: Track[]) => void) | undefined; const x = cabin({ prefer: { ritual: false }, open: () => new Promise((r) => { done = r; }) }); void x.c.playAlbum({ ...album('a', 2), tracks: undefined }); await x.pass(50); void x.c.playAlbum(album('b', 2)); await x.pass(100); done!(album('a', 2).tracks!); await x.pass(300); assert.equal(x.live(), 'b1');
  const y = cabin({ open: async () => { throw new Error('x'); } }); await y.c.playAlbum({ ...album('a', 2), tracks: undefined }); assert.equal(y.names('toast').length, 1);
});

const online = (n: number, more: Partial<Track> = {}) => mixed(n).map((t) => ({ ...t, source: 'qq' as const, ...more })), bad = (code: string) => Object.assign(new Error(code), { code });
/** A cabin whose network can be pulled out. `says` is what the service answers while it is gone. */
function wired(o: Parameters<typeof cabin>[0] = {}, says = 'offline') { const net = { up: true, link: true }, x = cabin({ prefer: { ritual: false }, resolve: async (t) => { if (!net.up && t.source !== 'local') throw bad(says); return { url: t.id }; }, online: () => net.link, ...o }); return { ...x, net, cut: () => { net.up = net.link = false; x.break(); }, join: () => { net.up = net.link = true; } }; }
test('without a network the song and the second stay, and go on by themselves when it is back', async () => {
  const x = wired(); void x.c.playTracks(online(6), 2, null); await x.pass(20_040); x.cut(); await x.pass(60_000);
  assert.equal(x.get().index, 2); assert.ok(Math.abs(x.c.position() - 20) < 0.3); assert.equal(x.get().error!.code, 'offline'); assert.equal(x.get().playing, false); assert.equal(x.names('toast').length, 1); assert.deepEqual(x.ends(), []);
  x.join(); await x.pass(1000); assert.equal(x.live(), 'm2'); assert.equal(x.log.at(-1), 'start m2@20'); assert.equal(x.get().error, null); assert.equal(x.get().playing, true); assert.equal(x.names('track:start').length, 1, 'one listen'); await x.pass(9000); x.c.next(); assert.deepEqual(x.ends(), [['m2', 30, false]]);
});
test('a service that stops answering in the middle of a song is waited for, too, while the queue shows nothing of the tries', async () => {
  const x = wired({}, 'busy'); void x.c.playTracks(online(6), 0, null); await x.pass(20_040); x.net.up = false; x.break('timeout'); await x.pass(200); const seen: boolean[] = []; x.store.subscribe((s) => { seen.push(s.playing || s.loading); }); await x.pass(40_000); assert.equal(x.get().index, 0); assert.equal(x.get().error!.code, 'busy'); assert.ok(!seen.includes(true)); x.net.up = true; await x.pass(20_000); assert.equal(x.names('track:start').length, 1); assert.equal(x.get().playing, true);
});
test('cut off: play tries at once, pause and a closed laptop end the wait', async () => {
  const x = wired(); void x.c.playTracks(online(3), 0, null); await x.pass(20_040); x.cut(); await x.pass(500); x.net.up = true; x.c.play(); await x.pass(100); assert.equal(x.log.at(-1), 'start m0@20');
  const y = wired(); void y.c.playTracks(online(3), 0, null); await y.pass(20_040); y.cut(); await y.pass(500); y.c.pause(); y.join(); await y.pass(90_000); assert.equal(y.get().playing, false); assert.ok(Math.abs(y.get().time - 20) < 0.3); y.c.play(); await y.pass(100); assert.equal(y.log.at(-1), 'start m0@20');
  const z = wired(); void z.c.playTracks(online(3), 0, null); await z.pass(20_040); z.cut(); await z.pass(500); z.sleepFor(3_600_000); z.join(); await z.pass(90_000); assert.equal(z.get().playing, false); assert.equal(z.get().index, 0);
  const w = wired(); void w.c.playTracks(online(3), 0, null); await w.pass(20_040); w.cut(); await w.pass(900_000); w.join(); await w.pass(90_000); assert.equal(w.get().playing, false, 'nobody waits for a quarter of an hour'); assert.equal(w.jobs.size, 0);
});
test('without a network a queue goes on with the songs on this machine', async () => {
  const x = wired(), [a, b, c, d] = online(4); x.net.up = x.net.link = false; void x.c.playTracks([a, b, { ...c, source: 'local' }, d], 0, null); await x.pass(1700); assert.equal(x.live(), 'm2');
  const y = wired(); y.net.up = y.net.link = false; void y.c.playTracks([a, b, d], 1, null); await y.pass(30_000); assert.equal(y.get().index, 1); assert.equal(y.get().error!.code, 'offline'); y.join(); await y.pass(1000); assert.equal(y.live(), 'm1');
});
test('the queue may change in the moment before a broken song is passed over', async () => {
  const x = cabin({ prefer: { ritual: false } }), [a, b, c, d] = mixed(4); void x.c.playTracks([{ ...a, url: 'broken' }, b, c, d], 0, null); await x.pass(100); assert.equal(x.get().error!.code, 'unsupported'); x.c.removeAt(2); x.c.enqueue([T('added', 'z', 1)], 'next'); await x.pass(2000); assert.deepEqual(x.get().queue.map((t) => t.id), ['m0', 'added', 'm1', 'm3']); assert.equal(x.live(), 'added');
  const y = cabin({ prefer: { ritual: false } }); void y.c.playTracks([{ ...a, url: 'broken' }, b], 0, null); await y.pass(100); y.c.removeAt(1); await y.pass(9000); assert.equal(y.get().playing, false); assert.equal(y.get().queue.length, 1);
});
test('a seek while the address is renewed counts', async () => {
  let n = 0; const x = cabin({ prefer: { ritual: false }, resolve: async (t) => { if (n++) await new Promise<void>((r) => x.engine.cue('', 0, 1, new AbortController().signal).then((c) => { x.engine.drop(c); r(); })); return { url: t.id }; }, loadMs: 700 }); void x.c.playTracks(online(2), 0, null); await x.pass(20_700); x.break(); await x.pass(300); x.c.seek(45); assert.equal(x.c.position(), 45); await x.pass(3000); assert.ok(x.c.position() > 46 && x.c.position() < 48, `${x.c.position()}`);
});
const cutout = (o: Partial<ReturnType<Deps['prefs']>> = {}) => cabin({ prefer: { ritual: false, ...o }, len: { m0: 30 }, resolve: async (t) => (t.id === 'm0' ? { url: 'm0', trialSeconds: 30, trialFrom: 60 } : { url: t.id }) });
test('a preview from the middle tells the seconds of the song', async () => {
  const x = cutout(), long = online(3, { duration: 200 }); void x.c.playTracks(long, 0, null); await x.pass(6040); assert.ok(Math.abs(x.c.position() - 66) < 0.2); assert.ok(Math.abs(x.get().time - 66) < 0.4); assert.equal(x.get().duration, 200); assert.equal(x.get().buffered, 90); assert.equal(x.log[0], 'start m0@0');
  x.c.seek(80); assert.equal([...x.decks.values()][0].at, 20); x.c.seek(150); assert.equal(x.c.position(), 85, 'past the end: its last seconds'); await x.pass(1000); assert.equal(x.get().playing, true); x.c.seek(10); assert.equal(x.c.position(), 60);
  await x.pass(1000); x.c.seek(75); x.c.prev(); assert.equal(x.c.position(), 60); await x.pass(1000); x.c.prev(); await x.pass(300); assert.equal(x.get().index, 2, 'at the start of a preview, back is the song before');
  void x.c.playTracks(long, 0, null); await x.pass(31_000); assert.equal(x.get().playing, false); assert.match(x.names('toast')[0], /试听 30 秒/); assert.ok(Math.abs(x.get().time - 90) < 0.5); x.c.play(); await x.pass(1100); assert.ok(Math.abs(x.c.position() - 61) < 0.2, 'over: from its beginning');
});
test('a preview heard to its end starts over after a restart', async () => { const x = cutout(), { make } = await import('../../src/player/queue.ts'); x.c.restore(make(online(2, { duration: 200 }), 0, false), 89.9); x.c.play(); await x.pass(2040); assert.ok(Math.abs(x.c.position() - 62) < 0.2); assert.equal(x.get().playing, true); });
test('the end of a preview uses up 放完这首就停', async () => { const x = cutout(); void x.c.playTracks(online(3, { duration: 200 }), 0, null); await x.pass(1000); x.c.setSleep('track'); await x.pass(31_000); assert.equal(x.get().playing, false); assert.equal(x.get().sleep, null); x.c.next(); await x.pass(70_000); assert.equal(x.get().playing, true); assert.equal(x.dim(), 1); });
test('放完这首就停 with one song on repeat stays on that song', async () => { const x = cabin({ prefer: { ritual: false } }); x.c.cycleRepeat(); void x.c.playAlbum(album('a', 3)); await x.pass(1000); x.c.setSleep('track'); await x.pass(70_000); assert.equal(x.get().playing, false); assert.equal(x.get().index, 0); });
test('a song that was only loading leaves nothing behind when it is removed', async () => { const x = cabin(); void x.c.playTracks(mixed(3), 0, null); await x.pass(100); x.c.pause(); x.c.removeAt(0); await x.pass(500); assert.equal(x.decks.size, 0); assert.equal(x.get().queue.length, 2); });
test('an online song that gives no sound says what the service says', async () => {
  const x = cabin({ prefer: { ritual: false }, resolve: async (t) => ({ url: `broken ${t.id}` }), reason: async () => 'vip' }); void x.c.playTracks(online(1), 0, null); await x.pass(300); assert.equal(x.get().error!.code, 'vip'); assert.match(x.get().error!.message, /会员/);
  const y = cabin({ prefer: { ritual: false }, resolve: async (t) => ({ url: `broken ${t.id}` }) }); void y.c.playTracks(online(1), 0, null); await y.pass(300); assert.equal(y.get().error!.code, 'unsupported', 'nothing wrong with the address: the file');
});
test('loudness that comes with the address counts, and a change of levelling reaches the song that is ready', async () => {
  let level = true; const x = cabin({ prefs: () => ({ crossfade: 0, level, ritual: false }), resolve: async (t) => ({ url: t.id, gain: t.id === 'm0' ? -6.0206 : -12.0412, peak: 0.98 }) }), near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-3, `${a} ≠ ${b}`); void x.c.playTracks(online(2), 0, null); await x.pass(50_000); near(x.level('m0'), 0.5); near(x.level('m1'), 0.25);
  level = false; x.c.regain(); assert.equal(x.level('m0'), 1); assert.equal(x.level('m1'), 1); level = true; x.c.regain(); near(x.level('m0'), 0.5); near(x.level('m1'), 0.25);
  const y = cabin({ prefer: { ritual: false }, resolve: async (t) => ({ url: t.id, gain: -20 }) }); void y.c.playTracks(online(1, { gain: -6.0206, peak: 1 }), 0, null); await y.pass(100); near(y.level('m0'), 0.5);
});
test('a prepared preview is asked for again when the listener comes back to the window', async () => {
  let member = false; const x = cabin({ prefer: { ritual: false }, resolve: async (t) => (t.id === 'm1' && !member ? { url: 'clip', trialSeconds: 30 } : { url: t.id }) }); void x.c.playTracks(online(2, { duration: 60 }), 0, null); await x.pass(50_000); assert.ok([...x.decks.values()].some((k) => k.url === 'clip')); member = true; x.c.refresh(); await x.pass(500); assert.deepEqual([...x.decks.values()].map((k) => k.url), ['m0', 'm1']);
});
test('shuffle also holds for songs put on an empty queue', async () => { const x = cabin({ random: () => 0.1 }); x.c.setShuffle(true); x.c.enqueue(album('a', 8).tracks!, 'end'); const ids = x.get().queue.map((t) => t.id); assert.notDeepEqual(ids, album('a', 8).tracks!.map((t) => t.id)); assert.equal(new Set(ids).size, 8); x.c.setShuffle(false); assert.deepEqual(x.get().queue.map((t) => t.id), album('a', 8).tracks!.map((t) => t.id)); });
test('clearing what comes next can be taken back: every song where it was, with and without shuffle', async () => {
  const x = cabin({ prefer: { ritual: false } }), ids = () => x.get().queue.map((t) => t.id).join(' '); void x.c.playAlbum(album('a', 6)); await x.pass(100); x.c.setShuffle(true); x.c.next(); await x.pass(300); const was = ids(), on = x.live();
  let undo = x.c.clearUpcoming(); assert.equal(x.get().queue.length, 2); undo(); assert.equal(ids(), was); assert.equal(x.live(), on); x.c.setShuffle(false); assert.equal(ids(), 'a1 a2 a3 a4 a5 a6'); assert.equal(x.get().queue[x.get().index].id, on);
  x.c.jump(1); await x.pass(300); undo = x.c.clearUpcoming(); x.c.enqueue(mixed(1), 'end'); undo(); assert.equal(ids(), 'a1 a2 m0 a3 a4 a5 a6', 'what was added since stays');
  undo = x.c.clearUpcoming(); void x.c.playAlbum(album('b', 2)); await x.pass(300); undo(); assert.equal(ids(), 'b1 b2', 'another record is left alone');
  void x.c.playAlbum(album('a', 6)); await x.pass(300); x.c.setShuffle(true); undo = x.c.clearUpcoming(); x.c.setShuffle(false); undo(); assert.equal(ids(), 'a1 a2 a3 a4 a5 a6', 'shuffle put out meanwhile stays out'); undo = x.c.clearUpcoming(); x.c.setShuffle(true); undo(); assert.equal(x.get().queue.length, 6); x.c.setShuffle(false); assert.equal(ids(), 'a1 a2 a3 a4 a5 a6');
});
test('the mute key at volume zero brings the sound back at the first press', () => { const x = cabin(); x.c.setVolume(0); x.c.toggleMute(); assert.deepEqual([x.get().volume, x.get().muted], [.3, false]); x.c.setVolume(.6); x.c.toggleMute(); x.c.toggleMute(); assert.deepEqual([x.get().volume, x.get().muted], [.6, false]); });
test('sleeves that were too large to save come back without disturbing the music', async () => {
  const x = cabin({ prefer: { ritual: false } }), { make } = await import('../../src/player/queue.ts'); x.c.restore(make([T('a1', 'a', 1), T('a2', 'a', 2, { cover: 'own' })], 0, false), 12); const before = x.get().queue; x.c.dress(() => undefined); assert.equal(x.get().queue, before, 'nothing found, nothing changed');
  x.c.play(); await x.pass(300); x.c.dress((t) => `cover of ${t.id}`); assert.deepEqual(x.get().queue.map((t) => t.cover), ['cover of a1', 'own']); assert.equal(x.live(), 'a1'); assert.ok(x.c.position() > 12); x.c.next(); assert.equal(x.events.filter((e) => e[0] === 'track:end').at(-1)![1].track.cover, 'cover of a1');
});
