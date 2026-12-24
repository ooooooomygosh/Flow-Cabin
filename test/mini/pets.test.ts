import { test } from 'node:test';
import assert from 'node:assert/strict';
import { UNDER, fallTime, landing, leanOf, revivePets, seat, shapeOf, type Size, type Who } from '../../src/mini/shape.ts';
import { ACTS, REST, needs, way, type Pose } from '../../src/mini/cat/acts.ts';
import { createStroke, createTease, wants, whim, type Around } from '../../src/mini/cat/mind.ts';

test('every shape holds its animals and its card', () => {
  for (const size of ['s', 'm', 'l'] as Size[]) for (const who of ['cat', 'dog', 'both'] as Who[]) {
    const s = shapeOf(size, who); assert.equal(s.at.length, who === 'both' ? 2 : 1); for (const x of s.at) { assert.ok(x > -s.side * .16, `${size} ${who} ${x}`); assert.ok(x + s.side < s.w + s.side * .16, `${size} ${who} ${x + s.side} ${s.w}`); }
    assert.ok(s.card.y < s.ground && s.card.y + s.card.h < s.h && s.card.x + s.card.w < s.w);
  }
});
test('wherever they are put, the whole card is on the screen and in the window, and away from the edges it does not move', () => {
  for (const size of ['s', 'm', 'l'] as Size[]) for (const who of ['cat', 'both'] as Who[]) { const s = shapeOf(size, who), left = (x: number) => x + s.card.x + leanOf(s, x, 100, 1540);
    for (let mid = 100; mid <= 1540; mid += 5) { const x = mid - s.w / 2, l = left(x); assert.ok(l >= 106 && l + s.card.w <= 1534, `${size} ${who} ${mid}: ${l}`); assert.ok(l >= x && l + s.card.w <= x + s.w, 'cut by its own window'); }
    assert.equal(leanOf(s, 500, 100, 1540), 0); }
});
test('whoever stays when the other one comes or goes has a place, and only one', () => {
  for (const one of ['cat', 'dog']) { const all: (string | null)[] = []; let leave: (() => void)[] = []; const now = (kinds: string[]) => { leave.forEach((f) => f()); leave = kinds.map((k, i) => seat(all, k, i, kinds.length)); assert.deepEqual(all, kinds); }; for (const kinds of [[one], ['cat', 'dog'], [one], ['cat', 'dog']]) now(kinds); }
  const all: (string | null)[] = [], late = seat(all, 'old', 0, 1); seat(all, 'new', 0, 1); late(); assert.deepEqual(all, ['new'], 'one that leaves late takes nobody along');
});
test('let go near the floor it falls down, elsewhere it stays, below the floor it comes up', () => {
  assert.equal(landing(500, 200, 800), 600); assert.equal(landing(100, 200, 800), 100); assert.equal(landing(700, 200, 800), 600); assert.equal(fallTime(-5), 0); assert.ok(fallTime(150) > fallTime(20));
});
test('damaged settings do no harm, and those from before they could type along are kept', () => {
  assert.deepEqual(revivePets({}), { who: 'cat', size: 'm', card: true, typeAlong: true, typed: null, met: false }); assert.deepEqual(revivePets({ who: 'cow', size: 9, card: false, typeAlong: 'x' } as never), { who: 'cat', size: 'm', card: false, typeAlong: true, typed: null, met: false });
  assert.deepEqual(revivePets({ who: 'both', size: 'l' }), { who: 'both', size: 'l', card: true, typeAlong: true, typed: null, met: false }); assert.equal(revivePets({ typeAlong: false }).typeAlong, false);
  assert.deepEqual(revivePets({ typed: { day: '2026-12-24', n: 3482 }, met: true }).typed, { day: '2026-12-24', n: 3482 }); assert.equal(revivePets({ typed: { day: 3, n: 'x' } } as never).typed, null);
});

const calm: Around = { letter: false, focus: 'none', playing: false, music: 0, held: false, alone: 0, hour: 15 }, poses = Object.keys(REST) as Pose[];
test('there is a way from every pose to every other', () => { for (const a of poses) for (const b of poses) { const w = way(a, b); assert.ok(Array.isArray(w), `${a} ${b}`); assert.ok(w.every((s) => s.ms > 0 && s.f[1] >= 0)); assert.ok(needs(w).every((n) => typeof n === 'string')); } for (const a of Object.values(ACTS)) assert.ok(a.length > 0); });
test('what it would like to do', () => {
  assert.equal(wants({ ...calm, held: true, letter: true }), 'held'); assert.equal(wants({ ...calm, letter: true, focus: 'focus' }), 'letter'); assert.equal(wants({ ...calm, focus: 'focus' }), 'read'); assert.ok(['phones', 'loafphones'].includes(wants({ ...calm, playing: true, music: 5000 })));
  for (const p of poses) for (const r of [0, .2, .5, .8, .999]) { const w = whim(p, calm, [r, r]); assert.ok(w.next > 200, p); assert.ok(w.do); }
});
test('stroking is a hand that goes to and fro, not one that passes', () => {
  const s = createStroke(); let on = false; for (let i = 0; i < 60; i++) on = s.move(100 + Math.sin(i / 3) * 30, 80, i * 30, true) || on; assert.ok(on);
  const p = createStroke(); let passed = false; for (let i = 0; i < 6; i++) passed = p.move(i * 40, 80, i * 16, i > 1 && i < 4) || passed; assert.ok(!passed); const t = createTease(); assert.equal(typeof t(0, 0, false), 'boolean');
});
test('at every size as much of the window lies below the floor, under the card and under the paws', () => { for (const size of ['s', 'm', 'l'] as Size[]) for (const who of ['cat', 'dog', 'both'] as Who[]) { const s = shapeOf(size, who); assert.equal(s.h - s.ground - 2, UNDER.paws); assert.ok(UNDER.card < s.h - s.card.y - s.card.h, 'the card itself is never cut'); } });
