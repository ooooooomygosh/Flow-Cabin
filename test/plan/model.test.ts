import test from 'node:test';
import assert from 'node:assert/strict';
import { add, carry, change, dueBetween, isRound, leftovers, momentOf, nextOf, nudge, ofDay, order, remove, restore, revive, same, weekOf, type Item } from '../../src/plan/model.ts';

const D = '2026-12-23', at = (h: number, m = 0, d = 23) => new Date(2026, 11, d, h, m).getTime();
const it = (id: string, p: Partial<Item> = {}): Item => ({ id, title: id, day: D, did: 0, ...p }), ids = (l: Item[]) => l.map((i) => i.id).join('');

test('a new item goes to the end, one with an hour before the next later one', () => {
  let l = add([], 'a', { title: ' 买咖啡豆 ', day: D }); assert.deepEqual(l, [{ id: 'a', title: '买咖啡豆', day: D, did: 0 }]); assert.equal(add(l, 'x', { title: '  ', day: D }), l);
  l = add(l, 'c', { title: 'c', day: D, time: '15:00' }); l = add(l, 'b', { title: 'b', day: D, time: '09:00', want: 2 }); assert.equal(ids(l), 'abc');
  l = add(l, 'n', { title: 'n', day: D, time: '01:00' }); assert.equal(ids(l), 'abcn', 'one at night is the end of the day'); l = add(l, 'd', { title: 'd', day: D, time: '23:00' }); assert.equal(ids(l), 'abcdn');
  assert.equal(ids(add([it('z', { time: '15:00', doneAt: 1 })], 'y', { title: 'y', day: D, time: '09:00' })), 'zy', 'what is done stays where it is');
});
test('changing', () => {
  const l = [it('a'), it('b', { time: '15:00' }), it('c', { day: '2026-12-24' })];
  assert.equal(change(l, 'a', { title: 'neu' })[0].title, 'neu'); assert.equal(change(l, 'a', { title: '  ' }), l, 'a title never vanishes'); assert.equal(change(l, 'q', { did: 1 }), l);
  assert.ok(!('time' in change(l, 'b', { time: undefined })[1])); assert.ok(!('want' in change([it('a', { want: 2 })], 'a', { want: undefined })[0])); assert.equal(change(l, 'a', { want: 12 })[0].want, 8);
  const moved = change(l, 'a', { day: '2026-12-24' }); assert.equal(ids(ofDay(moved, '2026-12-24')), 'ca'); assert.equal(ids(ofDay(moved, D)), 'b'); assert.equal(ids(change(l, 'a', { time: '16:00' })), 'bca');
});
test('order within a day, other days in between', () => {
  const l = [it('a'), it('x', { day: '2026-12-24' }), it('b'), it('c'), it('y', { day: '2026-12-24' })], day = (m: Item[]) => ids(ofDay(m, D));
  assert.equal(day(order(l, 'c', 'a')), 'cab'); assert.equal(day(order(l, 'a', null)), 'bca'); assert.equal(day(order(l, 'a', 'c')), 'bac'); assert.equal(order(l, 'a', 'a'), l); assert.equal(ids(ofDay(order(l, 'a', null), '2026-12-24')), 'xy');
  assert.equal(day(nudge(l, 'b', -1)), 'bac'); assert.equal(day(nudge(l, 'b', 1)), 'acb'); assert.equal(day(nudge(l, 'a', 1)), 'bac'); assert.equal(nudge(l, 'a', -1), l); assert.equal(nudge(l, 'c', 1), l);
});
test('undo puts things back where they were and leaves the rest alone', () => {
  const l = [it('a'), it('b'), it('c')]; assert.deepEqual(restore(remove(l, 'b'), l, ['b']), l); assert.deepEqual(restore(remove(l, 'a'), l, ['a']), l);
  const later = change(remove(l, 'b'), 'c', { title: 'C' }); assert.deepEqual(restore(later, l, ['b']).map((i) => i.title), ['a', 'b', 'C']); assert.equal(ids(restore(add(remove(l, 'b'), 'd', { title: 'd', day: D }), l, ['b'])), 'abcd');
  const y = [it('a', { day: '2026-12-22', time: '09:00' }), it('b', { day: '2026-12-22' }), it('c')]; assert.deepEqual(restore(carry(y, y.slice(0, 2), D), y, ['a', 'b']), y); assert.equal(ids(restore([], l, ['b'])), 'b');
});
test('what was left of yesterday', () => {
  const l = [it('a', { day: '2026-12-22', time: '09:00', want: 2, did: 1 }), it('b', { day: '2026-12-22', doneAt: 5 }), it('c', { day: '2026-12-20' }), it('d'), it('e', { day: '2026-12-01' }), it('f', { day: '2026-12-24' })];
  assert.equal(ids(leftovers(l, '', D)), 'ac'); assert.equal(ids(leftovers(l, '2026-12-21', D)), 'a', 'asked before'); assert.equal(ids(leftovers(l, D, D)), '');
  const got = carry(l, leftovers(l, '', D), D); assert.equal(ids(ofDay(got, D)), 'dac'); assert.deepEqual(got.find((i) => i.id === 'a'), it('a', { want: 2, did: 1 }), 'rounds come along, the hour does not'); assert.equal(ofDay(got, '2026-12-22').length, 1);
});
test('what comes next', () => {
  assert.equal(nextOf([], at(10)), null); assert.equal(nextOf([it('a', { doneAt: 1 }), it('b')], at(10))?.id, 'b'); for (const h of [10, 15, 17]) assert.equal(nextOf([it('t', { time: '15:00' }), it('b')], at(h))?.id, 'b', 'nobody sits down to an appointment');
  assert.equal(nextOf([it('u', { time: '18:00' }), it('t', { time: '15:00' })], at(10))?.id, 't', 'only things with an hour: the first of them'); assert.equal(nextOf([it('t', { time: '15:00' })], at(15, 5))?.id, 't'); assert.equal(nextOf([it('t', { time: '15:00' })], at(15, 31)), null, 'its hour is over');
  assert.equal(nextOf([it('a'), it('b')], at(10), 'b')?.id, 'b', 'what one was at last'); assert.equal(nextOf([it('a'), it('b', { doneAt: 1 })], at(10), 'b')?.id, 'a', 'unless it is ticked');
  assert.equal(nextOf([it('a')], at(2, 0, 24))?.id, 'a', 'two at night is still the 23rd'); assert.equal(nextOf([it('a', { day: '2026-12-24' })], at(10)), null);
});
test('one thing typed twice is one thing', () => { assert.ok(same('写论文 第三章', ' 写论文  第三章 ')); assert.ok(same('PPT 改稿', 'ppt 改稿')); assert.ok(!same('写论文', '写论文第三章')); });
test('the moment of an item', () => {
  assert.equal(momentOf(D, '15:00'), at(15)); assert.equal(momentOf(D, '01:30'), at(1, 30, 24)); assert.equal(momentOf(D, '04:00'), at(4));
  const l = [it('a', { time: '10:00' }), it('b', { time: '10:05' }), it('c', { time: '10:00', doneAt: 1 }), it('d'), it('e', { time: '09:00', day: '2026-12-24' })];
  assert.deepEqual(dueBetween(l, at(9, 59), at(10)), { due: [l[0]], next: at(10, 5) }); assert.deepEqual(dueBetween(l, at(10), at(10)), { due: [], next: at(10, 5) }, 'said once'); assert.deepEqual(dueBetween(l, at(10, 5), at(10, 6)), { due: [], next: at(9, 0, 24) }); assert.deepEqual(dueBetween(l, at(9, 0, 24), at(9, 1, 24)), { due: [], next: null });
});
test('when a session is a round', () => { assert.ok(isRound(1500, 1500)); assert.ok(isRound(1200, 1500)); assert.ok(!isRound(1199, 1500)); assert.ok(isRound(2400, 1500)); assert.ok(isRound(900, null)); assert.ok(!isRound(899, null)); assert.ok(!isRound(0, 0)); });
test('a week begins on Monday', () => { assert.deepEqual([weekOf(D)[0], weekOf(D)[6]], ['2026-12-21', '2026-12-27']); assert.equal(weekOf('2026-12-21')[0], '2026-12-21'); assert.equal(weekOf('2026-12-27')[0], '2026-12-21'); });
test('damaged documents never break a start', () => {
  for (const bad of [null, undefined, 5, 'x', [], { items: 'no' }, { items: [null, 3, {}, { id: 'a' }, { id: 'a', title: 'x', day: '2026-02-31' }] }]) assert.deepEqual(revive(bad, at(10)), { items: [], settled: '', link: null });
  const good = it('a', { title: '写', time: '15:00', want: 2, did: 1, doneAt: 7 }); assert.deepEqual(revive({ items: [good, { ...good, title: 'twice' }, it('b', { time: '25:00', want: -1, did: -3 }), it('old', { day: '2025-01-01' })], settled: D, link: 'a' }, at(10)), { items: [good, it('b')], settled: D, link: 'a' }); assert.equal(revive({ items: [good], link: 'gone' }, at(10)).link, null);
});
