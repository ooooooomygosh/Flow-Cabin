import test from 'node:test';
import assert from 'node:assert/strict';
import { BREATHS, IN, OUT, MENU, breathAt, cupsOn, fillOf, kindOf, longer, pourInto, putDown, readyWords, restWords, reviveCups, reviveRest, stillWaiting, type Cup } from '../../src/rooms/brew/pot.ts';

const T = new Date(2026, 11, 23, 10, 0).getTime(), cup = (at: number, min = 5): Cup => ({ at, kind: kindOf(min).id, min });

test('every break has a name, whoever started it', () => {
  for (const k of MENU) assert.equal(kindOf(k.min), k); assert.equal(kindOf(1).name, '浓缩'); assert.equal(kindOf(8).name, '奶咖'); assert.equal(kindOf(15).name, '慢煮'); assert.equal(kindOf(90).name, '慢煮');
});
test('the jug only ever rises, also when time is added', () => {
  assert.equal(fillOf(0, 0), 0); assert.equal(fillOf(0, .4), .4); assert.equal(fillOf(0, 1), 1); assert.equal(fillOf(.6, 0), .6); assert.equal(fillOf(.6, .5), .8); assert.equal(fillOf(.6, 1), 1); assert.equal(fillOf(NaN || 0, 2), 1);
  assert.equal(longer(200), 9); assert.equal(longer(60), 6); assert.equal(longer(-3), 5); assert.equal(longer(0), 5);
});
test('the coffee cools', () => { assert.equal(readyWords(MENU[1], 0), '手冲好了，趁热喝'); assert.notEqual(readyWords(MENU[1], 10 * 60_000), readyWords(MENU[1], 0)); assert.notEqual(readyWords(MENU[1], 30 * 60_000), readyWords(MENU[1], 10 * 60_000)); });
test('cups of today, and only of today', () => {
  let c = pourInto([], cup(T)); c = pourInto(c, cup(T + 36e5, 20)); assert.equal(c.length, 2); c = pourInto(c, cup(T, 10)); assert.equal(c.length, 2); assert.equal(c[0].min, 10);
  assert.equal(cupsOn(c, T + 5 * 36e5).length, 2); assert.equal(cupsOn(c, T + 864e5).length, 0); c = pourInto(c, cup(T + 864e5)); assert.equal(c.length, 1);
  for (const d of [null, 3, 'x', {}]) assert.deepEqual(reviveCups(d), []); assert.deepEqual(reviveCups([null, 4, { at: 'x' }, { at: T, kind: 'tea', min: 5 }, { at: T, kind: 'milk', min: -1 }, cup(T)]), [cup(T)]);
});
test('a night in the kitchen belongs to the evening before, until four', () => {
  const late = new Date(2026, 11, 23, 23, 58).getTime(), after = late + 5 * 60_000, four = new Date(2026, 11, 24, 4).getTime(), r = putDown(17 * 60, '写第三章', late)!, c = pourInto([cup(T)], cup(late));
  assert.equal(stillWaiting(r, after), r); assert.equal(cupsOn(c, after).length, 2); assert.equal(pourInto(c, cup(after)).length, 3); assert.equal(stillWaiting(r, four), null); assert.equal(cupsOn(c, four).length, 0);
});
test('one minute of breathing', () => {
  assert.equal(BREATHS * (IN + OUT), 60); assert.deepEqual(breathAt(0), { k: 0, way: 'in', n: 0 }); assert.equal(breathAt(IN)!.k, 1); assert.equal(breathAt(IN)!.way, 'out'); assert.ok(breathAt(9.99)!.k < .01); assert.equal(breathAt(10)!.n, 1); assert.equal(breathAt(60), null); assert.equal(breathAt(-1), null);
  for (let t = 0, last = 0; t < 60; t += .05) { const b = breathAt(t)!; assert.ok(b.k >= 0 && b.k <= 1 && Math.abs(b.k - last) < .05, String(t)); last = b.k; }
});
test('a cup in the middle of a session keeps what was left of it', () => {
  const r = putDown(30 * 60, ' 写第三章 ', T)!; assert.deepEqual(r, { min: 30, note: '写第三章', at: T }); assert.equal(restWords(r), '做完剩下的 30 分钟');
  assert.equal(putDown(null, '', T), null); assert.equal(putDown(-20, '', T), null); assert.equal(putDown(60, '', T), null); assert.equal(putDown(120, '', T)!.min, 2); assert.match(restWords(putDown(180, '', T)!), /5 分钟/);
  assert.equal(stillWaiting(r, T + 3 * 36e5), r); assert.equal(stillWaiting(r, T + 864e5), null); assert.equal(stillWaiting(null, T), null);
  assert.deepEqual(reviveRest(JSON.parse(JSON.stringify(r))), r); for (const d of [null, 3, {}, { min: 1, at: T }, { min: 30 }, { min: 900, at: T }]) assert.equal(reviveRest(d), null);
});
