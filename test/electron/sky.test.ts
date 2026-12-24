import test from 'node:test';
import assert from 'node:assert/strict';
import { createSky } from '../../electron/shell/sky.ts';

const body = { current: { time: '2026-12-24T12:00', temperature_2m: 7.4, weather_code: 61, cloud_cover: 92, wind_speed_10m: 14, precipitation: .6, snowfall: 0, snow_depth: 0, is_day: 1 } };
const answer = (json: unknown, status = 200) => new Response(JSON.stringify(json), { status });

test('a rounded point and nothing else leaves the house, and two windows are one question', async () => {
  const seen: { url: string; init: RequestInit }[] = []; let at = 1e12; const sky = createSky({ now: () => at, fetch: async (url, init) => { seen.push({ url, init }); return answer(body); } });
  const a = await sky.now({ lat: 31.23456, lon: 121.47654 }), b = await sky.now({ lat: 31.2, lon: 121.5 }); assert.ok(a && b); assert.equal(a.temp, 7.4); assert.equal(seen.length, 1);
  const u = new URL(seen[0].url); assert.equal(u.hostname, 'api.open-meteo.com'); assert.deepEqual([u.searchParams.get('latitude'), u.searchParams.get('longitude')], ['31.2', '121.5']); assert.deepEqual([...u.searchParams.keys()].filter((k) => !['latitude', 'longitude', 'current', 'timezone', 'wind_speed_unit'].includes(k)), []);
  assert.equal(new Headers(seen[0].init.headers).get('user-agent'), 'Mozilla/5.0'); assert.equal(seen[0].init.credentials, 'omit'); at += 6 * 60_000; await sky.now({ lat: 31.2, lon: 121.5 }); assert.equal(seen.length, 2);
});
test('no network, a refusal and nonsense are all just: not now', async () => {
  for (const f of [async () => { throw new Error('offline'); }, async () => answer({}, 503), async () => answer({ current: { weather_code: 'x' } }), async () => new Response('<html>'), async () => new Response('"' + 'x'.repeat(70_000) + '"')]) { const sky = createSky({ fetch: f as never }); assert.equal(await sky.now({ lat: 31.2, lon: 121.5 }), null); }
  const sky = createSky({ fetch: async () => { throw new Error('nobody may ask'); } }); assert.equal(await sky.now(null), null); assert.equal(await sky.now({ lat: 200, lon: 0 }), null); assert.deepEqual(await sky.places('  '), []); assert.equal(await sky.places('上海'), null);
});
