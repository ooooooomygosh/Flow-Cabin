import test, { afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { dayOf } from '../../src/days/model.ts';

// The app was closed in the middle of a break and is opened again, at noon. The page is as small as these stores need it.
const MIN = 60_000; mock.timers.enable({ apis: ['Date', 'setTimeout'], now: +new Date(2026, 4, 5, 12) }); const at = Date.now(), later = (ms: number) => mock.timers.setTime(Date.now() + ms);
const disk = { focus: { mode: 'break', startedAt: at - MIN, length: 300, held: 0, pausedAt: null, note: '写第三章', seenAt: at, rests: false, focusMin: 25, breakMin: 5 }, plan: { items: [{ id: 'a', title: '写第三章', day: dayOf(at), did: 1 }] } };
registerHooks({ load: (url, ctx, next) => { const r = next(url, ctx); return url.endsWith('/plan/state.ts') ? { ...r, source: String(r.source).replace('import.meta.env.DEV', 'false') } : r; } });
Object.assign(globalThis, { window: globalThis, addEventListener() {}, removeEventListener() {}, document: { hidden: false, addEventListener() {}, removeEventListener() {} }, cabin: { store: { load: async () => disk, save: async () => {} }, app: { notify() {} } } });
const { boot } = await import('../../src/lib/persist.ts'), { focus, beat, initFocus, liveSpan, startFocus, stopFocus } = await import('../../src/focus/clock.ts'), { edit, ended, initPlan, plan, startItem } = await import('../../src/plan/state.ts'), { CHOICE } = await import('../../src/focus/machine.ts');
await boot(); initFocus(); initPlan(); await Promise.resolve(); focus.set({ chime: 0 });
afterEach(() => { stopFocus(); focus.set({ autoBreak: false }); });

test('a break the app was closed in still knows what it is a break from', () => { assert.equal(focus.get().mode, 'break'); assert.equal(ended.get().id, 'a'); assert.equal(ended.get().note, '写第三章'); });
test('new words for a thing go with its session and with the line at the timer, and the round is counted for it', () => {
  startItem('a', 25); edit('a', { title: '写第四章' }); assert.equal(focus.get().note, '写第四章'); later(25 * MIN); beat(); stopFocus();
  assert.deepEqual(plan.get().items.map((i) => [i.title, i.did]), [['写第四章', 2]]); edit('a', { title: '写第五章' }); assert.equal(ended.get().note, '写第五章');
});
test('the minutes the bell waits for an answer are not work', () => { startFocus({ minutes: 25, note: '' }); later(25 * MIN); beat(); later(15 * MIN); assert.equal(liveSpan()?.sec, 25 * 60); });
test('a break that begins by itself still leaves its half minute when that is switched on while the bell waits', () => {
  startFocus({ minutes: 25, note: '' }); later(25 * MIN); beat(); later(10 * MIN); focus.set({ autoBreak: true }); beat(); assert.equal(focus.get().mode, 'focus');
  later(CHOICE); beat(); assert.equal(focus.get().mode, 'break');
});
