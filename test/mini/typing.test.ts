import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { AWAY, BREAK, LONG, RUN, createDesk, createPaws, createTyping, leg } from '../../src/mini/cat/typing.ts';
import { answer, wants, type Answer, type Around } from '../../src/mini/cat/mind.ts';

const MIN = 60_000, even = () => .5;
/** So many keys, one every `ms`. Answers when the last one was. */
const type = (t: ReturnType<typeof createTyping>, n: number, ms: number, from: number): number => { for (let i = 0; i < n; i++) { t.input(from + i * ms); t.press(1, from + i * ms); } return from + (n - 1) * ms; };

test('it is at the keyboard with the first press and gives up after twenty seconds', () => {
  const t = createTyping(); assert.equal(t.at(5), null); t.press(1, 1000); assert.equal(t.at(1001), 'type'); assert.equal(t.at(20_900), 'type'); assert.equal(t.at(21_100), null);
});
test('slow and fast are told apart at about five a second', () => {
  const speed = (ms: number) => { const t = createTyping(); return t.quick(type(t, 60, ms, 0) + 5); };
  assert.equal(speed(500), 0); assert.ok(speed(290) < .1); assert.ok(speed(200) > .3 && speed(200) < .7); assert.ok(speed(120) > .95); const t = createTyping(), end = type(t, 60, 100, 0); assert.equal(t.quick(end + 1000), 0);
});
test('a long run ends in contentment, once, and a short one does not', () => {
  const t = createTyping(), end = type(t, RUN + 5, 120, 0); assert.ok(!t.pleased(end + 500)); assert.ok(t.pleased(end + 1200)); assert.ok(!t.pleased(end + 1300)); const u = createTyping(); assert.ok(!u.pleased(type(u, 40, 120, 0) + 1500));
});
test('after fifty minutes without a break it lies down at the next pause, until it is stroked, typed awake or has rested', () => {
  const day = () => { const t = createTyping(); let at = 0; for (let m = 0; m <= 51; m++) at = type(t, 30, 200, m * MIN); return { t, at }; };
  const a = day(); assert.ok(a.at >= LONG); assert.equal(a.t.at(a.at + 3000), 'type'); assert.equal(a.t.at(a.at + 4200), 'flop'); assert.equal(a.t.at(a.at + 60_000), 'flop'); a.t.soothe(a.at + 61_000); assert.equal(a.t.at(a.at + 61_010), null);
  const b = day(); b.t.at(b.at + 4200); b.t.press(1, b.at + 9000); assert.equal(b.t.at(b.at + 9001), 'type'); assert.equal(b.t.at(b.at + 14_000), 'type', 'not again at once');
  const c = day(); c.t.at(c.at + 4200); assert.equal(c.t.at(c.at + BREAK + 1000), null); c.t.press(1, c.at + BREAK + 2000); assert.equal(c.t.at(c.at + BREAK + 8000), 'type', 'after a break the hour begins anew');
});
test('who comes back after ten minutes is noticed, once', () => { const t = createTyping(); assert.ok(!t.input(0)); assert.ok(!t.input(AWAY - 1)); assert.ok(t.input(2 * AWAY + 5)); assert.ok(!t.input(2 * AWAY + 50)); });

/** Presses at the given times; what the paws did, one line for every frame of 60 a second. */
const watch = (at: number[], quick: number, rand = even, until = 400) => { const p = createPaws(rand), o: { t: number; h: readonly [number, number]; hit: number }[] = []; let i = 0; const f = 1000 / 60; for (let t = 0; t < (at.at(-1) ?? 0) + until; t += f) { while (i < at.length && at[i] <= t) { p.press(); i++; } const r = p.step(f, quick); o.push({ t, h: [...r.h], hit: r.hit }); } return o; };
test('a press moves a paw in the very next frame, and it is down within sixty milliseconds', () => {
  const o = watch([0], 0); assert.ok(Math.max(...o[0].h) > 0); assert.ok(o.find((x) => x.hit)!.t <= 60);
  const p = createPaws(even); for (let i = 0; i < 30; i++) { if (i % 20 === 0) p.press(); p.step(1000 / 60, 0); } p.press(); const was = p.step(0, 0).h, now = p.step(1000 / 60, 0).h; assert.ok(Math.max(Math.abs(now[0] - was[0]), Math.abs(now[1] - was[1])) > .1);
});
test('one press, one paw, turn and turn about; faster than a paw can fall they become one stroke', () => {
  const slow = watch(Array.from({ length: 12 }, (_, i) => i * 300), 0); assert.equal(slow.filter((x) => x.hit).length, 12); assert.ok(Math.max(...slow.map((x) => x.h[0])) > .9 && Math.max(...slow.map((x) => x.h[1])) > .9);
  const fast = watch(Array.from({ length: 60 }, (_, i) => i * 90), 1).filter((x) => x.hit).length; assert.ok(fast >= 50 && fast <= 60, `${fast}`); const mad = watch(Array.from({ length: 200 }, (_, i) => i * 18), 1).filter((x) => x.hit).length; assert.ok(mad > 25 && mad < 70, `${mad}`);
  let same = 0, last = -1; const p = createPaws(); for (let i = 0; i < 4000; i++) { if (i % 15 === 0) p.press(); const r = p.step(1000 / 60, .3); if (r.hit) { const k = r.h[0] === 0 && r.key[0] > r.key[1] ? 0 : 1; if (k === last) same++; last = k; } } assert.ok(same > 8 && same < 90, `now and then the same paw twice: ${same}`);
});
test('when nobody types the paws come to rest, and nothing moves any more', () => { const o = watch([0, 200, 400], 0, even, 2000), end = o.at(-1)!; assert.deepEqual(end.h, [0, 0]); const p = createPaws(even); p.press(); for (let i = 0; i < 200; i++) p.step(1000 / 60, 0); assert.ok(p.still); });
test('a leg is never drawn far from where it was painted', () => { for (let h = 0; h <= 1.02; h += .01) { const [c, r] = leg(h, 7); assert.ok(Math.abs(r) <= .115, `${h} ${r}`); assert.ok(c === 0 || c >= 7 && c <= 11); } });
test('the keyboard is there within a tenth of a second and goes when the paws are off it', () => {
  const d = createDesk(even); d.arrive(); d.paws.press(); let t = 0, hit = 0; while (!hit && t < 400) { hit = d.step(1000 / 60, 0, t, false).hit; t += 1000 / 60; } assert.ok(t < 110, `${t}`); d.leave(); t = 0; while (d.there && t < 2000) { d.step(1000 / 60, 0, 30_000, false); t += 1000 / 60; } assert.ok(t > 150 && t < 500, `${t}`);
});

const calm: Around = { letter: false, focus: 'none', playing: false, music: 0, held: false, alone: 0, hour: 15 };
test('typing comes before work and music, after the hand and a note that was just brought', () => {
  assert.equal(wants({ ...calm, typing: 'type', focus: 'focus', playing: true }), 'type'); assert.equal(wants({ ...calm, typing: 'type', held: true }), 'held'); assert.equal(wants({ ...calm, typing: 'type', letter: true, news: true }), 'letter'); assert.equal(wants({ ...calm, typing: 'type', letter: true }), 'type'); assert.equal(wants({ ...calm, letter: true }), 'letter'); assert.equal(wants({ ...calm, typing: 'flop' }), 'flop');
});
test('no two clicks in a row are answered the same way', () => { for (const p of ['sit', 'loaf', 'type', 'phones', 'flop'] as const) { let last: Answer | null = null; for (let i = 0; i < 200; i++) { const a = answer(p, false, last, Math.random()); assert.notEqual(a, last); last = a; } } });

// ── the whole animal, on a clock of its own ──
let now = 0, no = 0; const frames = new Map<number, (t: number) => void>(), naps = new Map<number, { at: number; f: () => void }>(), START = Date.UTC(2026, 5, 1, 6);
test('from any pose something is to be seen in the next frame, and the paw falls soon after', async () => {
  Object.assign(globalThis, { window: globalThis, requestAnimationFrame: (f: (t: number) => void) => { frames.set(++no, f); return no; }, cancelAnimationFrame: (id: number) => frames.delete(id), setTimeout: (f: () => void, ms: number) => { naps.set(++no, { at: now + ms, f }); return no; }, clearTimeout: (id: number) => naps.delete(id) });
  Object.defineProperty(performance, 'now', { value: () => now }); Date.now = () => START + now;
  registerHooks({ load: (url, ctx, next) => (url.endsWith('/stage/art.ts') ? { format: 'module', source: "export const ART = './art';", shortCircuit: true } : next(url, ctx)) }); const { Cat } = await import('../../src/mini/cat/cat.ts');
  const run = (ms: number, each = () => {}) => { for (const end = now + ms; now < end;) { now += 1000 / 60; for (const [id, n] of [...naps]) if (n.at <= now) { naps.delete(id); n.f(); } for (const [id, f] of [...frames]) { frames.delete(id); f(now); } each(); } };
  for (const [from, most] of [['sit', 170], ['loaf', 150], ['curl', 520]] as const) {
    let bend = '', hits = 0, desk: { hit: number }; const view = { dog: false, keep: new Set(), pins: new Set(), canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 212 }) }, book: { rigs: {} }, has: () => true, need: async () => true, draw: (...a: unknown[]) => { bend = JSON.stringify([a[1], (a[3] as { tall: number }).tall.toFixed(3)]); desk = a[5] as typeof desk; if (desk?.hit) hits++; }, close() {} };
    const cat = new Cat(view as never, from); cat.follow(true); if (from !== 'sit') (cat as unknown as { touched: number }).touched = now - (from === 'curl' ? 20 : 2) * MIN; cat.show(true); run(1500); assert.equal(cat.stands, from); const was = bend, t0 = now; cat.keys(1); run(17); assert.notEqual(bend, was, `${from}: something moves at once`);
    let first = 0; run(700, () => { if (hits && !first) first = now - t0; }); assert.ok(first > 0 && first <= most, `${from}: ${first.toFixed(0)} ms`); assert.equal(cat.stands, 'type'); run(24_000); assert.notEqual(cat.stands, 'type', 'and it goes back to what it did');
    // a note that comes in the middle of typing stays in its mouth once the hands have stopped, and the next press puts it aside
    for (let i = 0; i < 12; i++) { cat.keys(1); run(120); } cat.tell({ letter: true }); for (let i = 0; i < 8; i++) { cat.keys(1); run(120); } run(3000); assert.equal(cat.stands, 'letter'); run(30_000, () => assert.equal(cat.stands, 'letter')); cat.keys(1); run(600); assert.equal(cat.stands, 'type'); cat.close(); run(200);
  }
});
