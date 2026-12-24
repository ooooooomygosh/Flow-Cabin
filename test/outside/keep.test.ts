import test from 'node:test';
import assert from 'node:assert/strict';
import { reviveOutside, reviveScene, toKeep } from '../../src/outside/keep.ts';
import { lightAt, roomLight, scene, skyAt } from '../../src/scene/state.ts';

const fresh = { ...scene.get() }, back = (d: unknown) => ({ ...fresh, ...reviveScene(d as never, fresh) });

test('what was pinned before is let go once: the hour, the little snow, the place nobody had chosen', () => {
  const s = back({ style: 'soft', hour: 21, rain: 0, snow: .35, wind: .2, lamp: false, fps: 30, quality: 'high' });
  assert.deepEqual([s.style, s.lamp, s.fps, s.quality], ['soft', false, 30, 'high']); assert.deepEqual([s.hour, s.snow, s.follow, s.place, s.hand], [null, 0, true, null, null]);
});
test('what is chosen by hand from now on stays', () => {
  const s = back(JSON.parse(JSON.stringify(toKeep({ ...fresh, follow: false, hand: { hour: 17.5, kind: 'storm' }, place: { name: '伦敦', lat: 51.5, lon: -.1, zone: 'Europe/London' } as never })))); assert.equal(s.follow, false); assert.equal(s.hour, 17.5); assert.equal(s.kind, 'storm'); assert.equal(s.place?.zone, 'Europe/London');
  const back2 = back(JSON.parse(JSON.stringify(toKeep({ ...fresh, follow: true, hand: { hour: 17.5, kind: 'storm' } })))); assert.equal(back2.hour, null); assert.deepEqual(back2.hand, { hour: 17.5, kind: 'storm' }); // only remembered
});
test('damaged data does no harm', () => {
  for (const d of [{}, { v: 2, follow: false }, { v: 2, follow: false, hand: { hour: 99, kind: 'storm' } }, { v: 2, follow: false, hand: { hour: 3, kind: 'frogs' } }, { v: 2, place: { name: 3 } }, { style: 'oil', fps: 1000 }]) { const s = back(d); assert.equal(s.follow, true); assert.equal(s.hour, null); assert.equal(s.place, null); assert.ok(['ink', 'soft'].includes(s.style) && [30, 60].includes(s.fps)); }
  assert.deepEqual(reviveOutside({ sky: { at: 'x', now: { at: 1 } } as never, last: { rain: 3, fire: .4, bird: 'loud' } as never }), { sky: null, last: { fire: .4 } }); assert.deepEqual(reviveOutside({}), { sky: null, last: {} });
});
test('on a grey day the lamps are on inside, outside it stays day; a lamp put out in the evening does not darken the next day', () => {
  for (const lamp of [true, false]) { scene.set({ hour: 12, grey: true, lamp }); assert.deepEqual([skyAt(12), lightAt(12), roomLight(12)], ['day', 'dusk', 'dusk']); scene.set({ grey: false }); assert.equal(roomLight(12), 'day'); scene.set({ hour: 22 }); assert.deepEqual([lightAt(22), roomLight(22)], ['night', lamp ? 'night' : 'dim']); } scene.set({ ...fresh });
});
