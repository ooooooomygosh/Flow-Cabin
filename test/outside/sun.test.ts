import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hourThere, momentOf, offsetAt, placeOf, revivePlace, zoneHere, type Place } from '../../src/outside/place.ts';
import { dayAt, goldAt, heightOf, lightOn } from '../../src/outside/sun.ts';

const city = (zone: string): Place => placeOf(zone), at = (p: Place, date: string, h = 12) => momentOf(p.zone, Date.parse(`${date}T12:00:00Z`), h), HM = (p: Place, t: number | null) => { if (t == null) return '—'; const m = Math.round(hourThere(p.zone, t) * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const near = (a: string, b: string, most: number, what: string) => { const n = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3), d = Math.abs(n(a) - n(b)); assert.ok(Math.min(d, 1440 - d) <= most, `${what}: ${a}, the table says ${b}`); };

test('sunrise and sunset at the solstices, against printed tables', () => {
  const table: [string, string, string, string][] = [
    ['Europe/London', '2026-06-21', '04:43', '21:21'], ['Europe/London', '2026-12-21', '08:04', '15:53'], ['Australia/Sydney', '2026-06-21', '07:00', '16:54'], ['Australia/Sydney', '2026-12-22', '05:41', '20:05'],
    ['Atlantic/Reykjavik', '2026-06-21', '02:55', '00:03'], ['Atlantic/Reykjavik', '2026-12-21', '11:22', '15:30'], ['Asia/Shanghai', '2026-06-21', '04:51', '19:01'], ['Asia/Shanghai', '2026-12-22', '06:49', '16:56'],
  ];
  for (const [zone, date, rise, set] of table) { const p = city(zone), d = dayAt(at(p, date), p); near(HM(p, d.rise), rise, 3, `${zone} ${date} rise`); near(HM(p, d.set), set, 3, `${zone} ${date} set`); }
});

test('the far north: no night in June, no day in December', () => {
  const p = city('Arctic/Longyearbyen'), june = dayAt(at(p, '2026-06-21'), p), december = dayAt(at(p, '2026-12-21'), p);
  assert.deepEqual([june.rise, june.set, june.up, december.rise, december.set, december.up], [null, null, true, null, null, false]);
  for (const h of [0, 6, 12, 18]) { assert.equal(lightOn(at(p, '2026-06-21', h), p), 'day'); assert.equal(lightOn(at(p, '2026-12-21', h), p), 'night'); }
  const r = city('Atlantic/Reykjavik'); for (let h = 0; h < 24; h += .5) assert.notEqual(lightOn(at(r, '2026-06-21', h), r), 'night', `a white night at ${h}`);
});

test('dawn and dusk last as long as twilight does, and every day has its light in order', () => {
  const run = (zone: string, date: string) => { const p = city(zone), out: [string, number][] = []; for (let h = 0; h < 24; h += 1 / 60) { const l = lightOn(at(p, date, h), p); if (out.at(-1)?.[0] !== l) out.push([l, h]); } return out; };
  const spring = run('Asia/Shanghai', '2026-03-20'), d = dayAt(at(city('Asia/Shanghai'), '2026-03-20'), city('Asia/Shanghai')); assert.deepEqual(spring.map((x) => x[0]), ['night', 'dusk', 'day', 'dusk', 'night']);
  const [, dawn, day, dusk, night] = spring.map((x) => x[1]), k = (d.rise! - d.dawn!) / 60_000 / 28, rise = hourThere('Asia/Shanghai', d.rise!), set = hourThere('Asia/Shanghai', d.set!);
  for (const [got, want] of [[rise - dawn, 35], [day - rise, 35], [set - dusk, 60], [night - set, 30]]) assert.ok(Math.abs(got * 60 - want * k) < 2, `${got * 60} for ${want * k}`);
  const london = run('Europe/London', '2026-06-21').map((x) => x[1]), sg = run('Asia/Singapore', '2026-06-21').map((x) => x[1]); assert.ok(london[2] - london[1] > 1.6 * (sg[2] - sg[1]), 'longer in the north');
  assert.deepEqual(run('Europe/London', '2026-12-21').map((x) => x[0]), ['night', 'dusk', 'day', 'dusk', 'night']);
});

test('the height of the sun, and the gold before the evening', () => {
  const sh = city('Asia/Shanghai'), noon = dayAt(at(sh, '2026-06-21'), sh).noon; assert.ok(Math.abs(heightOf(noon, sh) - (90 - 31.2 + 23.44)) < .1); assert.equal(goldAt(noon, sh), 0);
  const d = dayAt(at(sh, '2026-12-22'), sh); assert.ok(Math.abs(heightOf(d.set!, sh) + .833) < .02); assert.ok(goldAt(d.set! - 90 * 60_000, sh) > .2); assert.equal(goldAt(d.set! + 60_000, sh), 0);
});

test('time zones: every one of this machine has a city, old names and strange ones too', () => {
  const none = Intl.supportedValuesOf('timeZone').filter((z) => z.includes('/') && !z.startsWith('Etc/') && !placeOf(z).name); assert.deepEqual(none, []); assert.ok(zoneHere().length > 1);
  assert.deepEqual(placeOf('Asia/Calcutta'), { name: '加尔各答', lat: 22.5, lon: 88.4, zone: 'Asia/Calcutta' }); assert.equal(placeOf('America/Indianapolis').name, '印第安纳波利斯'); assert.equal(placeOf('US/Pacific').name, '洛杉矶');
  assert.deepEqual([placeOf('Etc/GMT-8').name, placeOf('Etc/GMT-8').lon], ['', 120]);
  assert.equal(offsetAt('Asia/Kathmandu', Date.UTC(2026, 0, 1)), 5.75); assert.equal(offsetAt('Australia/Sydney', Date.UTC(2026, 0, 1)), 11); assert.equal(offsetAt('Australia/Sydney', Date.UTC(2026, 6, 1)), 10);
  // the night the clocks change: twelve o'clock is still twelve o'clock
  const p = city('Europe/London'); for (const date of ['2026-03-29', '2026-10-25']) for (const h of [0.5, 12, 23.5]) assert.ok(Math.abs(hourThere(p.zone, at(p, date, h)) - h) < .001, `${date} ${h}`);
});

test('the zone of this computer is asked for once a minute, not with every frame', (t) => {
  const real = Intl.DateTimeFormat, T = Date.now() + 1e9; let n = 0; Intl.DateTimeFormat = function (...a: []) { n++; return new real(...a); } as never; t.after(() => { Intl.DateTimeFormat = real; });
  for (let i = 0; i < 1000; i++) zoneHere(T + i * 50); assert.equal(n, 1); zoneHere(T + 61_000); assert.equal(n, 2); zoneHere(T - 1e6); assert.equal(n, 3, 'a clock that was put back');
});
test('a place from a damaged file is no place', () => {
  for (const bad of [null, 7, {}, { name: 'x', lat: 91, lon: 0, zone: 'UTC' }, { name: '', lat: 1, lon: 1, zone: 'UTC' }, { name: 'x', lat: '1', lon: 1, zone: 'UTC' }]) assert.equal(revivePlace(bad), null);
  assert.deepEqual(revivePlace({ name: '杭州', lat: 30.3, lon: 120.2, zone: 'Asia/Shanghai', more: 1 }), { name: '杭州', lat: 30.3, lon: 120.2, zone: 'Asia/Shanghai' });
});
