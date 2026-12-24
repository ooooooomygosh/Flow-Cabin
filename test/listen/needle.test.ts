import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAINTED, REST, angleAt, laid, needleAt, pieces, step, type Arm } from '../../src/rooms/listen/needle.ts';
import { RECORD as R, onArc } from '../../src/rooms/listen/turn.ts';

const out = (a: number) => { const [x, y] = needleAt(a); return Math.hypot((x - R.x) / R.rx, (y - R.y) / R.ry); };
test('needle: from the first groove to the last one, always inwards, never onto the label, and at rest beside the record', () => {
  assert.ok(Math.abs(out(angleAt(0)) - .93) < .01); assert.ok(Math.abs(out(angleAt(1)) - .42) < .01); assert.ok(out(REST) > 1.15); assert.equal(angleAt(-1), angleAt(0)); assert.equal(angleAt(2), angleAt(1));
  for (let i = 1; i <= 20; i++) assert.ok(out(angleAt(i / 20)) < out(angleAt((i - 1) / 20)) && angleAt(i / 20) > angleAt((i - 1) / 20)); assert.ok(angleAt(0) > REST);
});
test('needle: at the angle of the painting the pieces lie where the painter has them', () => {
  const p = pieces(33.5 * Math.PI / 180, 0); for (const style of ['ink', 'soft'] as const) for (const n of ['bar', 'side', 'front', 'top'] as const) p[n].forEach(([x, y], i) => { const [u, v] = PAINTED[style][n][i]; assert.ok(Math.hypot(x - u, y - v) < (n === 'bar' ? 8 /* its end is inside the head */ : 3), `${style} ${n} ${i}: ${x.toFixed(1)} ${y.toFixed(1)} ${u} ${v}`); });
});
test('needle: a piece is laid with its corners on the corners', () => { const a = PAINTED.ink.side, b = pieces(.7, 2).side, [A, B, C, D, E, F] = laid(a, b); a.forEach(([x, y], i) => assert.ok(Math.hypot(A * x + C * y + E - b[i][0], B * x + D * y + F - b[i][1]) < 1e-9)); });
test('needle: it is lifted before it swings, comes down where it should, and follows the song without being lifted', () => {
  let m: Arm = { angle: REST, speed: 0, up: 0 }, t = 0; const to = angleAt(.3); while (t < 3 && !(m.angle === to && m.up === 0)) { const was = m; m = step(m, to, 1 / 60); t += 1 / 60; if (was.up < .6) assert.ok(Math.abs(m.angle - was.angle) < .02, 'not dragged over the record'); assert.ok(m.angle <= to + .02, 'not beyond it'); }
  assert.ok(t > .6 && t < 1.8, `${t}`); m = step(m, to + .002, 1 / 60); assert.deepEqual(m, { angle: to + .002, speed: 0, up: 0 });
});
test('needle: the gold line has a gap where the arm crosses the rim', () => {
  for (const a of [REST, angleAt(0), angleAt(.5), angleAt(1)]) { const { bar, side, front } = pieces(a, 0); for (let i = 0; i <= 40; i++) { const [x, y] = onArc(i / 40), inside = [bar, side, front].some(([p, q, r]) => { const ux = q[0] - p[0], uy = q[1] - p[1], vx = r[0] - p[0], vy = r[1] - p[1], d = ux * vy - vx * uy, s = ((x - p[0]) * vy - vx * (y - p[1])) / d, t = (ux * (y - p[1]) - (x - p[0]) * uy) / d; return s > 0 && s < 1 && t > 0 && t < 1; }); assert.ok(!inside, `${a.toFixed(2)} at ${i / 40}`); } }
});
