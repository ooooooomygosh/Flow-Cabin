import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Track } from '../../src/shared/types.ts';
import { FLAT as F, TALL as T, follows, goesOn, heights, placeAt, sheet, topAt, topsOf } from '../../src/library/rows.ts';
import { looseId } from '../../src/shared/loose.ts';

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
test('loose songs that share a sleeve on the shelf are no record: in a queue each keeps its own name', () => { const x = looseId('一个文件夹'); assert.ok(!follows(t('2', x), t('1', x))); assert.deepEqual(heights([t('1', x), t('2', x), t('3', 'a'), t('4', 'a')]), [T, T, T, F]); });
test('a sheet shows every song if they fit, a little closer if need be, and otherwise ends in half a row', () => {
  assert.deepEqual(sheet(5, 400, 33, 30), { row: 33, high: 165 }); assert.deepEqual(sheet(12, 384, 33, 30), { row: 32, high: 384 }); // twelve songs in 384: closer, and none is missing
  for (const room of [150, 210, 300, 384, 500]) { const s = sheet(40, room, 33, 30); assert.equal(s.row, 33); assert.equal((s.high / 33) % 1, .5, `${room}`); assert.ok(s.high <= room, `${room}: ${s.high}`); }
  assert.equal(sheet(40, 60, 33, 30).high, 3.5 * 33, 'three and a half rows at the least');
  const el = (scrollTop: number) => ({ scrollTop, clientHeight: 200, scrollHeight: 400 }); assert.ok(goesOn(el(0)) && goesOn(el(150))); assert.ok(!goesOn(el(200)) && !goesOn({ scrollTop: 0, clientHeight: 200, scrollHeight: 200 }));
});
