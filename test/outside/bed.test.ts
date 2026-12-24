import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bedOf, isOpen, muffle, rainHeard, rainSounds, together, type Around } from '../../src/outside/bed.ts';
import { APART, FLASH, flash, nextBolt } from '../../src/outside/thunder.ts';
import { KINDS, weatherOf, type Kind } from '../../src/outside/weather.ts';
import type { SceneId } from '../../src/stage/types.ts';

const ROOMS: SceneId[] = ['desk', 'rest', 'brew', 'train', 'roof', 'house', 'listen', 'shop', 'plan', 'days'];
const at = (room: SceneId, kind: Kind = 'cloudy', o: Partial<Around> = {}): Around => ({ room, light: 'day', early: false, warm: false, air: weatherOf(kind), ...o });
test('every place has its own sound', () => {
  assert.deepEqual(Object.keys(bedOf(at('rest'))), ['fire']); assert.deepEqual(Object.keys(bedOf(at('train'))), ['train']); assert.deepEqual(Object.keys(bedOf(at('brew'))), ['cafe']); assert.deepEqual(bedOf(at('desk')), {}); assert.deepEqual(Object.keys(bedOf(at('roof'))), ['wind']);
  assert.ok(bedOf(at('roof', 'clear', { light: 'night', warm: true })).crickets); assert.ok(!bedOf(at('roof', 'clear', { light: 'night' })).crickets, 'no crickets in the cold'); assert.ok(!bedOf(at('roof', 'rain', { light: 'night', warm: true })).crickets, 'nor in the rain'); assert.ok(bedOf(at('house', 'clear', { early: true })).birds);
});
test('the weather comes along, and nothing is loud', () => {
  for (const room of ROOMS) for (const { id } of KINDS) for (const light of ['day', 'dusk', 'night'] as const) { const l = bedOf(at(room, id, { light, warm: true, early: light === 'dusk' })); assert.ok(Object.values(l).every((v) => v > 0 && v <= .65), `${room} ${id}`); assert.equal(!!l.rain, ['drizzle', 'rain', 'storm'].includes(id)); }
  assert.ok(bedOf(at('desk', 'storm')).storm); assert.ok(!bedOf(at('desk', 'drizzle')).storm); assert.ok(isOpen('roof') && !isOpen('train')); assert.ok(ROOMS.every((r) => isOpen(r) || muffle(r) < 3000));
});
test('a hand wins, also when it says silence', () => { const auto = { fire: .5, rain: .4 }; assert.deepEqual(together(auto, { fire: 0, waves: .7 }), { rain: .4, waves: .7 }); assert.deepEqual(together(auto, {}, .5), { fire: .25, rain: .2 }); assert.deepEqual(together(auto, { waves: .2 }, 0), {}); });
test('one word for two recordings', () => { for (let v = 0; v <= 1; v += .05) { const r = rainSounds(v); assert.ok(Math.abs(rainHeard(r.rain, r.storm) - v) < .012, `${v}`); } assert.equal(rainSounds(.3).storm, 0); });
test('lightning keeps its distance', () => { let s = 7; const luck = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 500; i++) { const b = nextBolt(luck); assert.ok(b.in >= APART && b.late >= 2 && b.late <= 6 && b.power > .4 && b.power <= 1); } assert.equal(flash(-1), 0); assert.equal(flash(FLASH + .01), 0); for (let t = 0; t < FLASH; t += .005) assert.ok(flash(t) >= 0 && flash(t) <= 1); });
