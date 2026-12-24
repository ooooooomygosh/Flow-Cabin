import test from 'node:test';
import assert from 'node:assert/strict';
import { lunar, lunarDay, termOf } from '../../src/plan/term.ts';

test('solar terms of known years', () => {
  const known: [string, string, number][] = [['2024-01-06', '小寒', 1], ['2024-02-04', '立春', 3], ['2024-04-04', '清明', 7], ['2024-06-21', '夏至', 12], ['2024-12-21', '冬至', 24], ['2025-02-03', '立春', 3], ['2025-04-04', '清明', 7], ['2025-12-21', '冬至', 24], ['2026-02-04', '立春', 3], ['2026-02-18', '雨水', 4], ['2026-04-05', '清明', 7], ['2026-12-22', '冬至', 24], ['2027-03-21', '春分', 6]];
  for (const [key, name, card] of known) assert.deepEqual(termOf(key), { name, card }, key);
  assert.equal(termOf('2026-12-23'), null); assert.equal(termOf('2026-12-21'), null);
});
test('every year has each of the 24 once', () => { for (const y of [2025, 2026, 2030]) { const seen: string[] = []; for (let t = Date.UTC(y, 0, 1); new Date(t).getUTCFullYear() === y; t += 864e5) { const n = termOf(new Date(t).toISOString().slice(0, 10)); if (n) seen.push(n.name); } assert.equal(seen.length, 24); assert.equal(new Set(seen).size, 24); } });
test('the lunar day', () => { assert.deepEqual([1, 10, 11, 15, 20, 21, 29, 30].map(lunarDay), ['初一', '初十', '十一', '十五', '二十', '廿一', '廿九', '三十']); assert.equal(lunar('2026-02-17'), '正月初一'); assert.equal(lunar('2026-12-23'), '冬月十五'); assert.equal(lunar('2025-08-01'), '闰六月初八'); });
