import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// A window with its own clock: what is asked for comes when the clock gets there.
let now = 0, no = 0; const frames = new Map<number, (t: number) => void>(), naps = new Map<number, { at: number; f: () => void }>();
Object.assign(globalThis, { window: globalThis, requestAnimationFrame: (f: (t: number) => void) => { frames.set(++no, f); return no; }, cancelAnimationFrame: (id: number) => frames.delete(id), setTimeout: (f: () => void, ms: number) => { naps.set(++no, { at: now + ms, f }); return no; }, clearTimeout: (id: number) => naps.delete(id) });
Object.defineProperty(performance, 'now', { value: () => now });
registerHooks({ load: (url, ctx, next) => (url.endsWith('/stage/art.ts') ? { format: 'module', source: "export const ART = './art';", shortCircuit: true } : next(url, ctx)) });
const { Cat } = await import('../../src/mini/cat/cat.ts');
const tick = () => { now += 1000 / 60; for (const [id, n] of [...naps]) if (n.at <= now) { naps.delete(id); n.f(); } for (const [id, f] of [...frames]) { frames.delete(id); f(now); } };

test('an act whose drawings come late does not push aside what was begun after it', async () => {
  let here = (_: boolean) => {}; const shown: string[] = [], view = { dog: false, keep: new Set(), book: { rigs: {} }, canvas: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 200 }) }, has: (n: string) => n !== 'wash', need: (n: string) => (n === 'wash' ? new Promise<boolean>((ok) => { here = ok; }) : Promise.resolve(true)), draw: (_a: unknown, b: [string]) => shown.push(b[0]), close() {} }, cat = new Cat(view as never);
  cat.follow(true); cat.act('wash'); tick(); cat.keys(1); tick(); assert.equal(cat.stands, 'type'); here(true); await new Promise((ok) => setImmediate(ok)); for (let i = 0; i < 120; i++) { tick(); if (i % 24 === 0) cat.keys(1); } assert.ok(shown.includes('type')); assert.ok(!shown.includes('wash') && !shown.includes('wave'), shown.join(' ')); cat.close();
});
test('hours of small acts, and still one picture of it at a time; none while its window is hidden', () => {
  let drawn = 0; const view = { dog: false, keep: new Set(), book: { rigs: {} }, has: () => true, need: async () => true, draw: () => drawn++, close() {} }, cat = new Cat(view as never); cat.tell({ playing: true });
  let most = 0; for (let i = 0; i < 60 * 60 * 20; i++) { const was = drawn; tick(); most = Math.max(most, drawn - was, frames.size + naps.size); } assert.equal(most, 1); assert.ok(drawn > 1000);
  cat.show(false); const was = drawn; for (let i = 0; i < 600; i++) tick(); assert.equal(drawn, was); assert.equal(frames.size + naps.size, 0); cat.show(true); tick(); assert.equal(drawn, was + 1);
});
