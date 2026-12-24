import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FOOT, OPEN, formOf } from '../../src/app/dock/shape.ts';
import { slipAt } from '../../src/focus/place.ts';
import { AREA } from '../../src/rooms/roof/sky.ts';
import { aim, framed, scaleIn } from '../../src/scene/aim.ts';
import { HIGH, area } from '../../src/scene/area.ts';
import { PAPERS, boxOf, unlit } from '../../src/scene/unlit.ts';
import type { Stage } from '../../src/stage/stage.ts';
import type { SceneArt, SceneId, StyleId } from '../../src/stage/types.ts';

const art = (id: string, style: string) => JSON.parse(fs.readFileSync(`public/art/${style}/${id}/scene.json`, 'utf8')) as SceneArt;
/** Where the painting of a room lies in a window. */
function lies(id: SceneId, style: StyleId, w: number, h: number) { const a = framed(art(id, style), id), r = area(w, h, false, id), k = scaleIn(a.size, r.w, r.h), [fx, fy] = aim(a, r.w, r.h), put = (at: number, size: number, f: number, full: number) => Math.max(at + size - full * k, Math.min(at, at + size / 2 - f * full * k)); return { k, ox: put(r.x, r.w, fx, a.size[0]), oy: put(r.y, r.h, fy, a.size[1]) }; }

test('on the roof the open glass lies over the lantern: so the lantern that is off belongs to the picture under it', () => {
  for (const [w, h] of [[1440, 900], [1080, 700], [1920, 1080]]) for (const style of ['ink', 'soft'] as const) {
    const m = lies('roof', style, w, h), [x, y, bw, bh] = boxOf(PAPERS.roof![style]), f = formOf({ w, beside: false, open: true, wall: false, bare: false, text: 80, tail: 28, slip: slipAt(m, w, false, 'roof') });
    assert.ok(m.ox + (x + bw) * m.k > f.cx - f.l - 6 && m.oy + (y + bh) * m.k > h - FOOT - OPEN, `${w}x${h}: they meet`);
  }
  for (const id of Object.keys(PAPERS) as SceneId[]) for (const style of ['ink', 'soft'] as const) {
    const a = art(id, style), put: string[] = [], st = { scene: id, style, art: a, base: '', wish: { light: 'dim', dark: 1 }, put: (n: string) => put.push(n) } as unknown as Stage; unlit(st); unlit(st);
    const spot = a.spots[`out.${style}`], [x, y, w, h] = boxOf(PAPERS[id]![style]); assert.ok(spot?.out && spot.shade === 0, `${id} ${style}: the stage draws it, as dark as it is painted`); assert.deepEqual(spot.quad, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
    assert.ok(x >= 0 && y >= 0 && x + w <= a.size[0] && y + h <= a.size[1]);
  }
});
test('by day no lantern is hung, and a room without one has none', () => {
  for (const [id, light] of [['roof', 'day'], ['desk', 'dim']] as const) { const a = art(id, 'ink'), n = Object.keys(a.spots).length; unlit({ scene: id, style: 'ink', art: a, base: '', wish: { light, dark: 0 } } as unknown as Stage); assert.equal(Object.keys(a.spots).length, n); }
});
test('what the roof draws on the page itself, the stars, ends above the glass', () => { for (const [w, h] of [[1440, 900], [1080, 700], [1920, 1080], [2560, 1080]]) { const m = lies('roof', 'ink', w, h); assert.ok(m.oy + AREA[1] * m.k < h - HIGH, `${w}x${h}`); } });
