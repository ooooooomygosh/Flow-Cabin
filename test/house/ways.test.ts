import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { floor, middle, neighbour, type Way } from '../../src/rooms/house/ways.ts';
import type { SceneArt, SceneId } from '../../src/stage/types.ts';

const ROOMS: SceneId[] = ['desk', 'plan', 'shop', 'listen', 'rest', 'brew', 'train', 'roof', 'days'];
const styles = ['ink', 'soft'].filter((s) => fs.existsSync(`public/art/${s}/house/scene.json`)); // the second set may still be on its way

for (const style of styles) {
  const art = JSON.parse(fs.readFileSync(`public/art/${style}/house/scene.json`, 'utf8')) as SceneArt, to = (id: SceneId, way: Way) => neighbour(ROOMS, art.things, id, way);
  test(`${style}: every room has its outline and a place for its name`, () => { for (const r of ROOMS) { assert.ok(art.things[r], r); const [x, y] = floor(art.things[r]); assert.ok(x > 0 && x < art.size[0] && y > 0 && y < art.size[1], r); } });
  test(`${style}: the arrows walk through the house as it stands`, () => {
    assert.equal(to('plan', 'right'), 'listen'); assert.equal(to('listen', 'left'), 'plan'); assert.equal(to('desk', 'right'), 'rest'); assert.equal(to('shop', 'right'), 'brew'); assert.equal(to('brew', 'right'), 'train'); assert.equal(to('rest', 'right'), 'train'); assert.equal(to('listen', 'right'), 'train'); assert.equal(to('train', 'left'), 'brew'); assert.equal(to('days', 'right'), 'roof');
    assert.equal(to('days', 'down'), 'plan'); assert.equal(to('plan', 'down'), 'desk'); assert.equal(to('desk', 'down'), 'shop'); assert.equal(to('roof', 'down'), 'listen'); assert.equal(to('brew', 'up'), 'rest'); assert.equal(to('rest', 'up'), 'listen'); assert.equal(to('listen', 'up'), 'roof');
  });
  test(`${style}: at the walls one stays where one is`, () => { assert.equal(to('shop', 'down'), 'shop'); assert.equal(to('shop', 'left'), 'shop'); assert.equal(to('days', 'up'), 'days'); assert.equal(to('train', 'right'), 'train'); });
  test(`${style}: every room can be reached from every other`, () => { for (const from of ROOMS) { const seen = new Set<SceneId>([from]), next = [from]; while (next.length) { const at = next.pop()!; for (const w of ['left', 'right', 'up', 'down'] as Way[]) { const n = to(at, w); if (!seen.has(n)) { seen.add(n); next.push(n); } } } assert.equal(seen.size, ROOMS.length, from); } });
}
test('without outlines nothing moves', () => assert.equal(neighbour(ROOMS, {}, 'desk', 'left'), 'desk'));
test('the middle of an outline', () => assert.deepEqual(middle([[0, 0], [10, 0], [10, 20], [0, 20]]), [5, 10]));
