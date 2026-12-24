import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { WINDOWS, home, lit } from '../../src/rooms/house/windows.ts';
import type { SceneArt } from '../../src/stage/types.ts';

const on = (k: number) => WINDOWS.filter((id) => lit(k)[id]! > .99);
test('every window that is counted is one of the painting', () => {
  for (const style of ['ink', 'soft']) { const art = JSON.parse(fs.readFileSync(`public/art/${style}/house/scene.json`, 'utf8')) as SceneArt; assert.deepEqual([...WINDOWS].sort(), art.zones!.filter((z) => z !== 'house').sort(), style); }
});
test('hers is lit from the start, one more after another, the last with the bell', () => {
  assert.deepEqual(on(0), ['desk']); assert.equal(on(.999).length, WINDOWS.length - 1); assert.equal(on(1).length, WINDOWS.length); let was = 1; for (let k = 0; k <= 1; k += .001) { const n = on(k).length; assert.ok(n === was || n === was + 1, `${k}: ${was} → ${n}`); was = n; }
});
test('while nobody works somebody is in all the same', () => { const l = lit(null); assert.ok(l.desk! > .8 && l.rest! > .5); for (const id of WINDOWS) assert.ok(l[id]! > .1); });
test('coming home the study is the last window', () => { assert.ok(Object.values(home(0)).every((v) => v! < .2)); assert.ok(home(.88).desk! < .2 && home(.88).rest! > .9); assert.ok(Object.values(home(1)).every((v) => v === 1)); });
