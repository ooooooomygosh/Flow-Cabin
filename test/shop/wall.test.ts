import test from 'node:test';
import assert from 'node:assert/strict';
import { LAMP, LEDGES, SIZE, apart, below, glow, hang, holds, pageOf, seats, share, step, wallOf } from '../../src/rooms/shop/wall.ts';
import { AREA, BOARD, leaves, under } from '../../src/rooms/shop/crate.ts';

const full = wallOf(0, 1672), tight = wallOf(260, 1412);
test('the wall holds fewer sleeves when the picture is cut, and none of them touch', () => {
  assert.equal(full.cols, 6); assert.equal(tight.cols, 5); assert.equal(wallOf(900, 950).cols, 1);
  for (let left = 0; left < 880; left += 7) { const w = wallOf(left, 1672), s = seats([w.cols, w.cols, w.cols], w); for (const [i, q] of s.entries()) { assert.ok(q.x - SIZE / 2 >= w.left - .5 && q.x + SIZE / 2 <= w.right + .5, `${left}: ${q.x}`); if (i && s[i - 1].ledge === q.ledge) assert.ok(q.x - s[i - 1].x >= SIZE + 20); } }
});
test('few records gather under the lamps', () => {
  assert.deepEqual(share(1, 6), [0, 1, 0]); assert.deepEqual(share(5, 6), [2, 2, 1]); assert.deepEqual(share(18, 6), [6, 6, 6]); assert.deepEqual(share(40, 6), [6, 6, 6]); assert.equal(seats(share(1, 6), full)[0].x, LAMP); assert.deepEqual(seats([0, 0, 0], full), []);
  for (let n = 0; n <= 18; n++) { const s = seats(share(n, 6), full); assert.equal(s.length, n); assert.ok(s.every((q) => q.ledge < LEDGES.length)); }
});
test('the last page gathers under the lamps, and a sign has the middle ledge to itself', () => {
  assert.deepEqual(hang(20, full), [{ from: 0, rows: [6, 6, 6] }, { from: 18, rows: [1, 1, 0] }]); assert.deepEqual(hang(0, full), [{ from: 0, rows: [0, 0, 0] }]);
  assert.deepEqual(hang(2, full, true), [{ from: 0, rows: [2, 0, 0] }]); assert.deepEqual(hang(15, full, true).map((p) => p.rows), [[6, 0, 6], [3, 0, 0]]); const [a, b] = seats([2, 0, 0], full); assert.equal((a.x + b.x) / 2, LAMP); assert.equal(a.ledge, b.ledge);
});
test('every hanging holds every record once', () => {
  for (const sign of [false, true]) for (let n = 0; n < 80; n++) { const p = hang(n, tight, sign); let at = 0; for (const q of p) { assert.equal(q.from, at); at += holds(q); assert.ok(q.rows.every((r) => r <= tight.cols)); if (sign) assert.equal(q.rows[1], 0); } assert.equal(at, n); }
});
test('the arrows walk over the ledges and on to the next page', () => {
  const pages = hang(40, full), go = (k: string, at: number, page = 0) => step(k, at, page, pages, full);
  assert.equal(go('ArrowRight', -1), 0); assert.equal(go('ArrowRight', 3), 4); assert.equal(go('ArrowRight', 17), 18); assert.equal(go('ArrowLeft', 0), 0); assert.equal(go('ArrowRight', 39, 2), 39);
  assert.equal(go('ArrowDown', 2), 8); assert.equal(go('ArrowUp', 8), 2); assert.equal(go('ArrowDown', 14), 20); assert.equal(go('ArrowUp', 20, 1), 14); assert.equal(go('ArrowUp', 2), 2);
  assert.equal(go('PageDown', 2), 18); assert.equal(go('PageUp', 20, 1), 0); assert.equal(go('End', 0), 39); assert.equal(go('Home', 39, 2), 0); assert.equal(go('a', 1), null); assert.equal(step('ArrowDown', 0, 0, hang(0, full), full), null);
  assert.equal(go('ArrowRight', 3, 1), 18, 'a record from another page does not count');
  for (const sign of [false, true]) for (let n = 1; n < 49; n++) { const p = hang(n, full, sign); for (let at = 0; at < n; at++) for (const k of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) { const to = step(k, at, pageOf(at, p), p, full)!; assert.ok(to >= 0 && to < n, `${k} ${at}/${n} → ${to}`); } }
});
test('pages', () => { const p = hang(500, full); assert.equal(p.length, 28); assert.equal(pageOf(18, p), 1); assert.equal(pageOf(17, p), 0); assert.equal(pageOf(-1, p), 0); assert.equal(pageOf(499, p), 27); assert.equal(hang(18, full).length, 1); assert.ok(glow(LAMP) === 1 && glow(98) < .1); });
test('the painted sleeves in the crate are the pages: the first one in front, every page within reach', () => {
  for (const style of ['ink', 'soft']) {
    const l = leaves(style); assert.equal(l.length, 9); for (const [i, f] of l.entries()) { assert.ok(f.h > 4 && f.x >= AREA.x && f.x + f.w <= AREA.x + AREA.w); assert.equal(f.y + f.h, l[i + 1]?.y ?? BOARD); }
    for (const pages of [2, 5, 9, 28]) {
      const seen = new Set<number>(); let last = -1; for (let n = 8; n >= 0; n--) for (let x = l[n].x; x < l[n].x + l[n].w; x += 3) { const u = under(x, l[n].y + 2, pages, style); assert.equal(u.leaf.n, n); assert.ok(u.page >= last); last = u.page; seen.add(u.page); }
      assert.equal(seen.size, pages); assert.ok(seen.has(0) && seen.has(pages - 1));
    }
  }
});
test('beside a panel the names on the crates lie side by side, and the strip gives up words before it runs into the arrows', () => {
  const at = [{ x: 252, w: 96 }, { x: 602, w: 70 }, { x: 947, w: 70 }]; assert.deepEqual(apart(at, 0), [252, 602, 947]);
  for (let left = 0; left < 720; left += 9) { const l = apart(at, left); assert.ok(l[0] >= left + 12); for (const i of [1, 2]) assert.ok(l[i] >= l[i - 1] + at[i - 1].w + 8, `${left}: ${l}`); }
  for (const [left, any, count] of [[0, true, true], [390, true, true], [586, false, true], [670, false, false]] as const) assert.deepEqual(below(wallOf(left, 1345), 3), { any, count }, `${left}`); assert.equal(below(wallOf(586, 1345), 1).any, true);
  for (let left = 0; left < 690; left += 9) { const w = wallOf(left, 1345), b = below(w, 9); assert.ok(224 + (b.any ? 132 : 0) + 76 + (b.count ? 62 : 0) < w.right - w.left, `${left}`); }
});
