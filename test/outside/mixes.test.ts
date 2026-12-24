import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOST, STARTERS, inWords, isOn, loudest, nameFor, revive, snapshot } from '../../src/outside/mixes.ts';
import { link, rainOnGlass } from '../../src/outside/link.ts';
import { body, clock, skyAt } from '../../src/outside/sky.ts';

test('starters are already at rest: their weather and sounds agree', () => {
  assert.ok(STARTERS.length <= MOST);
  for (const m of STARTERS) { assert.equal(m.rain, rainOnGlass(m.levels.rain, m.levels.storm), m.name); const a = { rain: m.rain, snow: m.snow, levels: m.levels }; assert.deepEqual(link(a, a), a); }
});
test('a mix knows when it is on', () => {
  const m = STARTERS[1]; assert.ok(isOn(m, m)); assert.ok(isOn(m, { ...m, levels: { ...m.levels, wind: 0 } })); assert.ok(!isOn(m, { ...m, levels: { ...m.levels, wind: .4 } })); assert.ok(!isOn(m, { ...m, hour: 3 })); assert.deepEqual(snapshot({ ...m, levels: { rain: .5, fire: 0 } }).levels, { rain: .5 });
});
test('names', () => {
  const m = { ...STARTERS[2], levels: {} }; assert.equal(nameFor(m, 12, []), '傍晚安静'); assert.equal(nameFor(m, 12, ['傍晚安静']), '傍晚安静 2'); assert.equal(nameFor({ ...m, hour: null, snow: .6 }, 6, []), '清晨大雪'); assert.equal(nameFor({ ...m, rain: .9 }, 6, []), '傍晚大雨'); assert.equal(nameFor(STARTERS[0], 21, []), '夜里大雪'); assert.equal(nameFor({ ...m, levels: { train: .3, crickets: .5 } }, 6, []), '傍晚夜虫');
});
test('the room in a few words', () => {
  const w = (rain: number, snow: number, levels = {}) => inWords({ rain, snow, levels });
  assert.equal(w(0, 0), ''); assert.equal(w(.4, 0, { fire: .6, rain: .5 }), '下着雨 · 炉火'); assert.equal(w(.9, 0), '下着大雨'); assert.equal(w(0, .3, { waves: .2, birds: .7, cafe: .4 }), '下着雪 · 鸟鸣 · 咖啡馆'); assert.equal(w(.2, .3), '雨夹着雪'); assert.equal(w(0, 0, { wind: .6 }), '起风了');
  assert.deepEqual(loudest({ rain: 1, fire: .01, train: .4 }), ['列车']);
});
test('damaged documents', () => {
  assert.equal(revive(null), null); assert.deepEqual(revive([]), []); assert.equal(revive([{ title: 'x' }])!.length, 0);
  const [m] = revive([{ name: '很长很长很长很长很长很长的名字', place: 'sea', rain: 9, hour: 'x', levels: { waves: .5, fire: -1 } }])!; assert.equal(m.rain, 1); assert.equal(m.hour, null); assert.equal(m.name.length, 12); assert.deepEqual(m.levels, { waves: .5 });
  assert.equal(revive(Array(20).fill(STARTERS[0]))!.length, MOST);
});
test('sky and clock', () => {
  assert.equal(skyAt(0).mid, skyAt(24).mid); assert.notEqual(skyAt(13).mid, skyAt(1).mid); for (let h = 0; h <= 24; h += .1) assert.match(skyAt(h).low, /^rgb\(\d+ \d+ \d+\)$/);
  assert.deepEqual(body(12), { sun: true, up: 1 }); assert.equal(body(0).sun, false); assert.ok(Math.abs(body(0).up - 1) < 1e-9); assert.ok(body(5).up < 1e-9); assert.ok(body(18.2).sun); for (let h = 0; h <= 24; h += .1) assert.ok(body(h).up > -1e-9);
  assert.equal(clock(24), '00:00'); assert.equal(clock(7.5), '07:30'); assert.equal(clock(23.9999), '00:00');
});
