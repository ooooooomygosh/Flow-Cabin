import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SCENES, reviveBeen } from '../../src/app/places.ts';

test('the next start begins where the last one ended', () => {
  assert.deepEqual(reviveBeen({ last: 'roof', room: 'roof' }), { last: 'roof', room: 'roof' });
  assert.deepEqual(reviveBeen({ last: 'house', room: 'train' }), { last: 'house', room: 'train' });
});
test('places of older versions and damaged ones lead to the house', () => {
  const fresh = { last: 'house', room: 'desk' };
  for (const d of [{}, null, undefined, { last: 'window' }, { last: 'deck', room: 'sea' }, { last: 7, room: null }, { last: ['desk'] }]) assert.deepEqual(reviveBeen(d as never), fresh);
  assert.deepEqual(reviveBeen({ last: 'shop' }), { last: 'shop', room: 'shop' }, 'saved before the house remembered its last room');
});
test('nine rooms for nine keys, and the page in the settings says so', () => {
  assert.equal(new Set(SCENES).size, 9); const keys = readFileSync('src/app/keys.ts', 'utf8'), page = readFileSync('src/settings/SettingsPage.tsx', 'utf8');
  for (const k of ['m', 'l', 'f', 't', 'q', '0', 'h']) assert.ok(keys.includes(`case '${k}':`), k);
  for (const k of ['空格', '1 到 9', '0 或 H', "'M'", "'L'", "'F'", "'T'", "'Q'", "'Esc'"]) assert.ok(page.includes(k), k);
});
