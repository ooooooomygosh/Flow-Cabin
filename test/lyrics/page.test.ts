import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ahead, columnAt, columns, footOf, held, whole } from '../../src/lyrics/page.ts';

const area = { wide: 316, low: 360, turn: 542 };
test('short rows may go down to the sleeve, wide ones end above the lamp', () => { assert.equal(footOf(area, 400), 360); assert.equal(footOf(area, 700), 316); assert.equal(footOf(area, Infinity), 316); });
test('a row is seen whole or not at all', () => { assert.ok(whole(0, 100, 10, 90)); assert.ok(!whole(0, 100, 5, 90)); assert.ok(whole(-10, 100, 10, 200)); assert.ok(!whole(-30, 100, 10, 200)); });
test('the last whole row is the faintest', () => { assert.deepEqual([1, 2, 3].map((d) => ahead(d, 3)), [.72, .6, .38]); assert.deepEqual([1, 2].map((d) => ahead(d, 2)), [.6, .38]); assert.equal(ahead(1, 1), .5); });
test('the sung row lifts only as far as the next one needs', () => {
  assert.equal(held({ h: 106, first: 53, next: 60, base: 136, foot: 316 }), 53);
  const mid = held({ h: 152, first: 53, next: 106, base: 136, foot: 316 }); assert.equal(136 - mid + 152 + 106, 316);
  assert.equal(held({ h: 300, first: 53, next: 106, base: 136, foot: 316 }), 136); // never above the head of the page
});
test('columns never begin with the gap between two verses, and hold every row once', () => {
  const gap = (s: string) => [...s].map((c) => c === '_'), lay = (s: string, max: number) => columns([...s].map(() => 34), gap(s), max * 34).map(([a, b]) => s.slice(a, b));
  assert.deepEqual(lay('abcd_efgh_ij', 5), ['abcd_', 'efgh_', 'ij']); assert.deepEqual(lay('abcde_fg', 5), ['abcde', 'fg']); assert.deepEqual(lay('__a_b', 9), ['a_b']); assert.deepEqual(lay('', 5), []);
  assert.deepEqual(columns([400, 34], [false, false], 300), [[0, 1], [1, 2]]);
});
test('the column follows the song', () => { assert.equal(columnAt(0, 5, 2), 0); assert.equal(columnAt(.45, 5, 2), 2); assert.equal(columnAt(1, 5, 2), 3); assert.equal(columnAt(.9, 2, 2), 0); assert.equal(columnAt(NaN, 4, 1), 0); });
