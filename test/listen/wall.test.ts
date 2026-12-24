import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HEAD, belowOf, besideSleeve, heightOf, holds, leftOf, lineOf, measure, pickerAt, sizeAt, songsAt, viewOf } from '../../src/rooms/listen/place.ts';
import { comingUp, endOf, following, lastOf, restOf, waned } from '../../src/rooms/listen/next.ts';
import { HIGH, UNDER, WIDE, area } from '../../src/scene/area.ts';
import fs from 'node:fs';
import { edges, framed, scaleIn } from '../../src/scene/aim.ts';
import type { Track } from '../../src/shared/types.ts';

const SIZES = [[1080, 700], [1440, 900], [1470, 956], [1920, 1080], [2560, 1440]] as const;
test('place: margins hold, also beside a panel', () => {
  for (const [w, h] of SIZES) for (const beside of [false, true]) {
    const r = area(w, h, beside, 'listen');
    const v = viewOf(r), x = leftOf(v), em = measure(v); assert.ok(v.ox <= 0 && v.ox + 1672 * v.k >= r.w - .01 && v.oy <= r.y && v.oy + 941 * v.k >= r.y + r.h - .01);
    assert.ok(x >= 56); assert.ok(x + em * sizeAt(v) <= v.ox + 951 * v.k, `${w}x${h} ${JSON.stringify(r)}: the words reach the curtain`); assert.ok(heightOf(v, r.y) > 180); const y = lineOf(v, r.y, .47); assert.ok(y > r.y + 70 && y < v.oy + 330 * v.k);
  }
});
test('place: a line is long enough', () => { for (const [w, h] of SIZES) assert.ok(measure(viewOf(area(w, h, false, 'listen'))) >= 13, `${w}`); });
/** What the window really shows of the painting: beside a panel it goes after her face. */
const seen = (w: number, h: number, beside: boolean | number) => { const f = framed(JSON.parse(fs.readFileSync('public/art/ink/listen/scene.json', 'utf8')), 'listen'), r = area(w, h, beside, 'listen'), k = scaleIn(f.size, r.w, r.h); return { k, ox: -edges(f, r.w, r.h)[0] * k, oy: 0 }; };
test('place: beside a panel a line still holds seven signs, and without one the letters keep their size', () => { for (const [w, h] of [[1000, 660], [1040, 700], ...SIZES]) { const v = seen(w, h, true), size = sizeAt(v); assert.ok(measure(v) >= 7, `${w}`); assert.ok(size >= 17 && leftOf(v) + 7 * size <= v.ox + 950 * v.k, `${w}: ${size}`); const free = seen(w, h, false); assert.equal(sizeAt(free), Math.max(27, Math.min(76, 54 * free.k)), `${w}`); assert.ok(holds(v) && holds(free), `${w}`); assert.equal(holds(seen(w, h, WIDE)), w >= 1440, `${w}: beside the settings`); } });
test('place: small words beside the sleeve', () => { const v = viewOf(area(1440, 900, false, 'listen')), b = besideSleeve(v); assert.ok(b.w > 140 && b.w < 240); assert.ok(besideSleeve(viewOf(area(1440, 900, true, 'listen'))).w < 60); assert.ok(besideSleeve(viewOf(area(1080, 700, false, 'listen'))).w > 76); });
test('place: the slips keep off the strip, the sleeve and her face', () => {
  for (const [w, h] of SIZES) {
    const v = viewOf(area(w, h, false, 'listen')), songs = songsAt(v), pick = pickerAt(v, { w, h }, HIGH), sleeve = v.oy + 432 * v.k;
    assert.equal(songs.x, leftOf(v)); assert.ok(songs.low < sleeve && songs.low - songs.h >= HEAD, `${w}: the songs begin below the strip`); assert.ok(songs.h >= 4 * 33);
    assert.ok(pick.y >= UNDER && pick.y + pick.h <= h - HIGH, `${w}: below the rooms of the word, and above the open glass`); assert.ok(pick.x + pick.w <= v.ox + 1016 * v.k + .01, `${w}: her hair begins there`); assert.ok(pick.w <= 744 && pick.h <= 500 && pick.w > 520);
  }
});
test('place: short rows may go down to the sleeve, but not over it', () => { for (const [w, h] of SIZES) { const v = viewOf(area(w, h, false, 'listen')), b = belowOf(v); assert.ok(Math.abs(v.oy + 386 * v.k + b.by - (v.oy + 432 * v.k)) < .01); assert.ok(b.turn > leftOf(v) && b.turn < v.ox + 950 * v.k); } });

const t = (id: string, albumId?: string, playable?: boolean): Track => ({ id, source: 'local', title: id, artists: [], albumId, playable }), a = t('a', 'x'), b = t('b', 'x'), c = t('c', 'y');
const S = { queue: [a, b, c], index: 0, repeat: 'all' as const, shuffle: false, sleep: null, playing: true, time: 100, duration: 110 };
test('next: along the queue, over songs that cannot play, round again', () => {
  assert.equal(following(S), b); assert.equal(following({ ...S, queue: [a, t('n', 'x', false), c] }), c); assert.equal(following({ ...S, index: 2 }), a); assert.equal(following({ ...S, index: 2, repeat: 'off' }), null); assert.equal(following({ ...S, index: 2, shuffle: true }), null); assert.equal(following({ ...S, repeat: 'one' }), null); assert.equal(following({ ...S, queue: [a] }), null); assert.equal(following({ ...S, sleep: 'track' }), null); assert.equal(following({ ...S, queue: [], index: -1 }), null);
});
test('next: named only in the last seconds, and not when the music stops before', () => {
  assert.equal(comingUp(S), b); assert.equal(comingUp({ ...S, time: 80 }), null); assert.equal(comingUp({ ...S, playing: false }), null); assert.equal(comingUp({ ...S, time: 4, duration: 12 }), null); assert.equal(comingUp({ ...S, sleep: 5000 }, 0), null); assert.equal(comingUp({ ...S, sleep: 60_000 }, 0), b); assert.equal(comingUp({ ...S, duration: 0 }), null);
});
test('sleep: how much music is left, and how much of it has gone', () => {
  assert.equal(restOf(S, null, 0), null); assert.equal(restOf({ ...S, sleep: 90_000 }, null, 30_000), 60); assert.equal(restOf({ ...S, sleep: 1000 }, null, 9000), 0); assert.equal(restOf({ ...S, sleep: 'track' }, null, 0), 10);
  const long = [{ ...a, duration: 110 }, { ...b, duration: 200 }, c]; assert.equal(restOf({ ...S, queue: long }, 1, 0), 210); assert.equal(restOf({ ...S, queue: long, sleep: 'track' }, 0, 0), 10); assert.equal(restOf(S, 1, 0), 250, 'a song of unknown length counts as four minutes');
  assert.equal(waned(60, 120), .5); assert.equal(waned(200, 120), 0); assert.equal(waned(0, 120), 1); assert.equal(waned(5, 0), 0);
});
test('record: where it ends in the queue', () => { assert.equal(lastOf([a, b, c], 0), 1); assert.equal(lastOf([a, b, c], 1), 1); assert.equal(lastOf([a, c, b], 0), 0); assert.equal(lastOf([t('1'), t('2'), t('3')], 0), 2); assert.equal(lastOf([], -1), -1); });
test('record: a song put in between is heard and the record goes on after it, from wherever one goes on; with another record it is over', () => {
  const [x1, x2, x3] = ['1', '2', '3'].map((i) => t(i, 'x')), left = new Set(['1', '2', '3']); assert.equal(endOf([x1, x2, x3, c], 0, left), 2); assert.equal(endOf([x1, c, x2, x3], 1, left), 3); assert.equal(endOf([x1, x2, x3, c], 2, left), 2); assert.equal(endOf([x1, x2, x3, c], 3, left), -1); assert.equal(endOf([c, b], 0, left), -1); assert.equal(endOf([x1, x2, c, t('4', 'x')], 0, left), 1, 'only the songs that stood there when it was wished for'); assert.equal(endOf([], -1, left), -1);
});

import { RECORD as R, arc, onArc, share, turned } from '../../src/rooms/listen/turn.ts';
const on = (a: number, r = 1): [number, number] => [R.x + R.rx * r * Math.cos(a), R.y + R.ry * r * Math.sin(a)];
test('turn: the gold line begins behind the tone arm and goes round with the record', () => {
  assert.equal(share(on(R.from)).toFixed(3), '0.000'); assert.equal(share(on(R.from + R.span / 2)).toFixed(3), '0.500'); assert.equal(share(on(R.from + R.span)).toFixed(3), '1.000'); assert.equal(share(on(R.from + R.span + .1)), 1); assert.equal(share(on(R.from - .1)), 0);
  for (const f of [.1, .5, .9]) { const [x, y] = onArc(f); assert.ok(Math.abs(share([x, y]) - f) < .003); }
});
test('turn: the hand turns it by angles, also across the seam, but not from the middle', () => {
  assert.ok(Math.abs(turned(on(1), on(1.4)) - .4) < 1e-6); assert.ok(Math.abs(turned(on(3.1), on(3.3)) - .2) < 1e-6); assert.ok(Math.abs(turned(on(-3.1), on(3.1)) + .0832) < .001); assert.equal(turned(on(1, .1), on(2)), 0);
});
test('turn: the line is drawn the long way round when it is long', () => { assert.equal(arc(0, 0), ''); assert.match(arc(0, .3), / 0 0 1 /); assert.match(arc(0, .9), / 0 1 1 /); });
