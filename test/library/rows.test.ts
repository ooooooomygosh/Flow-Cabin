import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Track } from '../../src/shared/types.ts';
import { FLAT as F, TALL as T, follows, heights, placeAt, topAt, topsOf } from '../../src/library/rows.ts';

const t = (id: string, albumId?: string, album?: string): Track => ({ id, source: 'local', title: id, artists: [], albumId, album });
test('a song of the same record as the one above needs no sleeve', () => {
  assert.deepEqual(heights([t('1', 'a'), t('2', 'a'), t('3', 'b'), t('4', 'a'), t('5'), t('6')], t('0', 'a')), [F, F, T, T, T, T]); assert.deepEqual(heights([t('1', 'a')]), [T]);
  assert.ok(follows(t('2', undefined, '同名'), t('1', undefined, '同名'))); assert.ok(!follows(t('2'), t('1')));
});
test('a lifted row finds its place between rows of different heights', () => {
  const tops = topsOf([T, F, F, T, F]); assert.deepEqual(tops, [0, 52, 88, 124, 176, 212]);
  assert.equal(topAt(tops, 0, 0), 0); assert.equal(topAt(tops, 0, 1), 36); assert.equal(topAt(tops, 0, 4), 160); assert.equal(topAt(tops, 4, 0), 0); assert.equal(topAt(tops, 3, 3), 124);
  for (let from = 0; from < 5; from++) for (let to = 0; to < 5; to++) assert.equal(placeAt(tops, from, topAt(tops, from, to)), to);
  assert.equal(placeAt(tops, 2, -400), 0); assert.equal(placeAt(tops, 2, 900), 4); assert.equal(placeAt(tops, 2, -400, 1), 1);
});
