import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { PLACES } from '../../src/app/places.ts';
import { ALIVE } from '../../src/stage/alive.ts';

test('small pictures there are of the six places, in every light, with snow and without it, and of nothing else', () => {
  const all = PLACES.flatMap((id) => ['day', 'dusk', 'night'].map((l) => `${id}-${l}.webp`)).sort();
  for (const style of ['ink', 'soft']) for (const season of ['', '/green']) assert.deepEqual(readdirSync(`public/art/${style}/thumb${season}`).filter((f) => f.endsWith('.webp')).sort(), all, style + season);
});
test('the weather maps finished by hand are there, and the script leaves both desks alone', () => {
  const mended = [...readFileSync('scripts/assets/air.py', 'utf8').match(/^MENDED = \{(.*)\}$/m)![1].matchAll(/\('(\w+)', '(\w+)'\)/g)].map((m) => `${m[1]}-${m[2]}`);
  for (const id of ['ink-desk', 'soft-desk']) assert.ok(mended.includes(id), id); for (const id of mended) for (const f of [id, `${id}-green`]) assert.ok(existsSync(`public/art/air/${f}.webp`), f);
});
test('whatever sways has been cut out of its painting, in both styles, and once more without snow where it grows in the open', () => {
  const all = Object.entries(ALIVE).flatMap(([id, a]) => a.sway ? id === 'roof' || a.sway.some((x) => x.out) ? [id, `${id}-green`] : [id] : []);
  assert.deepEqual(readdirSync('public/art/sway').filter((f) => f.endsWith('.webp')).sort(), ['ink', 'soft'].flatMap((s) => all.map((n) => `${s}-${n}.webp`)).sort());
});
