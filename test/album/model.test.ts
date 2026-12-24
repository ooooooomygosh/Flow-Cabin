import test from 'node:test';
import assert from 'node:assert/strict';
import { CATS, askew, catId, clockOf, dateOf, lineOf, pages, pick, readMoments, readPhoto, shots, spreadOf, wholeRecord, yearOf, years, type Moment, type Photo } from '../../src/album/model.ts';
import { bookAt, heldAt, printOn, sight } from '../../src/album/place.ts';

const at = (m: number, d: number, h = 12) => new Date(2026, m - 1, d, h).getTime();
const photo = (id: string, t: number, o: Partial<Photo> = {}): Photo => ({ id, at: t, room: 'desk', text: '', ...o });

test('damaged entries are left out, the others stay', () => {
  assert.equal(readPhoto(null), null); assert.equal(readPhoto({ id: 'a', room: 'desk' }), null); assert.equal(readPhoto({ id: 'a', at: 'x', room: 'desk' }), null);
  assert.deepEqual(readPhoto({ id: 'a', at: 5, room: 'desk', song: { title: '开灯' }, junk: 1 }), { id: 'a', at: 5, room: 'desk', text: '', song: { title: '开灯', artist: '' } });
  assert.deepEqual(readMoments([{ no: 3, at: 1 }, { no: 3, at: 2 }, { no: 3, at: 70 * 864e5 }, { no: 15, at: 1 }, { no: 1.5, at: 1 }, null, { no: 4, at: 9, text: '哈', gone: true }]), [{ no: 3, at: 1 }, { no: 3, at: 70 * 864e5 }, { no: 4, at: 9, text: '哈', gone: true }]);
  assert.deepEqual(readMoments('x'), []); assert.deepEqual(readMoments(undefined), []);
});
test('one moment a day, each once, rather one from this room', () => {
  assert.equal(pick([], 'brew', at(12, 23), .9), 10); assert.equal(pick([], 'desk', at(12, 23), 0), 1); assert.equal(pick([], 'desk', at(12, 23), .999), 3);
  assert.equal(pick([{ no: 5, at: at(12, 23, 9) }], 'brew', at(12, 23, 23), 0), null, 'there was one today'); assert.equal(pick([{ no: 5, at: at(12, 23, 23) }], 'brew', at(12, 24, 2), 0), null, 'the night belongs to the evening');
  assert.equal(pick([{ no: 10, at: at(12, 1), gone: true }], 'brew', at(12, 23), 0), 1, 'taken out does not come back');
});
test('three days in a row, then about every third day, and never the end of it', () => {
  let had: Moment[] = []; const start = at(1, 1, 21), when: number[] = []; for (let d = 0; d < 365; d++) { const now = start + d * 864e5, no = pick(had, 'roof', now, .5); if (no) { had = [...had, { no, at: now }]; when.push(d); } }
  assert.deepEqual(when.slice(0, 3), [0, 1, 2]); assert.ok(had.length > 60 && had.length < 160, `${had.length} in a year`); assert.equal(new Set(had.slice(0, 14).map((m) => m.no)).size, 14, 'all of them before one comes back');
  for (const no of new Set(had.map((m) => m.no))) { const t = had.filter((m) => m.no === no).map((m) => m.at); for (let i = 1; i < t.length; i++) assert.ok(t[i] - t[i - 1] >= 59 * 864e5, 'sixty days between two prints of one picture'); }
  assert.equal(pick([{ no: 1, at: at(1, 1) }, { no: 2, at: at(1, 2) }, { no: 3, at: at(1, 3) }], 'desk', at(1, 4), 0, false), null); const all: Moment[] = CATS.map((_, i) => ({ no: i + 1, at: at(1, i + 1), ...(i === 3 && { gone: true as const }) }));
  assert.equal(pick(all, 'plan', at(6, 1), 0, true), 1, 'one that was taken out stays out'); assert.equal(pick(all, 'desk', at(2, 1), 0, true), null, 'too soon');
  const back = shots([], [{ no: 1, at: at(1, 1) }, { no: 1, at: at(4, 1) }]); assert.notEqual(back[0].id, back[1].id); assert.equal(lineOf(back[1], ''), CATS[0].says[0]); assert.equal(lineOf(back[0], ''), CATS[0].says[1]);
});
test('a picture with snow in its window turns up when snow lies', () => {
  for (const white of [true, false]) { let had: Moment[] = []; for (let d = 0; d < 40; d++) { const now = at(1, 1) + d * 864e5, no = pick(had, 'desk', now, .5, true, white); if (no) had = [...had, { no, at: now }]; } assert.ok(had.every((m) => (CATS[m.no - 1].snow ?? white) === white)); assert.equal(had.length, CATS.filter((c) => (c.snow ?? white) === white).length); assert.ok(had.length >= 8); }
});
test('the newest first, four on a page, the first page free', () => {
  const list = shots([photo('a', 1), photo('b', 9), photo('c', 5)], [{ no: 2, at: 7 }, { no: 3, at: 8, gone: true }]); assert.deepEqual(list.map((s) => s.id), ['b', catId({ no: 2, at: 7 }), 'c', 'a']);
  assert.deepEqual(pages([]).map((p) => p.length), [0, 0]); assert.deepEqual(pages(list).map((p) => p.length), [0, 4]); const many = shots(Array.from({ length: 9 }, (_, i) => photo(`p${i}`, i + 1)), []); assert.deepEqual(pages(many).map((p) => p.length), [0, 4, 4, 1]);
  assert.deepEqual([0, 3, 4, 8, 11, 12, 20].map(spreadOf), [0, 0, 1, 1, 1, 2, 3]); for (let i = 0; i < 9; i++) { const p = pages(many), s = spreadOf(i); assert.ok([...p[s * 2], ...p[s * 2 + 1]].includes(many[i])); }
});
test('what stands on a print', () => {
  const [p] = shots([photo('a', at(12, 23), { song: { title: '开灯', artist: '林间放映室' } })], []); assert.equal(lineOf(p, '书桌'), '听着《开灯》'); assert.equal(lineOf({ ...p, text: '下雪了' }, '书桌'), '下雪了'); assert.equal(lineOf(shots([photo('a', 1)], [])[0], '书桌'), '在书桌');
  assert.equal(lineOf(shots([], [{ no: 1, at: 1 }])[0], ''), CATS[0].says[0]); assert.equal(dateOf(at(12, 23), at(12, 30)), '12 月 23 日'); assert.equal(dateOf(at(12, 23), new Date(2027, 0, 2).getTime()), '2026 年 12 月 23 日');
  for (const id of ['a', 'cat-3', 'k3j2', '']) assert.ok(Math.abs(askew(id)) <= 1.5);
});
test('the small hours belong to the evening before, as in the diary', () => {
  const night = new Date(2026, 11, 24, 0, 43).getTime(); assert.equal(dateOf(night, at(12, 30)), '12 月 23 日'); assert.equal(clockOf(night), '夜里 0:43'); assert.equal(clockOf(new Date(2026, 11, 24, 4, 5).getTime()), '4:05'); assert.equal(dateOf(new Date(2026, 11, 24, 4, 5).getTime(), at(12, 30)), '12 月 24 日');
  assert.equal(yearOf(new Date(2027, 0, 1, 2).getTime()), 2026); assert.deepEqual(years(shots([photo('a', at(12, 23)), photo('b', new Date(2024, 5, 1).getTime())], []), new Date(2027, 0, 5).getTime()), [2027, 2026, 2024]);
});
test('a record is whole when each of its songs ran to the end', () => {
  const q = ['a', 'b', 'c'].map((id) => ({ id, albumId: 'x' })); assert.equal(wholeRecord(new Set(['a', 'b', 'c']), q, q[2]), true); assert.equal(wholeRecord(new Set(['a', 'c']), q, q[2]), false);
  assert.equal(wholeRecord(new Set(['a']), [q[0]], q[0]), false, 'a single is no record'); assert.equal(wholeRecord(new Set(['z']), [{ id: 'z' }], { id: 'z' }), false);
});
test('what is held up leaves her face and the cat free in every window', () => {
  for (const [w, h] of [[1000, 660], [1080, 700], [1200, 760], [1440, 900], [1920, 1080], [1280, 720], [2560, 1300], [1100, 1000]]) for (const beside of [false, true]) {
    const s = sight(w, h, beside), name = `${w}×${h}${beside ? ' beside' : ''}`, card = heldAt(s, 16 / 9, { most: 1040, edge: 14, foot: 46, under: 44 }), print = heldAt(s, 4 / 3, { most: 760, edge: 14, foot: 72, under: 48 }), book = bookAt(s), tight = w - (beside ? 372 : 0) < 860;
    for (const r of [card, print, book]) { assert.ok(r.x >= 8 && r.y >= 46 && r.x + r.w <= s.w - 8 && r.y + r.h <= h - 64, `${name} inside: ${JSON.stringify(r)}`); }
    for (const r of [card, print]) assert.ok(r.x + r.w <= s.ox + 1093 * s.k || (r.y >= s.oy + 380 * s.k && r.x + r.w <= s.ox + 1408 * s.k), `${name}: her eyes`); if (tight) { assert.ok(card.w >= 290 && print.w >= 190, `${name}: ${card.w} ${print.w}`); continue; } assert.ok(book.y >= s.oy + 326 * s.k, `${name}: her eyes above the book`); assert.ok(book.x + book.w <= s.ox + 1408 * s.k, `${name}: the cat`);
    assert.ok(book.w / 2 > 330 && card.w > 400, name); assert.ok(printOn({ w: book.w / 2, h: book.h }, { padX: 34, padY: 24, gap: 16, edge: 7, foot: 34 }) >= 96, name);
  }
});
