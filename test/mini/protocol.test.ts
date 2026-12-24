import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slipWords } from '../../src/focus/machine.ts';
import { brief, changed, focusTime, lineAt, onward, songTime, sung, wordsOf, type MiniState } from '../../src/mini/protocol.ts';

const base: MiniState = { t: 'state', track: { id: 'a', title: 'A', artist: 'x', hearted: false }, playing: true, at: 10, stamp: 1000, duration: 60, focus: null, tint: { ground: '#111', accent: '#fff' }, pets: { who: 'cat', size: 'm', card: true, typeAlong: true, typed: null, met: true }, style: 'ink', plan: { focus: 25, rest: 5, next: null, again: 'same' }, done: null };
test('the song goes on without messages, and stops when paused or over', () => {
  assert.equal(songTime(base, 3500), 12.5); assert.equal(songTime({ ...base, playing: false }, 3500), 10); assert.equal(songTime(base, 999_000), 60); assert.equal(songTime(base, 500), 10); assert.equal(songTime({ ...base, duration: 0 }, 101_000), 110);
});
test('focus counts down, over and up', () => {
  const f = { mode: 'focus' as const, running: true, elapsed: 5, left: 3, stamp: 0, note: '', rang: false }; assert.equal(focusTime(f, 2000), 1); assert.equal(focusTime(f, 5000), -2); assert.equal(focusTime({ ...f, left: null }, 2000), 7); assert.equal(focusTime({ ...f, running: false }, 9000), 3);
});
test('lines: before, during, long gap, empty', () => {
  const l = [{ start: 1, end: 3, text: 'a' }, { start: 3.5, end: 5, text: 'b' }, { start: 20, end: 22, text: 'c' }, { start: 23, end: 24, text: ' ' }];
  assert.equal(lineAt(l, 0), -1); assert.equal(lineAt(l, 1), 0); assert.equal(lineAt(l, 3.2), 0); assert.equal(lineAt(l, 6), 1); assert.equal(lineAt(l, 10), -1); assert.equal(lineAt(l, 21), 2); assert.equal(lineAt(l, 23.5), -1); assert.equal(lineAt([], 5), -1); assert.equal(lineAt(l.slice(0, 3), 60), -1);
});
test('word fill', () => { assert.equal(sung({ start: 1, end: 2 }, 0), 0); assert.equal(sung({ start: 1, end: 2 }, 1.5), .5); assert.equal(sung({ start: 1, end: 1 }, 1), 0); assert.equal(sung({ start: 1, end: 1 }, 1.1), 1); });
test('only news is sent', () => {
  assert.ok(changed(null, base)); assert.ok(!changed(base, { ...base, at: 15.1, stamp: 6000 })); assert.ok(changed(base, { ...base, at: 40, stamp: 6000 })); assert.ok(changed(base, { ...base, playing: false })); assert.ok(changed(base, { ...base, track: { ...base.track!, hearted: true } }));
  const f = { mode: 'focus' as const, running: true, elapsed: 0, left: 100, stamp: 1000, note: '', rang: false }, a = { ...base, focus: f }; assert.ok(changed(base, a)); assert.ok(!changed(a, { ...base, at: 15, stamp: 6000, focus: { ...f, left: 95, elapsed: 5, stamp: 6000 } })); assert.ok(changed(a, { ...base, at: 15, stamp: 6000, focus: { ...f, left: 100, stamp: 6000 } }));
  assert.ok(changed(a, { ...a, focus: { ...f, rang: true } })); assert.ok(changed(base, { ...base, pets: { ...base.pets, size: 'l' } })); assert.ok(changed(base, { ...base, pets: { ...base.pets, typeAlong: false } })); assert.ok(changed(base, { ...base, done: { at: 1, what: 'x', time: '' } })); assert.ok(changed(base, { ...base, plan: { ...base.plan, rest: 15 } })); assert.ok(changed(base, { ...base, plan: { ...base.plan, again: 'next' } })); assert.ok(changed(base, { ...base, plan: { ...base.plan, next: 'x' } })); assert.ok(changed(base, { ...base, style: 'soft' }));
});
test('the letter says what the slip in the house says, and the time stands apart from a name of any length', () => {
  assert.deepEqual(wordsOf(' 写论文第三章 ', 1500), { what: '写论文第三章', time: '，25 分钟' }); assert.deepEqual(wordsOf('', 4440), { what: '做了 1 小时 14 分', time: '' });
  assert.equal(brief('写论文第三章'), '写论文第三章'); assert.equal(brief('准备周五的汇报：第二版方案和上次会议'), '准备周五的汇报：第二版方…'); assert.equal(brief('Letters Unsent, draft 3'), 'Letters Unsent, draft 3'); assert.equal(brief('Letters Unsent, the third draft'), 'Letters Unsent, the thir…');
  for (const [note, sec] of [['写论文第三章', 1500], ['', 1500], ['组会', 5400]] as const) { const w = wordsOf(note, sec); assert.equal(w.what + w.time, slipWords(note, sec)); }
});
test('one goes on with the same thing until it is ticked off, then with the next, if there is one', () => { assert.equal(onward(false, true), 'same'); assert.equal(onward(false, false), 'same'); assert.equal(onward(true, true), 'next'); assert.equal(onward(true, false), null); });
