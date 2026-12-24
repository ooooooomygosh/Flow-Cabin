import test from 'node:test';
import assert from 'node:assert/strict';
import { TERMS, daysOf, lived, momentOf, spanOf, startOf, termOn } from '../../src/rooms/days/terms.ts';

const year = (y: number) => TERMS.map((t) => startOf(y, t.no).slice(5).replace(/^0/, '').replace('-0', '-')).join(' ');
test('the days of 2024, 2025 and 2026 are those of the printed calendar', () => {
  assert.equal(year(2024), '1-6 1-20 2-4 2-19 3-5 3-20 4-4 4-19 5-5 5-20 6-5 6-21 7-6 7-22 8-7 8-22 9-7 9-22 10-8 10-23 11-7 11-22 12-6 12-21');
  assert.equal(year(2025), '1-5 1-20 2-3 2-18 3-5 3-20 4-4 4-20 5-5 5-21 6-5 6-21 7-7 7-22 8-7 8-23 9-7 9-23 10-8 10-23 11-7 11-22 12-7 12-21');
  assert.equal(year(2026), '1-5 1-20 2-4 2-18 3-5 3-20 4-5 4-20 5-5 5-21 6-5 6-21 7-7 7-23 8-7 8-23 9-7 9-23 10-8 10-23 11-7 11-22 12-7 12-22');
});
test('the turning points of the year are right to a few minutes', () => {
  // Meeus, Astronomical Algorithms, ch. 27: mean instants with their 24 periodic terms, good to a minute.
  const S = [[485, 324.96, 1934.136], [203, 337.23, 32964.467], [199, 342.08, 20.186], [182, 27.85, 445267.112], [156, 73.14, 45036.886], [136, 171.52, 22518.443], [77, 222.54, 65928.934], [74, 296.72, 3034.906], [70, 243.58, 9037.513], [58, 119.81, 33718.147], [52, 297.17, 150.678], [50, 21.02, 2281.226], [45, 247.54, 29929.562], [44, 325.15, 31555.956], [29, 60.93, 4443.417], [18, 155.12, 67555.328], [17, 288.79, 4562.452], [16, 198.04, 62894.029], [14, 199.76, 31436.921], [12, 95.39, 14577.848], [12, 287.11, 31931.756], [12, 320.81, 34777.259], [9, 227.73, 1222.114], [8, 15.45, 16859.074]];
  const P: [number, number[]][] = [[6, [2451623.80984, 365242.37404, .05169, -.00411, -.00057]], [12, [2451716.56767, 365241.62603, .00325, .00888, -.0003]], [18, [2451810.21715, 365242.01767, -.11575, .00337, .00078]], [24, [2451900.05952, 365242.74049, -.06223, -.00823, .00032]]], cos = (d: number) => Math.cos(d * Math.PI / 180);
  for (let y = 2020; y <= 2060; y++) for (const [no, p] of P) {
    const Y = (y - 2000) / 1000, j = p.reduce((s, c, i) => s + c * Y ** i, 0), T = (j - 2451545) / 36525, W = 35999.373 * T - 2.47, L = 1 + .0334 * cos(W) + .0007 * cos(2 * W), jde = j + .00001 * S.reduce((s, [a, b, c]) => s + a * cos(b + c * T), 0) / L;
    const off = Math.abs((jde - 2440587.5) * 864e5 - 70_000 - momentOf(y, no)) / 6e4; assert.ok(off < 8, `${y} ${TERMS[no - 1].name}: ${off.toFixed(1)} min`);
  }
});
test('every day of ten years lies in exactly one term, and the terms follow each other', () => {
  let was = termOn('2024-01-01'); assert.deepEqual([was.year, was.no], [2023, 24]); let seen = 0;
  for (let y = 2024; y < 2034; y++) for (const t of TERMS) { const s = spanOf(y, t.no), d = daysOf(s); assert.ok(d.length >= 14 && d.length <= 16, `${s.from} ${d.length}`); for (const k of d) { const on = termOn(k); assert.equal(`${on.year}-${on.no}`, `${y}-${t.no}`); seen++; } }
  assert.equal(seen, (Date.parse(startOf(2034, 1)) - Date.parse(startOf(2024, 1))) / 864e5);
});
test('a drawer holds the years that were lived, the latest first, and the present one from its first day on', () => {
  const was = new Set(['2025-12-25', '2026-10-24', '2026-12-08']), has = (k: string) => was.has(k), at = (no: number, today = '2026-12-23', first: string | null = '2025-12-25') => lived(no, today, first, has).map((s) => s.year);
  assert.deepEqual(at(24), [2026, 2025]); assert.deepEqual(at(20), [2026]); assert.deepEqual(at(23), [2026]); assert.deepEqual(at(1), []); assert.deepEqual(at(24, '2027-01-03'), [2026, 2025], 'January still belongs to it');
  assert.deepEqual(at(24, '2026-12-23', null), [2026], 'on the very first day there is one card'); assert.deepEqual(at(23, '2026-12-23', null), []);
  assert.deepEqual(at(1, '2027-01-05'), [2027]);
});
