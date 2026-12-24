import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JUMP, Spring, cascade, flowTune, type Tune } from '../../src/lyrics/spring.ts';
import { lineAt, momentAt, timeline } from '../../src/lyrics/timeline.ts';
import { atomize, phrases, pieces } from '../../src/lyrics/atoms.ts';
import { isCJK, isRomaji } from '../../src/lyrics/script.ts';
import type { LyricLine, Lyrics } from '../../src/lyrics/types.ts';

/** Fine numerical integration of the same spring, to check the closed form against. */
function integrate(from: number, to: number, v: number, t: number, s: Tune): number { let x = from; const h = 1e-5; for (let i = 0; i < t / h; i++) { v += ((-s.k * (x - to) - s.c * v) / s.m) * h; x += v * h; } return x; }

test('spring: agrees with integration when under-, critically and over-damped', () => {
  for (const tune of [JUMP, flowTune(.2), flowTune(5), { k: 100, c: 2 * Math.sqrt(100 * .9), m: .9 }]) for (const t of [.05, .2, .45]) {
    const s = new Spring(0); s.to(100, 0, tune); assert.ok(Math.abs(s.step(t) - integrate(0, 100, 0, t, tune)) < .05, `k ${tune.k} t ${t}`);
  }
});
test('spring: a new target keeps position and speed', () => {
  const s = new Spring(0); s.to(100, 0, JUMP); const a = s.step(.1), v = (s.step(.1005) - a) / .0005; s.to(-50, .1, JUMP); const b = s.step(.1), v2 = (s.step(.1005) - b) / .0005;
  assert.ok(Math.abs(a - b) < .01); assert.ok(Math.abs(v - v2) < Math.abs(v) * .12, `${v} ${v2}`);
});
test('spring: comes to rest exactly on target', () => { const s = new Spring(10); s.to(200, 0, flowTune(3)); for (let t = 0; t < 2; t += 1 / 60) s.step(t); assert.equal(s.step(2), 200); assert.equal(s.moving, false); });
test('spring: normal play never overshoots', () => { const s = new Spring(0); s.to(100, 0, flowTune(3)); for (let t = 0; t < 1.5; t += 1 / 120) assert.ok(s.step(t) <= 100.001); });
test('spring: waits for its delay, and a newer order replaces it', () => { const s = new Spring(0); s.to(100, 0, JUMP, .2); assert.equal(s.step(.1), 0); assert.equal(s.goal, 100); s.to(40, .1, JUMP, .05); assert.equal(s.goal, 40); assert.ok(s.step(.3) > 0); for (let t = .3; t < 2; t += .02) s.step(t); assert.equal(s.step(2), 40); });
test('spring: sliding moves everything by the same amount', () => { const a = new Spring(0), b = new Spring(0); a.to(100, 0, JUMP); b.to(100, 0, JUMP); b.slide(-30); assert.ok(Math.abs(a.step(.2) - 30 - b.step(.2)) < 1e-9); assert.equal(b.goal, 70); });
test('cascade: 50 ms steps that shrink after the active line', () => { assert.deepEqual(cascade(10, 2).map((x) => Math.round(x * 1000)), [0, 50, 100, 148, 193, 236, 277, 316, 354, 389]); });

const L = (start: number, end: number, text = '字'): LyricLine => ({ start, end, text });
const data = (lines: LyricLine[], kind: Lyrics['kind'] = 'word'): Lyrics => ({ kind, lines, from: '' });

test('timeline: lines light a little early and hand over to each other', () => {
  const r = timeline(data([L(1, 3), L(3.4, 5), L(5, 7)])); assert.ok(r[0].on < 1); assert.ok(r[1].on < 3.4 && r[1].on >= 3); assert.equal(r[0].off, r[1].on); assert.equal(r[1].off, r[2].on);
});
test('timeline: silences of seven seconds get a row, the intro too', () => {
  const r = timeline(data([L(9, 11), L(12, 14), L(24, 26)])); assert.deepEqual(r.map((x) => x.line), [-1, 0, 1, -1, 2]); assert.equal(r[0].on, 0); assert.ok(r[3].on > 14 && r[3].off <= 24); assert.equal(timeline(data([L(5, 6)])).length, 1);
});
test('timeline: medium silences let the line go without dots', () => { const r = timeline(data([L(1, 3), L(8, 9)])); assert.equal(r.length, 2); assert.ok(r[0].off < 4); });
test('timeline: two voices stay lit together, the page waits for the first', () => {
  const r = timeline(data([L(1, 6), L(3, 7), L(8, 9)])), m = momentAt(r, 4); assert.deepEqual(m.lit, [0, 1]); assert.equal(m.focus, 0); assert.deepEqual(momentAt(r, 6.5).lit, [1]);
});
test('timeline: a broken end does not freeze the page', () => { const r = timeline(data([L(1, 500), L(3, 4), L(5, 6), L(7, 8), L(9, 10)])); assert.ok(r[0].off <= 7); });
test('moment: before, during, after, and when to look again', () => {
  const r = timeline(data([L(3, 5), L(5, 7)], 'line')); assert.deepEqual(momentAt(r, 0).lit, []); assert.equal(momentAt(r, 0).focus, 0); assert.equal(momentAt(r, 0).until, r[0].on); assert.equal(momentAt(r, 4).focus, 0); assert.equal(momentAt(r, 6).focus, 1); assert.deepEqual(momentAt(r, 60).lit, []); assert.equal(momentAt(r, 60).until, Infinity);
});
test('line at: gaps answer -1, short ones belong to the line', () => {
  const a = [L(2, 4), L(5, 6), L(20, 22)]; assert.deepEqual(lineAt(a, 0), { index: -1, until: 2 }); assert.equal(lineAt(a, 4.5).index, 0); assert.deepEqual(lineAt(a, 5), { index: 1, until: 7.2 }); assert.deepEqual(lineAt(a, 12), { index: -1, until: 20 }); assert.equal(lineAt(a, 21).index, 2); assert.equal(lineAt(a, 30).index, -1); assert.equal(lineAt([], 3).index, -1);
});

test('pieces: characters, words and marks', () => {
  assert.deepEqual(pieces('窗外，下雨'), ['窗', '外，', '下', '雨']); assert.deepEqual(pieces('“好”了'), ['“好”', '了']); assert.deepEqual(pieces('hello big world'), ['hello ', 'big ', 'world']); assert.deepEqual(pieces("don't 走"), ["don't ", '走']); assert.deepEqual(pieces('シャツ'), ['シャ', 'ツ']); assert.deepEqual(pieces('(好)'), ['(好)']);
});
test('atoms: long words are cut in proportion, spaces and glue are kept', () => {
  const a = atomize([{ text: '窗外的雨 ', start: 0, end: 4 }, { text: '下了', start: 4, end: 5 }]); assert.deepEqual(a.map((x) => x.text), ['窗', '外', '的', '雨', '下', '了']); assert.equal(a[1].start, 1); assert.equal(a[3].space, true); assert.equal(a[5].end, 5); assert.deepEqual(phrases(a).map((p) => p.length), [4, 2]);
  const e = atomize([{ text: 'beau', start: 0, end: 1 }, { text: 'ti', start: 1, end: 2 }, { text: 'ful ', start: 2, end: 3 }, { text: 'day', start: 3, end: 4 }]); assert.deepEqual(e.map((x) => x.glue), [false, true, true, false]); assert.equal(phrases(e).length, 1);
  assert.deepEqual(atomize([{ text: '走', start: 0, end: 1 }, { text: '吧', start: 1, end: 2 }, { text: '。', start: 2, end: 2.4 }]).map((x) => x.text), ['走', '吧。']);
});
test('atoms: times never run backwards', () => { let t = 0; for (const a of atomize([{ text: '夜はまだ ', start: 1, end: 2 }, { text: 'long way ', start: 2, end: 4 }, { text: 'ー', start: 4, end: 5 }])) { assert.ok(a.start >= t && a.end >= a.start); t = a.start; } });
test('script: romaji and scripts', () => { assert.ok(isRomaji('kimi no namae wo yonda')); assert.ok(isRomaji('zutto matteita yo')); assert.ok(!isRomaji('the night is still young')); assert.ok(!isRomaji('walking through the rain')); assert.ok(isCJK('夜') && isCJK('ね') && !isCJK('a')); });
