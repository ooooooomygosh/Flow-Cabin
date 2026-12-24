import test from 'node:test';
import assert from 'node:assert/strict';
import { during, meant, offersFor } from '../../src/plan/offers.ts';
import { nextOf, type Item } from '../../src/plan/model.ts';

const NOW = new Date(2026, 11, 23, 10, 0).getTime(), DAY = '2026-12-23', it = (id: string, p: Partial<Item> = {}): Item => ({ id, title: id, day: DAY, did: 0, ...p });
const DAYS = [it('背单词', { doneAt: NOW - 1 }), it('写论文', { want: 4, did: 2 }), it('组会', { time: '14:30' }), it('买豆子'), it('读书', { time: '21:00' }), it('取快递', { day: '2026-12-24' })];
const names = (items: Item[]) => items.map((i) => i.title);

test('an empty line stands for what comes next', () => assert.equal(meant(DAYS, '  ', NOW)?.title, '写论文'));
test('words that are on the sheet today mean that thing', () => { assert.equal(meant(DAYS, ' 买豆子 ', NOW)?.title, '买豆子'); assert.equal(meant([it('读 PPT')], '读  ppt', NOW)?.title, '读 PPT', 'however it was typed'); assert.equal(meant(DAYS, '背单词', NOW), null, 'done'); assert.equal(meant(DAYS, '取快递', NOW), null, 'tomorrow'); assert.equal(meant(DAYS, '写周报', NOW), null); });
test('what was just put down and is not done comes first', () => {
  assert.equal(nextOf(DAYS, NOW, '买豆子')?.title, '买豆子'); assert.equal(meant(DAYS, '', NOW, '买豆子')?.title, '买豆子'); assert.equal(meant(DAYS, '', NOW, '背单词')?.title, '写论文', 'that one is ticked');
  assert.equal(nextOf([it('写论文'), it('读书', { time: '21:00' })], NOW, '写论文')?.title, '写论文', 'an hour is no reason to stop'); assert.equal(nextOf([it('写论文')], NOW, '写论文')?.title, '写论文');
});
test('a session is for what stands in its line, also when that is ticked off before the end', () => {
  assert.equal(during(DAYS, '写论文', '写论文', NOW)?.title, '写论文'); assert.equal(during(DAYS, '写论文', ' 组会', NOW)?.title, '组会', 'written on the way'); assert.equal(during(DAYS, '写论文', '背单词', NOW)?.title, '背单词', 'done meanwhile');
  assert.equal(during(DAYS, '写论文', '写论文，第三章', NOW)?.title, '写论文', 'more words, the same thing'); assert.equal(during(DAYS, null, '写周报', NOW), null); assert.equal(during([it('a', { title: '跑步', doneAt: 1 }), it('b', { title: '跑步' })], null, '跑步', NOW)?.id, 'b', 'twice on the sheet: the open one');
});
test('today first, in the order of the sheet, then earlier notes', () => {
  const o = offersFor(DAYS.slice(0, 4), ['写周报', '写论文', '背单词', '听写'], '', '写论文', NOW, 4); assert.deepEqual(names(o.todo), ['组会', '买豆子']); assert.deepEqual(o.past, ['写周报', '听写'], 'neither what is open nor what is ticked today');
});
test('never more rows than there is room for', () => { const o = offersFor(DAYS, ['写周报'], '', null, NOW, 3); assert.equal(o.todo.length, 3); assert.deepEqual(names(o.todo).slice(0, 2), ['写论文', '组会']); assert.deepEqual(o.past, []); });
test('what was just written on the wall is among them, however full the sheet is', () => {
  const at = (n: number, title: string) => it(title, { id: `mxq${n}abcde` }), full = [at(5, '写论文'), at(6, '买豆子'), at(2, '还书'), at(7, '回信'), at(9, '收拾书桌'), at(1, '洗衣服')];
  assert.deepEqual(names(offersFor(full, [], '', 'mxq5abcde', NOW, 3).todo), ['买豆子', '还书', '收拾书桌']); assert.deepEqual(names(offersFor(full.slice(0, 4), [], '', 'mxq5abcde', NOW, 3).todo), ['买豆子', '还书', '回信']); assert.deepEqual(names(offersFor(full, [], '', null, NOW, 6).todo), names(full));
});
test('typing narrows both', () => { const o = offersFor(DAYS, ['写周报', '听写', '散步'], '写', null, NOW); assert.deepEqual(names(o.todo), ['写论文']); assert.deepEqual(o.past, ['写周报', '听写']); });
test('something picked from the sheet is not a search', () => { const o = offersFor(DAYS, [], '买豆子', '买豆子', NOW); assert.deepEqual(names(o.todo), ['写论文', '组会', '读书']); });
