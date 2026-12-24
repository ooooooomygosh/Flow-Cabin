import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { createIdle } from '../../src/app/idle.ts';

const make = (first: boolean) => { mock.timers.enable({ apis: ['setTimeout'] }); const s = { idle: false, busy: false }; return { s, c: createIdle({ first, busy: () => s.busy, set: (v) => { s.idle = v; } }) }; };

test('the four seconds begin when the lights are up', (t) => {
  t.after(() => mock.timers.reset()); const { s, c } = make(false); c.stir(false);
  mock.timers.tick(9000); assert.equal(s.idle, false); c.light(); mock.timers.tick(3999); assert.equal(s.idle, false); mock.timers.tick(1); assert.equal(s.idle, true);
  c.stir(true); assert.equal(s.idle, false); mock.timers.tick(4000); assert.equal(s.idle, true);
});
test('on the very first start the controls wait for the listener', (t) => {
  t.after(() => mock.timers.reset()); const { s, c } = make(true); c.stir(false); c.light(); mock.timers.tick(60_000); assert.equal(s.idle, false);
  c.stir(false); mock.timers.tick(60_000); assert.equal(s.idle, false, 'a page that changes by itself is not a hand'); c.stir(true); mock.timers.tick(4000); assert.equal(s.idle, true);
});
test('a hand before the lights counts, but the clock still waits for them', (t) => {
  t.after(() => mock.timers.reset()); const { s, c } = make(true); c.stir(true); mock.timers.tick(9000); assert.equal(s.idle, false); c.light(); mock.timers.tick(4000); assert.equal(s.idle, true);
});
test('an open menu or a hand on the bar keeps them', (t) => {
  t.after(() => mock.timers.reset()); const { s, c } = make(false); c.light(); s.busy = true; mock.timers.tick(20_000); assert.equal(s.idle, false); s.busy = false; mock.timers.tick(4000); assert.equal(s.idle, true);
  c.stir(true); c.stop(); mock.timers.tick(20_000); assert.equal(s.idle, false);
});
