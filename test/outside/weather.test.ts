import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AIR, KINDS, bySeason, during, fromSky, inWords, isKind, isWhite, kindOf, nameOf, over, turnTo, usual, weatherOf, windOf, type Air } from '../../src/outside/weather.ts';
import { asked, nowUrl, readNow, readTowns, townUrl, type SkyNow } from '../../src/shared/sky.ts';
import { citiesLike, isNear } from '../../src/outside/place.ts';

const sky = (o: Partial<SkyNow> = {}): SkyNow => ({ at: 0, temp: 10, code: 0, cloud: 0, wind: 8, wet: 0, snow: 0, depth: 0, ...o });
test('every number of the weather services has its word', () => {
  const says: Record<string, number[]> = { 晴: [0, 1], 多云: [2], 阴: [3], 雾: [45, 48], 小雨: [51, 53, 55, 56, 57, 61, 66, 80], 雨: [63, 65, 67, 81, 82], 雷雨: [95, 96, 99], 小雪: [71, 77, 85], 雪: [73, 75, 86] };
  for (const [name, codes] of Object.entries(says)) for (const c of codes) assert.equal(nameOf(kindOf(c)[0]), name, `code ${c}`); assert.equal(KINDS.length, 9); assert.ok(isKind('fog') && !isKind('hail') && !isKind(3));
});
test('what is measured becomes what one sees', () => {
  for (const c of [0, 1, 2, 3, 45, 48, 51, 53, 55, 61, 63, 65, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]) { const w = fromSky(sky({ code: c, cloud: 80, wind: 200, wet: 90, snow: 30, depth: 2 })); for (const k of AIR) assert.ok(w[k] >= 0 && w[k] <= 1, `${c} ${k}`); assert.ok(!(w.rain > 0 && w.snow > 0)); }
  assert.ok(fromSky(sky({ code: 65, wet: 9 })).rain > fromSky(sky({ code: 61, wet: 1 })).rain); assert.equal(fromSky(sky({ code: 95 })).thunder, 1); assert.equal(fromSky(sky({ code: 63 })).thunder, 0);
  assert.equal(fromSky(sky({ depth: .3 })).lying, 1, 'a clear day over old snow is white'); assert.equal(fromSky(sky()).lying, 0); assert.equal(fromSky(sky({ temp: -.4 })).temp, 0); assert.ok(!Object.is(fromSky(sky({ temp: -.4 })).temp, -0), 'nobody wants to read -0°'); assert.ok(windOf(0) < .1 && windOf(55) === 1);
});
test('words', () => { assert.equal(inWords(weatherOf('cloudy')), '多云'); assert.equal(inWords({ kind: 'clear', wind: .7 }), '晴，有风'); assert.equal(inWords({ kind: 'rain', wind: .95 }), '雨，风很大'); assert.equal(inWords({ kind: 'storm', wind: 1 }), '雷雨'); });
test('nobody knows: the season decides, and claims no temperature', () => {
  const jan = Date.UTC(2027, 0, 15), jul = Date.UTC(2027, 6, 15), at = (lat: number) => ({ lat }); assert.equal(bySeason(jan, at(64)).lying, 1); assert.equal(bySeason(jan, at(31)).lying, 0); assert.equal(bySeason(jan, at(-34)).kind, 'clear'); assert.equal(bySeason(jul, at(-34)).lying, 0); assert.equal(bySeason(jul, at(31)).temp, null); assert.ok(usual(jul, at(31)) > 20 && usual(jan, at(31)) < 15);
});
test('snow that lay there yesterday still lies there when nobody has answered yet', () => {
  const jan = Date.UTC(2027, 0, 15), at = { lat: 31 }, h = 3600_000, w = bySeason(jan, at, sky({ at: jan - 9 * h, code: 75, depth: .12, temp: -4 }));
  assert.ok(isWhite(w, false)); assert.deepEqual(w, { ...bySeason(jan, at), lying: 1 }, 'only the ground: it need not be snowing any more, and the temperature is not known'); assert.equal(bySeason(jan, at, sky({ at: jan - 50 * h, depth: .12 })).lying, 0, 'after two days it is anybody\'s guess');
  assert.equal(bySeason(jan, { lat: 64 }, sky({ at: jan - 9 * h })).lying, 0, 'and where none lay, none lies'); assert.deepEqual(bySeason(jan, at, null), bySeason(jan, at));
});
test('weather comes slowly and never jumps', () => {
  const a: Air = weatherOf('clear'), b: Air = weatherOf('storm'), t = turnTo(a, b, 1000, 30); let last = during(t, 1000); assert.deepEqual(last, Object.fromEntries(AIR.map((k) => [k, a[k]])));
  for (let ms = 1000; ms <= 31_000; ms += 500) { const now = during(t, ms); for (const k of AIR) assert.ok(Math.abs(now[k] - last[k]) < .035, `${k} at ${ms}`); last = now; } assert.ok(over(t, 31_000) && !over(t, 30_000)); assert.deepEqual(last, Object.fromEntries(AIR.map((k) => [k, b[k]])));
  assert.deepEqual(during(turnTo(a, b, 0, 0), 0), Object.fromEntries(AIR.map((k) => [k, b[k]])));
});
test('the paintings turn white once, and green once', () => {
  let white = false, turns = 0; const t = turnTo(weatherOf('clear'), weatherOf('snow'), 0, 30); for (let ms = 0; ms <= 30_000; ms += 500) { const w = isWhite(during(t, ms), white); if (w !== white) turns++; white = w; } assert.ok(white && turns === 1);
  const u = turnTo(weatherOf('snow'), weatherOf('rain'), 0, 30); for (let ms = 0; ms <= 30_000; ms += 500) { const w = isWhite(during(u, ms), white); if (w !== white) turns++; white = w; } assert.ok(!white && turns === 2);
});
test('the question gives nothing away', () => {
  const u = new URL(nowUrl(31.22222, 121.45806)); assert.equal(u.host, 'api.open-meteo.com'); assert.equal(u.searchParams.get('latitude'), '31.2'); assert.equal(u.searchParams.get('longitude'), '121.5'); assert.deepEqual([...u.searchParams.keys()], ['latitude', 'longitude', 'current', 'timezone']); assert.equal(u.searchParams.get('timezone'), 'UTC');
  assert.equal(new URL(townUrl('  上海 & x ')).searchParams.get('name'), '上海 & x'); assert.equal(asked('a'.repeat(99)).length, 40); assert.equal(asked(4), '');
});
test('answers are read with care', () => {
  const current = { time: '2026-12-24T03:15', interval: 900, temperature_2m: 7.4, weather_code: 61, cloud_cover: 100, wind_speed_10m: 12, precipitation: .4, snowfall: 0, snow_depth: 0, is_day: 1 };
  assert.deepEqual(readNow({ current }), { at: Date.UTC(2026, 11, 24, 3, 15), temp: 7.4, code: 61, cloud: 100, wind: 12, wet: 1.6, snow: 0, depth: 0 });
  for (const bad of [null, 4, {}, { current: null }, { current: { ...current, temperature_2m: 'x' } }, { current: { ...current, time: 'yesterday' } }, { error: true, reason: 'no' }]) assert.equal(readNow(bad), null); assert.equal(readNow({ current: { ...current, snow_depth: null } })!.depth, 0);
  const town = { name: '伦敦', latitude: 51.5, longitude: -.13, timezone: 'Europe/London', admin1: '英格兰', country: '英国' }; assert.deepEqual(readTowns({ results: [town, { ...town, latitude: 'x' }, null, { ...town, admin1: '伦敦' }] }), [{ name: '伦敦', area: '英格兰 · 英国', lat: 51.5, lon: -.13, zone: 'Europe/London' }, { name: '伦敦', area: '英国', lat: 51.5, lon: -.13, zone: 'Europe/London' }]);
  assert.deepEqual(readTowns({ generationtime_ms: 1 }), []); assert.deepEqual(readTowns('x'), []);
});
test('the large towns are known by themselves', () => { assert.equal(citiesLike('伦敦')[0].zone, 'Europe/London'); assert.equal(citiesLike('shang')[0].name, '上海'); assert.equal(citiesLike('zzzz').length, 0); assert.equal(citiesLike('').length, 0); assert.ok(isNear(citiesLike('上海')[0], { lat: 31.22, lon: 121.46 })); });
