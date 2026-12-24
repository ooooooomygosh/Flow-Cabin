import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { aim, before, edges, framed, scaleIn } from '../../src/scene/aim.ts';
import { HIGH, LOW, TOP, area, endsOf } from '../../src/scene/area.ts';
import type { SceneArt, SceneId } from '../../src/stage/types.ts';

const ROOMS: SceneId[] = ['house', 'desk', 'plan', 'shop', 'listen', 'rest', 'brew', 'train', 'roof', 'days'], art = (id: string) => JSON.parse(fs.readFileSync(`public/art/ink/${id}/scene.json`, 'utf8')) as SceneArt;
const SIZES = [[1440, 900], [1080, 700], [1512, 944], [1920, 1080], [1280, 800], [2560, 1440], [2560, 1080]], AREA = (id: SceneId) => SIZES.flatMap(([w, h]) => [area(w, h, false, id), area(w, h, true, id)].map((r) => [r.w, r.h]));

test('beside a panel her face is whole, and the cat is whole or not there', () => {
  for (const id of ROOMS) { const f = framed(art(id), id); for (const [w, h] of AREA(id)) {
    const [l, r] = edges(f, w, h), k = scaleIn(f.size, w, h), air = 24 / k - .6; assert.ok(l >= -.01 && r <= f.size[0] + .01, `${id} ${w}x${h}`);
    if (f.face) assert.ok(l <= Math.max(0, f.face[0] - air) && r >= Math.min(f.size[0], f.face[1] + air), `${id} ${w}x${h}: her face is cut`);
    for (const [a, b] of f.pets) assert.ok((l <= Math.max(0, a - air) && r >= Math.min(f.size[0], b + air)) || r <= a + .1 || l >= b - .1, `${id} ${w}x${h}: the cat ${a}…${b} is cut in ${l.toFixed()}…${r.toFixed()}`);
  } }
});
test('the painting fills the window, and a panel only moves it', () => {
  for (const [w, h] of [...SIZES, [1200, 900]]) { const r = area(w, h), b = area(w, h, true); assert.deepEqual(r, { x: 0, y: 0, w, h }); assert.deepEqual(b, { x: 0, y: 0, w: w - 372, h }); if (w / h <= 16 / 9) assert.ok(Math.abs(scaleIn([1672, 941], r.w, r.h) - scaleIn([1672, 941], b.w, b.h)) < .002, `${w}x${h}: nothing grows or shrinks`); assert.ok(LOW < 80); }
});
test('beside a panel the desk keeps its clock, the listening room its moon, and a large window all of it', () => {
  const see = (id: SceneId, w: number, h: number) => { const r = area(w, h, true, id); return edges(framed(art(id), id), r.w, r.h); };
  for (const [w, h] of [[1440, 900], [1512, 944], [1920, 1080], [2560, 1080]]) { const d = see('desk', w, h), l = see('listen', w, h); assert.ok(d[0] < 227 && (d[1] > 1556 || d[1] <= 1309), String(d)); assert.ok(l[1] > 1604, String(l)); } const s = see('shop', 1920, 1080), l = see('listen', 1920, 1080); assert.ok(s[0] < 78 && l[0] < 337);
});
test('a window taller than the painting shows nearly all of its width, with a little air above and below', () => {
  for (const id of ROOMS) for (const [w, h] of [[1440, 900], [1512, 944], [1728, 1080], [1280, 800]]) {
    const e = endsOf(w, h, id), r = area(w, h, false, id), [l, rr] = edges(framed(art(id), id), r.w, r.h); assert.ok(e.up >= 0 && e.low >= 0 && e.up < h * .08 && e.low < h * (id === 'house' ? .08 : .06), `${id} ${w}x${h} ${e.up} ${e.low}`); assert.ok(l + (1672 - rr) < (id === 'house' ? 140 : 80), `${id} ${w}x${h}: ${l} ${rr}`); assert.equal(r.y, e.up); assert.ok(Math.abs(r.y + r.h + e.low - h) < 1e-6);
    const beside = area(w, h, true, id); assert.equal(beside.h, r.h); assert.equal(beside.y, r.y); // a panel changes nothing about it
  }
  for (const id of ROOMS) { const e = endsOf(2560, 1080, id); assert.equal(e.up + e.low, 0, id); if (id !== 'train') assert.equal(endsOf(1920, 1080, id).up, 0, id); }
});
test('the cat before the house sits above the open glass, or at most its paws are behind it', () => { for (const [w, h] of [[1080, 700], [1280, 800], [1440, 900]]) { const { low } = endsOf(w, h, 'house'); assert.ok((h - low) * 866 / 941 <= h - HIGH + 9, `${w}x${h}: ${low}`); } });
test('every drawer in the attic shows its label, down to the smallest window', () => { for (const [w, h] of [[1000, 660], [1000, 700], [1080, 700], [1200, 760], [1440, 900]]) { const f = framed(art('days'), 'days'), r = area(w, h, false, 'days'); assert.ok(edges(f, r.w, r.h)[0] < 57, `${w}x${h}`); } });
test('in the train the names have a strip of wood of their own over the board', () => {
  for (const [w, h] of [[1080, 700], [1440, 900], [1512, 944], [1920, 1080], [2560, 1440]]) { const { up } = endsOf(w, h, 'train'), r = area(w, h, false, 'train'); assert.ok(up + 26 * scaleIn([1672, 941], r.w, r.h) >= TOP - .01, `${w}x${h}`); }
});
test('in a narrow train all of the cat lies above the glass at rest, with the panel and without', () => { for (const [w, h] of [[1080, 700], [1100, 760]]) for (const beside of [false, true]) { const r = area(w, h, beside, 'train'); assert.ok(r.y + 914 * scaleIn([1672, 941], r.w, r.h) <= h - LOW + 1, `${w}x${h}`); } });
test('a flat window takes the rows away where they are least missed', () => {
  const see = (id: SceneId) => { const f = framed(art(id), id), y = aim(f, 2560, 1080)[1] * 941, half = 1080 / scaleIn(f.size, 2560, 1080) / 2; return [y - half, y + half]; };
  const d = see('desk'), s = see('shop'), c = see('house'); assert.ok(d[1] > 884 && d[0] < 200, 'the cat, the clock and her eyes'); assert.ok(s[0] < 97, 'the upper records'); assert.ok(c[1] < 802, 'not half a cat before the door');
});
test('a picture that fits as it is stays where it was', () => { const f = framed(art('roof')); assert.deepEqual(aim(f, 1440, 778), [.5, .5]); assert.deepEqual(aim(framed(art('shop')), 1068, 778)[0], .5); });
test('while the panel comes in the picture moves without a jump', () => { // but the desk lets go of its clock at one width: src/scene/camera.ts looks at the last one from the start
  for (const id of ROOMS) if (id !== 'desk') { const f = framed(art(id), id); let was = aim(f, 1440, 778)[0]; for (let w = 1439; w >= 1068; w--) { const x = aim(f, w, 778)[0]; assert.ok(Math.abs(x - was) < .004, `${id} at ${w}: ${was} → ${x}`); was = x; } }
});
test('where a room is going to lie is known before its painting has come: slip and glass need not move when it does', () => {
  for (const id of ['house', 'desk', 'rest', 'brew', 'train', 'roof'] as const) for (const style of ['ink', 'soft']) for (const [w, h] of [[1000, 660], ...SIZES]) {
    const r = area(w, h, false, id), f = framed(JSON.parse(fs.readFileSync(`public/art/${style}/${id}/scene.json`, 'utf8')) as SceneArt, id), m = before(w, h, 0, id); assert.equal(m.k, scaleIn(f.size, r.w, r.h)); assert.ok(Math.abs(-m.ox / m.k - edges(f, r.w, r.h)[0]) < 2, `${style} ${id} ${w}x${h}: ${-m.ox / m.k} ${edges(f, r.w, r.h)[0]}`); assert.ok(m.oy <= r.y && m.oy + f.size[1] * m.k >= r.y + r.h - .01);
  }
});
test('where nothing can draw, the painting that hangs there fills the window by itself', () => {
  for (const id of ROOMS) {
    assert.ok(art(id).lights.every((l) => [`public/art/ink/${id}`, `public/art/soft/${id}`].every((d) => fs.existsSync(`${d}/room-${l}.webp`) && (!art(id).green || fs.existsSync(`${d}/green/room-${l}.webp`)))), `${id}: a painting is missing`);
    for (const [w, h] of [...SIZES, [1000, 660], [900, 1100]]) for (const side of [0, 372]) { const m = before(w, h, side, id, true), all = w - side; assert.ok(m.ox <= .01 && m.oy <= .01 && m.ox + 1672 * m.k >= all - .01 && m.oy + 941 * m.k >= h - .01, `${id} ${w}x${h}`); }
  }
});
