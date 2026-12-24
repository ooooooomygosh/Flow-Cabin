// What rooms of earlier versions had saved: tickets, coffees, wishes under the stars. They are gone from the paintings, and the documents stay on the disk as they were: nobody reads them, nobody writes over them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { reviveBeen } from '../../src/app/places.ts';
import { revive, reviveChoices } from '../../src/focus/machine.ts';

const files = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(path.join(d, f.name)) : /\.tsx?$/.test(f.name) ? [path.join(d, f.name)] : []));

test('the documents of rooms that have changed are left alone', () => {
  const kept = files('src').flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/persist\([\w.]+, '([^']+)'/g)].map((m) => m[1]));
  assert.ok(kept.includes('focus') && kept.includes('been'), 'the search finds what is kept'); for (const old of ['train', 'brew', 'wishes', 'mixes']) assert.ok(!kept.includes(old), old);
  assert.equal(new Set(kept).size, kept.length, 'no two stores share a document');
});

test('a start with everything version 4 had saved before', () => {
  const focus = { mode: 'idle', startedAt: 0, length: null, note: '写论文', held: 0, pausedAt: null, round: 3, focusMin: 50, breakMin: 10, longMin: 20, every: 4, autoBreak: true, autoFocus: true, chime: .4, countUp: false, recent: ['写论文', 7], panel: true };
  assert.equal(revive(focus).mode, 'idle'); const c = reviveChoices(focus); assert.deepEqual([c.focusMin, c.breakMin, c.longMin, c.chime], [50, 10, 20, .4]); assert.equal(c.autoBreak, false, 'a break never begins by itself unless it was asked for here');
  assert.equal(reviveBeen({ last: 'house', room: 'brew' }).place, 'brew'); assert.equal(reviveBeen({ last: 'days', room: 'shop' }).place, 'desk');
});
