import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

let see: (on: boolean) => void = () => {}, listening = 0; const doc = { hidden: false };
Object.assign(globalThis, { window: globalThis, document: doc, addEventListener() {}, cabin: { window: { onVisible(cb: (on: boolean) => void) { see = cb; listening++; return () => { listening--; }; } } } });
const { every } = await import('../../src/scene/beat.ts'), show = (on: boolean) => { doc.hidden = !on; see(on); };

test('what a room draws stands still with the window and goes on at once when it comes back', (t) => {
  mock.timers.enable({ apis: ['setInterval'] }); t.after(() => mock.timers.reset()); let n = 0; const end = every(50, () => n++);
  mock.timers.tick(200); assert.equal(n, 4); show(false); mock.timers.tick(60_000); assert.equal(n, 4);
  show(true); assert.equal(n, 5); mock.timers.tick(100); assert.equal(n, 7); show(true); mock.timers.tick(50); assert.equal(n, 9); // told twice, it still runs once
  end(); mock.timers.tick(1000); assert.equal(n, 9); assert.equal(listening, 0);
});
test('a room that opens behind other windows waits', (t) => {
  mock.timers.enable({ apis: ['setInterval'] }); t.after(() => mock.timers.reset()); doc.hidden = true; let n = 0; const end = every(50, () => n++);
  mock.timers.tick(1000); assert.equal(n, 0); show(true); mock.timers.tick(50); assert.equal(n, 2); end();
});
