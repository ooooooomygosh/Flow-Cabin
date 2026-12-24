import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { FADE_MOST, revive, settings } from '../../src/settings/store.ts';

test('saved settings come back, damaged ones fall back to what is set now', () => {
  const now = settings.get();
  assert.deepEqual(revive({ quality: 'lossless', crossfade: 7, level: false, ritual: false, subtitle: false, song: false, keepAwake: true, closeToTray: false }), { quality: 'lossless', crossfade: 7, level: false, ritual: false, subtitle: false, song: false, keepAwake: true, closeToTray: false });
  assert.deepEqual(revive({}), now);
  assert.deepEqual(revive({ quality: 'best', crossfade: -3, level: 'yes', keepAwake: 1 } as never), now);
  assert.equal(revive({ quality: 'high' }).song, true, 'saved before there was a song at the start');
  assert.equal(revive({ crossfade: 400 }).crossfade, FADE_MOST);
  assert.equal(revive({ crossfade: NaN }).crossfade, now.crossfade);
  assert.equal(revive({ crossfade: 0 }).crossfade, 0);
});

test('the store loads before everything that reads it', () => {
  const text = readFileSync(new URL('../../src/settings/store.ts', import.meta.url), 'utf8');
  const real = [...text.matchAll(/^import (?!type).*from '(.+)'/gm)].map((m) => m[1]);
  assert.deepEqual(real, ['../lib/store.ts'], 'the player reads settings while it is still loading: importing the app here makes a circle');
});
