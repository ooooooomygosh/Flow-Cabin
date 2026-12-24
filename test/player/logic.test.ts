import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Track } from '../../src/shared/types.ts';
import { CAP, cutAfter, following, insert, make, moved, pack, preceding, shuffled, unpack, without, type Queue } from '../../src/player/queue.ts';
import { continues, crossSeconds, fromDb, levelGain, powerCurve, volumeGain } from '../../src/player/gain.ts';
import { Heard } from '../../src/player/heard.ts';
import { Pulse } from '../../src/player/pulse.ts';
import { fromDoc, slim, toDoc } from '../../src/player/keep.ts';
import { codeOf, explain } from '../../src/player/words.ts';

const T = (n: number, more: Partial<Track> = {}): Track => ({ id: `t${n}`, source: 'local', title: `Song ${n}`, artists: ['A'], ...more });
const list = (n: number) => Array.from({ length: n }, (_, i) => T(i));
const ids = (q: Queue) => q.tracks.map((t) => t.id).join(' ');
const dice = (seed = 5) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

test('shuffle keeps the current track first, plays everything once and gives the order back', () => {
  for (let s = 1; s < 60; s++) {
    const r = dice(s), q = shuffled(make(list(12), 5, false), true, r); assert.equal(q.tracks[0].id, 't5'); assert.equal(q.index, 0);
    const heard = new Set<string>(); let at: Queue | null = q; for (let i = 0; i < 12; i++) { heard.add(at!.tracks[at!.index].id); at = following(at!, 'off', true, r); } assert.equal(heard.size, 12); assert.equal(at, null);
    const back = shuffled({ ...q, index: 7 }, false); assert.equal(ids(back), ids(make(list(12), 0, false))); assert.equal(back.tracks[back.index].id, q.tracks[7].id);
  }
});
test('a new shuffled round holds every track once and never opens with the last one', () => {
  for (let s = 1; s < 200; s++) { const r = dice(s), q = shuffled(make(list(4), 0, false), true, r), end = { ...q, index: 3 }, n = following(end, 'all', true, r)!; assert.equal(n.index, 0); assert.equal(new Set(n.tracks.map((t) => t.id)).size, 4); assert.notEqual(n.tracks[0].id, end.tracks[3].id); assert.equal(ids(shuffled(n, false)), 't0 t1 t2 t3'); }
});
test('no song comes back early when a new shuffled round begins', () => {
  for (const n of [2, 3, 5, 9, 20, 101]) for (let s = 1; s < 80; s++) {
    const r = dice(s), q = shuffled(make(list(n), 0, false), true, r), next = following({ ...q, index: n - 1 }, 'all', true, r)!; assert.equal(new Set(next.keys).size, n); const spot = new Map(next.keys.map((k, i) => [k, i]));
    q.keys.forEach((k, i) => assert.ok(n - i + spot.get(k)! > Math.ceil(n / 3), `${n} songs: one came back after ${n - i + spot.get(k)! - 1} others`));
  }
});
test('repeat off, all and one', () => {
  const q = make(list(3), 2, false);
  assert.equal(following(q, 'off', true), null); assert.equal(following(q, 'all', true)!.index, 0); assert.equal(following(q, 'one', true)!.index, 2); assert.equal(following(q, 'one', false)!.index, 0);
  assert.equal(preceding(make(list(3), 0, false), 'off'), null); assert.equal(preceding(make(list(3), 0, false), 'all')!.index, 2); assert.equal(preceding(q, 'off')!.index, 1);
});
test('tracks known to be unplayable are passed over in both directions', () => {
  const t = list(5); t[1].playable = t[2].playable = false; assert.equal(following(make(t, 0, false), 'all', true)!.index, 3); assert.equal(preceding(make(t, 3, false), 'all')!.index, 0);
  assert.equal(following(make([T(0, { playable: false })], 0, false), 'all', false), null);
});
test('insert, remove, move and cut keep the current track current, shuffled or not', () => {
  for (const on of [false, true]) {
    let q = shuffled(make(list(5), 2, false), on, dice(3)); const now = q.tracks[q.index].id, ok = () => assert.equal(q.tracks[q.index].id, now);
    q = insert(q, [T(10), T(11)], 'next'); ok(); assert.equal(q.tracks[q.index + 1].id, 't10'); assert.equal(q.tracks[q.index + 2].id, 't11');
    q = insert(q, [T(12)], 'end'); ok(); assert.equal(q.tracks.at(-1)!.id, 't12');
    q = moved(q, q.tracks.length - 1, 0); ok(); q = moved(q, q.index, q.tracks.length - 1); ok(); q = moved(q, 0, 99); ok(); q = moved(q, 42, 0); ok();
    q = without(q, 0); ok(); if (on) { const home = shuffled(q, false); assert.equal(home.tracks.length, q.tracks.length); assert.equal(home.tracks[home.index].id, now); }
    q = cutAfter(q); ok(); assert.equal(q.index, q.tracks.length - 1);
  }
  assert.equal(without(make(list(1), 0, false), 0).index, -1); assert.equal(without(make(list(3), 2, false), 2).index, 1);
});
test('the same song may be queued twice', () => { const a = T(1), q = make([a, T(2), a], 2, false); assert.equal(without(q, 0).index, 1); assert.equal(shuffled(shuffled(q, true, dice()), false).index, 2); });

test('replay gain respects the peak and leaves untagged files alone', () => {
  assert.equal(levelGain(T(1), false), 1);
  assert.ok(Math.abs(levelGain(T(1, { gain: -6.0206, peak: 1 }), false) - 0.5) < 1e-4);
  assert.equal(levelGain(T(1, { gain: 9, peak: 0.8 }), false), 1.25); assert.equal(levelGain(T(1, { gain: 9 }), false), 1);
  assert.ok(Math.abs(levelGain(T(1, { gain: 9, peak: 0.1 }), false) - fromDb(9)) < 1e-9);
  assert.equal(levelGain(T(1, { gain: -3, albumGain: -9 }), true), fromDb(-9)); assert.equal(levelGain(T(1, { gain: -3 }), true), fromDb(-3)); assert.equal(levelGain(T(1, { gain: NaN }), false), 1);
});
test('hand-over: gapless inside an album, otherwise no longer than a third of either track', () => {
  const a = T(1, { albumId: 'x', no: 1 }), b = T(2, { albumId: 'x', no: 2 }), c = T(3, { albumId: 'x', no: 5 }), d = T(4, { albumId: 'y', no: 1 });
  assert.ok(continues(a, b)); assert.ok(!continues(b, a)); assert.ok(continues(T(1, { albumId: 'x', no: 9, disc: 1 }), T(2, { albumId: 'x', no: 1, disc: 2 }))); assert.ok(continues(T(1, { albumId: 'x' }), T(2, { albumId: 'x' })));
  assert.equal(crossSeconds(a, b, 6, 200, 200), 0); assert.equal(crossSeconds(a, c, 6, 200, 200), 6); assert.equal(crossSeconds(a, d, 6, 12, 200), 4); assert.equal(crossSeconds(a, d, 6, 200, 9), 3); assert.equal(crossSeconds(a, d, 0, 200, 9), 0); assert.equal(crossSeconds(a, a, 6, 200, 200), 0); assert.equal(crossSeconds(a, d, 6, 200, 0), 6);
  const up = powerCurve(true), down = powerCurve(false); for (let i = 0; i < up.length; i++) assert.ok(Math.abs(up[i] ** 2 + down[i] ** 2 - 1) < 1e-6); assert.equal(up[0], 0); assert.equal(down.at(-1), 0);
  assert.equal(volumeGain(0.5, false), 0.25); assert.equal(volumeGain(0.5, true), 0);
});
test('heard time is wall clock while playing, without seeks, pauses and a closed laptop', () => {
  const h = new Heard(1000); let t = 1000, p = 0; h.tick(t, p); for (let i = 0; i < 40; i++) h.tick((t += 250), (p += 0.25)); assert.equal(h.seconds, 10);
  h.tick((t += 250), (p = 100)); assert.equal(h.seconds, 10.3); h.stop(t, p); t += 60_000; h.tick(t, p); assert.equal(h.seconds, 10.3);
  h.tick((t += 3_600_000), p); assert.equal(h.seconds, 10.3); h.tick((t += 60_000), (p += 60)); assert.equal(h.seconds, 70.3);
});

function song(sec: number, bpm: number, o: { kick: number; bass: number; hiss: number }) {
  const sr = 48000, n = 2048, r = dice(9), at = (t: number) => { const b = (t % (60 / bpm)); return o.kick * Math.sin(2 * Math.PI * (55 * b + 3 * (1 - Math.exp(-b * 30)))) * Math.exp(-b * 9) + o.bass * Math.sin(2 * Math.PI * 82 * t) + o.hiss * (r() * 2 - 1); };
  const pulse = new Pulse(sr, n / 2), wave = new Float32Array(n), spec = new Float32Array(n / 2), hits: number[] = []; let max = 0, last = 0;
  for (let f = 0; f < sec * 60; f++) {
    const t = f / 60; for (let i = 0; i < n; i++) wave[i] = at(t + (i - n) / sr + 1);
    for (let k = 1; k < 40; k++) { let a = 0, b = 0; for (let i = 0; i < n; i++) { const w = 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / n) + 0.08 * Math.cos((4 * Math.PI * i) / n), p = (2 * Math.PI * k * i) / n; a += wave[i] * w * Math.cos(p); b += wave[i] * w * Math.sin(p); } spec[k] = 10 * Math.log10((a * a + b * b) / n / n + 1e-14); } for (let k = 40; k < n / 2; k++) spec[k] = -80 + 20 * o.hiss;
    const l = pulse.read(wave, spec, 1 / 60); if (l.beat === 1 && last < 1) hits.push(t); last = l.beat; max = Math.max(max, l.rms, l.low, l.mid, l.high); assert.ok(l.rms >= 0 && l.low >= 0);
  }
  return { hits, max, pulse };
}
test('beats follow the kick and ignore steady sound', () => {
  const { hits, max, pulse } = song(10, 120, { kick: 0.6, bass: 0.08, hiss: 0.02 }), late = hits.filter((t) => t > 2); assert.ok(late.length >= 14 && late.length <= 17, `${late.length} beats in 8 s`); for (let i = 1; i < late.length; i++) assert.ok(Math.abs(late[i] - late[i - 1] - 0.5) < 0.05); assert.ok(max <= 1);
  assert.ok(song(6, 120, { kick: 0, bass: 0.4, hiss: 0.02 }).hits.length <= 1); const same = pulse.out; for (let i = 0; i < 60; i++) assert.equal(pulse.rest(1 / 60), same); assert.deepEqual({ ...same }, { rms: 0, low: 0, mid: 0, high: 0, beat: 0 });
});

test('the saved document survives a round trip, a cap and nonsense', () => {
  const q = { ...shuffled(make(list(900), 640, false), true, dice()), index: 333 }, state = { queue: [], index: 0, from: { kind: 'album' as const, id: 'x', title: '唱片' }, playing: true, loading: false, time: 12.3456, duration: 0, buffered: 0, volume: 0.4, muted: true, repeat: 'one' as const, shuffle: true, error: null, sleep: null };
  const doc = JSON.parse(JSON.stringify(toDoc(state, q))); assert.equal(doc.queue.length, CAP); const r = fromDoc(doc);
  assert.equal(r.queue.tracks[r.queue.index].id, q.tracks[333].id); assert.equal(r.time, 12.35); assert.deepEqual(r.state, { volume: 0.4, muted: true, repeat: 'one', shuffle: true, from: { kind: 'album', id: 'x', title: '唱片' } });
  const plain = shuffled(r.queue, false).tracks.map((t) => +t.id.slice(1)); assert.deepEqual(plain, [...plain].sort((a, b) => a - b));
  for (const bad of [null, 7, 'x', [], { queue: 'no' }, { queue: [null, { id: 1 }], index: 5 }, { queue: [T(1)], index: 99, time: -4, volume: 'loud', home: [4, 4], shuffle: true, from: { kind: 'x' } }]) { const v = fromDoc(bad); assert.ok(v.time >= 0); assert.equal(v.state.volume, 0.8); assert.ok(v.queue.tracks.length === 0 ? v.queue.index === -1 : v.queue.index === 0); }
  assert.deepEqual(pack(make(list(3), 1, false)).index, 1); assert.equal(unpack(list(3), 1, [2, 0, 1]).home!.length, 3);
  assert.deepEqual(slim(T(1, { cover: 'blob:abc', genre: 'x', url: 'cabin://a' })), T(1, { url: 'cabin://a' }));
});
test('a refusal is not saved, and one from an older document is forgotten', () => {
  const t = T(1, { source: 'qq', playable: false, ref: { mid: 'abc', why: 'region' } }), clean = T(1, { source: 'qq', ref: { mid: 'abc' } }); assert.deepEqual(slim(t), clean); assert.equal(t.playable, false);
  const r = fromDoc({ queue: [T(0), t, T(2)], index: 0 }).queue; assert.deepEqual(r.tracks[1], clean); assert.equal(following(r, 'all', true)!.index, 1);
});
test('errors become sentences', () => { assert.equal(codeOf({ code: 'vip' }), 'vip'); assert.equal(codeOf(new Error('x')), 'unknown'); assert.match(explain('login', T(1, { source: 'qq' })), /QQ 音乐/); assert.match(explain('gone', T(1)), /文件/); assert.equal(explain('vip', T(1, { source: 'qq' })), '这首要 QQ 音乐会员才能听'); assert.equal(explain('login', T(1, { source: 'netease' })), '登录网易云后才能听这首'); });
