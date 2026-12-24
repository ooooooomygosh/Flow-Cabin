import { test } from 'node:test';
import assert from 'node:assert/strict';
import { link, rainOnGlass, rainSounds, type Air } from '../../src/outside/link.ts';

const air = (rain: number, snow: number, levels: Air['levels'] = {}): Air => ({ rain, snow, levels });
const rnd = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;

test('rain on the glass brings its sound, and back', () => {
  assert.deepEqual(link(air(0, 0), air(.3, 0)).levels, { rain: .5, storm: 0 });
  const wet = link(air(0, 0), air(.8, 0)); assert.equal(wet.levels.rain, 1); assert.equal(wet.levels.storm, .5);
  assert.equal(link(air(0, 0), air(0, 0, { rain: .5 })).rain, .3); assert.equal(link(air(0, 0), air(0, 0, { storm: .5 })).rain, .5);
  assert.equal(link(air(.3, 0, { rain: .5 }), air(.3, 0, { rain: 0 })).rain, 0); assert.deepEqual(link(air(.8, 0, { rain: 1, storm: .5 }), air(0, 0, { rain: 1, storm: .5 })).levels, { rain: 0, storm: 0 });
});
test('glass and sounds describe the same rain', () => { for (let w = 0; w <= 1.0001; w += .01) { const s = rainSounds(w); assert.ok(Math.abs(rainOnGlass(s.rain, s.storm) - w) < .011, `at ${w}`); } });
test('more sound never means less rain', () => { for (let r = 0; r <= 1; r += .1) for (let s = 0; s < 1; s += .1) { assert.ok(rainOnGlass(r, s + .1) >= rainOnGlass(r, s)); assert.ok(rainOnGlass(r + .1, s) >= rainOnGlass(r, s)); } });
test('snow brings wind; wind drives snow only while it snows', () => {
  assert.equal(link(air(0, 0), air(0, .6)).levels.wind, .3);
  assert.equal(link(air(0, .6, { wind: .3 }), air(0, 0, { wind: .3 })).levels.wind, 0);
  assert.equal(link(air(0, .2, { wind: .8 }), air(0, 0, { wind: .8 })).levels.wind, .8, 'wind set by hand stays');
  assert.equal(link(air(0, 0), air(0, 0, { wind: .4 })).snow, 0); assert.equal(link(air(0, .1, {}), air(0, .1, { wind: .4 })).snow, .8);
  assert.equal(link(air(0, .35), air(0, .35, { wind: .05 })).snow, .35, 'a first breath of wind never thins the snow');
});
test('other sounds leave the weather alone', () => { const a = air(.3, .4, { rain: .5, wind: .2 }), b = { ...a, levels: { ...a.levels, fire: .7 } }; assert.deepEqual(link(a, b), b); });
test('no loops: the result is at rest', () => {
  const r = rnd(7), v = () => (r() < .25 ? 0 : Math.round(r() * 100) / 100); let prev = air(0, .35);
  for (let i = 0; i < 4000; i++) {
    const next = { ...prev, levels: { ...prev.levels } }, k = Math.floor(r() * 5);
    if (k === 0) next.rain = v(); else if (k === 1) next.snow = v(); else next.levels[(['rain', 'storm', 'wind'] as const)[k - 2]] = v();
    const out = link(prev, next); assert.deepEqual(link(out, out), out); assert.equal(link(out, out).levels, out.levels);
    // What the hand just set is never changed under it.
    if (k === 0) assert.equal(out.rain, next.rain); else if (k === 1) assert.equal(out.snow, next.snow); else { const id = (['rain', 'storm', 'wind'] as const)[k - 2]; assert.equal(out.levels[id], next.levels[id]); }
    for (const x of [out.rain, out.snow, ...Object.values(out.levels)]) assert.ok(x >= 0 && x <= 1); prev = out;
  }
});
