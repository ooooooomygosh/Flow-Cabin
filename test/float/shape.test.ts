// The windows on the desktop: which form a size makes, what was saved, where the arm lies and how the tape runs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DECK, FLOATS, LAYS, PLAYER, SIZES, SKINS, STRIP, WORDS, armAt, formOf, reels, reviveFloats, roomFor, sizeBy, turnOf } from '../../src/float/shape.ts';

test('a small square is the thing itself, longer it holds the words, pushed together it is a strip', () => {
  assert.equal(formOf(PLAYER.width, PLAYER.height), 'card'); assert.equal(formOf(400, 1000), 'tall'); assert.equal(formOf(400, STRIP), 'strip'); assert.equal(formOf(PLAYER.minWidth, PLAYER.minHeight), 'strip');
  for (let h = PLAYER.minHeight, was = 0; h < 1400; h++) { const n = ['strip', 'card', 'tall'].indexOf(formOf(400, h)); assert.ok(n >= was, `${h}`); was = n; } // drawn out it never goes back to a shorter form
});
test('what an older or a broken file says becomes something that can be shown', () => {
  assert.deepEqual(reviveFloats({}), FLOATS); assert.deepEqual(reviveFloats(JSON.parse(JSON.stringify(FLOATS))), FLOATS);
  const odd = reviveFloats({ skin: 'neon', lay: 7, dye: null, size: 33, long: 'x', pinned: 0, locked: 'yes', spots: { line: { x: 1, y: 2, width: 3 }, wall: { x: 1, y: 2, width: 300, height: 400, z: 9 }, more: {} } } as never);
  assert.equal(odd.skin, 'cover'); assert.equal(odd.lay, 'line'); assert.equal(odd.dye, 'cream'); assert.equal(odd.size, 34); assert.equal(odd.locked, false); assert.deepEqual(odd.spots, { wall: { x: 1, y: 2, width: 300, height: 400 } });
  for (const { id } of SKINS) assert.equal(reviveFloats({ skin: id }).skin, id); for (const { id } of LAYS) assert.equal(reviveFloats({ lay: id }).lay, id);
  assert.equal(formOf(PLAYER.width, reviveFloats({ long: 10 }).long), 'tall', 'drawing it out always shows the words');
});
test('the letters go up and down in steps, and stop at both ends', () => { let n: number = SIZES[0]; for (const s of SIZES.slice(1)) { n = sizeBy(n, 1); assert.equal(n, s); } assert.equal(sizeBy(n, 1), n); assert.equal(sizeBy(SIZES[0], -1), SIZES[0]); });
test('larger letters get more room, and what the hand has drawn stays', () => {
  for (const { id } of LAYS) { let was = 0; for (const s of SIZES) { const r = roomFor(id, s), a = r.width * r.height; assert.ok(a >= was, `${id} ${s}`); was = a; assert.ok(r.width >= WORDS.minWidth && r.height >= WORDS.minHeight, `${id} ${s}: ${r.width} × ${r.height}`); } }
  assert.equal(roomFor('line', 48, { width: 1234, height: 10 }).width, 1234); assert.equal(roomFor('column', 48, { width: 10, height: 777 }).height, 777); assert.deepEqual(roomFor('wall', 48, { width: 500, height: 600 }), { width: 500, height: 600 });
});
test('the needle lies on the groove of the song, from the edge to the label, and beside the record when nothing plays', () => {
  const tip = (deg: number) => { const a = deg * Math.PI / 180; return Math.hypot(DECK.pivot.x + Math.cos(a) * DECK.arm - DECK.x, DECK.pivot.y + Math.sin(a) * DECK.arm - DECK.y); };
  assert.ok(Math.abs(tip(armAt(0, true)) - DECK.first) < .01); assert.ok(Math.abs(tip(armAt(1, true)) - DECK.last) < .01); for (let p = 0, was = Infinity; p <= 1; p += .05) { const r = tip(armAt(p, true)); assert.ok(r < was); was = r; }
  assert.ok(tip(armAt(.5, false)) > DECK.r); for (const bad of [NaN, -1, 2]) assert.ok(Number.isFinite(armAt(bad, true)));
});
test('the tape goes from one reel to the other, and none of it is lost', () => {
  const all = (a: number, b: number) => a * a + b * b; for (let p = 0; p <= 1; p += .1) { const [l, r] = reels(p, 70, 26); assert.ok(Math.abs(all(l, r) - all(70, 26)) < 1e-6); }
  assert.deepEqual(reels(0, 70, 26), [70, 26]); assert.deepEqual(reels(1, 70, 26), [26, 70]); assert.deepEqual(reels(NaN, 70, 26), [70, 26]); assert.ok(turnOf(26, 26) > turnOf(70, 26) * 2.6);
});
