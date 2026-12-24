import test from 'node:test';
import assert from 'node:assert/strict';
import { LINES, QUAD, filled, ruled } from '../../src/rooms/desk/page.ts';

const span = (sec: number, planned: number | null, finished = sec >= (planned ?? 0)) => ({ sec, planned, finished });
test('a morning begins with an empty page', () => assert.deepEqual(filled([]), []));
test('a session that did what it set out to do fills its line', () => assert.deepEqual(filled([span(1500, 1500), span(1800, null)]), [1, 1]));
test('one that stopped early leaves less, but something', () => { assert.deepEqual(filled([span(750, 1500)]), [.5]); assert.equal(filled([span(70, 1500)])[0], .12); assert.deepEqual(filled([span(20, 1500)]), [], 'too short to be written down'); });
test('the page holds eight', () => assert.equal(filled(Array(12).fill(span(1500, 1500))).length, LINES));
test('the lines lie on the page, one behind the other', () => {
  const [[x0, y0], , [x1, y1]] = QUAD;
  for (let n = 0; n < LINES; n++) for (let u = .05; u <= .93; u += .04) { const [x, y] = ruled(n, u); assert.ok(x > x0 && x < x1 && y > y0 && y + 4 < y1, `${n} ${u}`); if (n) assert.ok(ruled(n - 1, u)[1] - y > 3, `${n} ${u}`); }
});
test('a line runs without a kink', () => { for (let n = 0; n < LINES; n++) { let last = ruled(n, .07); for (let u = .08; u <= .92; u += .01) { const p = ruled(n, u); assert.ok(p[0] > last[0] && Math.abs(p[1] - last[1]) < 1.4, `${n} ${u.toFixed(2)}`); last = p; } } });
