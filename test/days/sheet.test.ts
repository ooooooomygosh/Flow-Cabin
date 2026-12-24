import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dabOf, monthGrid, sheetAt, yearGrid } from '../../src/days/sheet.ts';
import { sight } from '../../src/album/place.ts';
import { doneOf } from '../../src/rooms/days/lately.ts';
import type { Day } from '../../src/days/model.ts';

const SIZES = [[1080, 700], [1280, 720], [1440, 900], [1920, 1080], [2560, 1440], [1100, 900]] as const;
test('the sheet lies beside her, below the strip and above the player', () => {
  for (const [w, h] of SIZES) { const s = sight(w, h, false), r = sheetAt(s), face = s.ox + 1031 * s.k; assert.ok(r.x >= 14 && r.x + r.w <= face, `${w}x${h}: ${r.x + r.w} ${face}`); assert.ok(r.y >= 46 && r.y + r.h <= h - 100, `${w}x${h}: ${r.y} ${r.h}`); assert.ok(r.w >= 500 && r.h >= 480); }
});
test('beside an open panel it takes the width that is left', () => { for (const [w, h] of SIZES) { const s = sight(w, h, true), r = sheetAt(s); assert.ok(r.x >= 14 && r.x + r.w <= s.w - 14, `${w}`); assert.ok(r.w >= 480, `${w}: ${r.w}`); } });
test('a month of six weeks and the twelve of a year fit onto it', () => {
  for (const [w, h] of SIZES) for (const beside of [false, true]) {
    const r = sheetAt(sight(w, h, beside)), pad = r.w > 680 ? 40 : 28, W = r.w - 2 * pad, H = r.h - 80 - (r.w > 680 ? 30 : 22);
    for (const weeks of [4, 5, 6]) { const g = monthGrid(W, H - 78, weeks); assert.ok(g.cell[0] * 7 <= W && g.cell[1] * weeks <= H - 78 + 1, `${w}x${h} ${weeks}: ${g.cell}`); assert.ok(g.disc >= 24 && g.disc + 20 <= g.cell[1] && g.disc < g.cell[0], `${w}x${h} ${weeks}: ${g.disc} in ${g.cell}`); }
    const y = yearGrid(W, H - 40); assert.ok(y.cell * 28 + y.gap * 3 <= W + 1 && (y.cell * 6 + 26) * 3 <= H - 40 + 1, `${w}x${h}: ${y.cell}`); assert.ok(y.cell >= 13);
  }
});
const day = (focus: Day['focus'], plays: Day['plays'] = []): Day => ({ key: '2026-12-24', focus, plays }), f = (at: number, sec: number, note = '') => ({ at, sec, note, planned: null, finished: true });
test('a day in the year is a dab in the colour of its music, gold when one only worked, nothing when there was nothing', () => {
  assert.equal(dabOf(day([])), null); assert.equal(dabOf(day([f(1, 40)])), null); const p = (sec: number, id: string, tint: string) => ({ at: 1, sec, tint, track: { id, source: 'local' as const, title: id, artists: [], album: id } });
  assert.equal(dabOf(day([], [p(100, 'a', '#111111'), p(300, 'b', '#222222')]))!.colour, '#222222'); const short = dabOf(day([f(1, 600)]))!, long = dabOf(day([f(1, 40_000)]))!; assert.equal(short.colour, '#c4934a'); assert.ok(short.size > .5 && short.size < long.size); assert.equal(long.size, 1);
});
test('the last things done, each once with all its time', () => {
  assert.deepEqual(doneOf(day([f(1, 600, '写论文'), f(2, 60, '回信'), f(3, 900, ' 写论文 '), f(4, 60), f(5, 60, '背单词'), f(6, 60, '整理照片')])).map((x) => [x.note.trim(), x.sec]), [['整理照片', 60], ['背单词', 60], ['写论文', 1500]]); assert.deepEqual(doneOf(day([])), []);
});
