import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, dayOf, type Day } from '../../src/days/model.ts';
import { lately } from '../../src/rooms/days/lately.ts';

const now = new Date(2026, 11, 23, 22).getTime(), today = dayOf(now), empty = (key: string): Day => ({ key, plays: [], focus: [], done: [], note: '' }) as unknown as Day;
const heard = (key: string): Day => ({ ...empty(key), plays: [{ at: now, sec: 200, track: { id: 'a' }, tint: [1, 1, 1] }] }) as unknown as Day;
test('on the first day only today lies there', () => assert.deepEqual(lately(now, empty, null, empty(today)).map((d) => d.key), [today]));
test('on the third day two more', () => { const first = addDays(today, -2); assert.deepEqual(lately(now, (k) => (k >= first ? heard(k) : empty(k)), first, heard(today)).map((d) => d.key), [today, addDays(today, -1), first]); });
test('never more than six before today, and no blank ones', () => {
  const first = addDays(today, -400), gap = addDays(today, -2), got = lately(now, (k) => (k === gap ? empty(k) : heard(k)), first, heard(today)); assert.equal(got.length, 7); assert.ok(!got.some((d) => d.key === gap)); assert.equal(got[6].key, addDays(today, -7));
});
test('a long pause ends the search', () => { let n = 0; lately(now, (k) => { n++; return empty(k); }, addDays(today, -4000), heard(today)); assert.ok(n <= 90); });
