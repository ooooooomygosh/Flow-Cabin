import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FRESH, NAMES, PLACES, SCENES, WORDS, isPlace, reviveBeen } from '../../src/app/places.ts';

test('the next start begins where one sat last', () => {
  assert.deepEqual(reviveBeen({ last: 'roof', place: 'roof', came: '2026-12-24' }), { last: 'roof', place: 'roof', came: '2026-12-24' });
  assert.deepEqual(reviveBeen({ last: 'days', place: 'house', came: '' }), { last: 'house', place: 'house', came: '' }, 'the yard, when somebody sat there');
});
test('places of older versions and damaged ones lead to a chair, first of all to the desk', () => {
  assert.equal(FRESH.place, 'desk'); for (const d of [{}, null, undefined, { last: 'window' }, { last: 'deck', room: 'sea' }, { last: 7, room: null }, { last: ['desk'] }, { last: 'shop' }, { last: 'house', room: 'listen' }, { place: 'days' }]) assert.deepEqual(reviveBeen(d as never), FRESH);
  assert.equal(reviveBeen({ last: 'house', room: 'train' }).place, 'train', 'the house was only the way between the rooms'); assert.equal(reviveBeen({ last: 'roof', room: 'roof' }).place, 'roof');
});
test('four words lead to every room, each to its own, and the keys are the same four', () => {
  assert.deepEqual(WORDS.map((w) => w.name), ['专注', '听歌', '日程', '记录']); assert.equal(new Set(SCENES).size, 10); assert.equal(SCENES.length, 10); assert.deepEqual(SCENES.filter(isPlace), PLACES); for (const id of SCENES) assert.ok(NAMES[id]);
});
test('what the page in the settings says about the keys is what they do', () => {
  const keys = readFileSync('src/app/keys.ts', 'utf8'), page = readFileSync('src/settings/SettingsPage.tsx', 'utf8');
  for (const k of ['m', 'l', 'f', 't', 'q', 'p']) { assert.ok(keys.includes(`case '${k}':`), k); assert.ok(page.includes(`['${k.toUpperCase()}',`), k); }
  for (const k of ["['空格',", "['1 到 4', '专注，听歌，日程，记录']", "['Esc',"]) assert.ok(page.includes(k), k); assert.ok(!keys.includes("case 'c':") && !keys.includes("case 'h':") && !keys.includes("case '0':"));
});
