import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import type { Place } from '../../src/outside/place.ts';

// The page, the weather service, the player and the speakers, each as far as the world outside can see it. The clock is wound by hand.
const doc = { visibilityState: 'visible', addEventListener() {} }, asked: string[] = [], thunders: number[] = []; let answer: () => Promise<unknown> = async () => ({ kind: 'cloudy', temp: 9, rain: 0, snow: 0, cloud: .9, fog: 0, thunder: 0, wind: .2, lying: 0, at: Date.now() });
Object.assign(globalThis, { window: globalThis, document: doc, addEventListener() {}, thunders, cabin: { store: { load: async () => ({}), save: async () => {} }, sky: { now: (p: { lat: number; lon: number }) => { asked.push(`${p.lat.toFixed(1)},${p.lon.toFixed(1)}`); return answer(); } }, window: { onVisible: () => () => {} } } });
const like: Record<string, string> = {
  '/src/player/index.ts': "import { createStore } from '../lib/store.ts'; export const player = createStore({ playing: false, loading: false, sleep: null }), setSleep = (v) => player.set({ sleep: typeof v === 'number' ? Date.now() + v * 60_000 : v });",
  '/src/ambience/index.ts': "import { createStore } from '../lib/store.ts'; export const ambience = createStore({ levels: { rain: .5 }, hand: {}, master: .7, muted: false }), setLevels = () => {}, muffle = () => {}, thunder = (power) => thunders.push(power);",
};
registerHooks({ load: (url, ctx, next) => { const k = Object.keys(like).find((x) => url.endsWith(x)); return k ? { format: 'module', source: like[k], shortCircuit: true } : next(url, ctx); } });
mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: Date.parse('2026-12-24T12:00:00Z') });
const { initOutside, moveTo, night, onFlash, outside, startBed, startDoze, stopDoze, strike } = await import('../../src/outside/store.ts'), { player, setSleep } = await import('../../src/player/index.ts'), { scene } = await import('../../src/scene/state.ts');
const town = (name: string, lat: number, lon: number): Place => ({ name, lat, lon, zone: 'Europe/London' }), wait = async (s: number) => { for (let i = 0; i < s; i++) { mock.timers.tick(1000); for (let k = 0; k < 8; k++) await Promise.resolve(); } };

test('the town next door is asked about at once, and until then has the weather of this one', async () => {
  scene.set({ place: town('London', 51.51, -.13) }); initOutside(); await wait(3); assert.deepEqual(asked, ['51.5,-0.1']); assert.equal(scene.get().temp, 9);
  moveTo(town('Croydon', 51.38, -.1)); assert.equal(scene.get().temp, 9); await wait(3); assert.deepEqual(asked, ['51.5,-0.1', '51.4,-0.1']);
  let late = (_: unknown) => {}; answer = () => new Promise((ok) => { late = ok; }); moveTo(town('London', 51.51, -.13)); await wait(1); moveTo(town('Sydney', -33.87, 151.21)); const old = { ...outside.get().sky!.now, temp: 1 };
  late(old); answer = async () => ({ ...old, temp: 24 }); await wait(3); assert.equal(asked.at(-1), '-33.9,151.2'); assert.equal(outside.get().sky!.now.temp, 24, 'an answer about the town one has left is of no use');
});
test('music that begins on the way to sleep stops with everything else, unless its timer is taken back', async () => {
  startDoze(); const { until } = night.get(); await wait(600); player.set({ playing: true }); await wait(3); assert.ok(Math.abs((player.get().sleep as number) - until!) < 10); assert.equal(night.get().until, until);
  setSleep(null); await wait(3); assert.equal(night.get().until, null);
  startDoze(); assert.ok(player.get().sleep); stopDoze(); assert.equal(player.get().sleep, null); player.set({ playing: false });
});
test('thunder is heard behind other windows too, where nobody sees the lightning', async () => {
  startBed(); let seen = 0; onFlash(() => seen++); strike(1, 1); await wait(2); assert.deepEqual([seen, thunders.length], [1, 1]); doc.visibilityState = 'hidden'; strike(1, 1); await wait(2); assert.deepEqual([seen, thunders.length], [1, 2]);
});
