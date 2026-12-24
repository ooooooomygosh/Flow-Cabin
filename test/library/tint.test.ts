import test from 'node:test';
import assert from 'node:assert/strict';
import { INK_TINT, calmHue, clusters, contrast, hexToLch, lchToHex, peekTint, readableOn, rgbToLab, tintFromPixels, tintOf } from '../../src/lib/tint.ts';

type RGB = [number, number, number];
/** A made-up cover: each colour fills its share of 1600 pixels, with a little noise. */
function cover(...parts: [RGB, number][]): Uint8ClampedArray {
  const px = new Uint8ClampedArray(1600 * 4); let at = 0, seed = 7; const noise = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - .5) * 10;
  for (const [i, [c, share]] of parts.entries()) { const end = i === parts.length - 1 ? 1600 : Math.min(1600, at + Math.round(share * 1600)); for (; at < end; at++) { px[at * 4] = c[0] + noise(); px[at * 4 + 1] = c[1] + noise(); px[at * 4 + 2] = c[2] + noise(); px[at * 4 + 3] = 255; } }
  return px;
}
const apart = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

test('OKLCH round trip keeps the colour', () => {
  for (const hex of ['#171614', '#dfc08a', '#7b2d2b', '#8aa3b8', '#ffffff', '#000000']) { const [L, C, h] = hexToLch(hex); assert.equal(lchToHex(L, C, h), hex); }
  const [L] = rgbToLab(255, 255, 255); assert.ok(Math.abs(L - 1) < .001);
});
test('colours outside sRGB lose chroma, not hue', () => { const [L, C, h] = hexToLch(lchToHex(.7, .4, 25)); assert.ok(Math.abs(L - .7) < .02); assert.ok(C < .25 && C > .1); assert.ok(apart(h, 25) < 4); });
test('contrast matches WCAG', () => { assert.ok(Math.abs(contrast('#000000', '#ffffff') - 21) < .01); assert.equal(contrast('#777777', '#777777'), 1); });

test('a red cover gives a dark red ground close to ink', () => {
  const t = tintFromPixels(cover([[170, 40, 36], .8], [[240, 230, 210], .2])), [L, C, h] = hexToLch(t.ground);
  assert.ok(L < .27 && L > .17, `L ${L}`); assert.ok(C > .015 && C < .05, `C ${C}`); assert.ok(apart(h, 27) < 14, `h ${h}`); assert.ok(apart(t.hue!, 27) < 12);
});
test('character beats area: a small orange sun on grey colours the accent', () => {
  const t = tintFromPixels(cover([[120, 120, 122], .88], [[226, 120, 40], .12])); assert.ok(apart(hexToLch(t.accent)[2], 55) < 20); assert.ok(t.hue != null);
});
test('ground follows the area, accent the contrasting shape', () => {
  const t = tintFromPixels(cover([[28, 52, 92], .75], [[232, 150, 80], .25])); assert.ok(apart(hexToLch(t.ground)[2], 258) < 22); assert.ok(apart(hexToLch(t.accent)[2], 60) < 22);
});
test('specks are ignored', () => { assert.equal(tintFromPixels(cover([[90, 90, 90], .99], [[255, 0, 0], .01])).hue, null); });
test('grey covers fall back to the cabin gold', () => { const t = tintFromPixels(cover([[30, 30, 30], .5], [[200, 200, 200], .5])); assert.equal(t.hue, null); assert.equal(t.accent, INK_TINT.accent); assert.ok(hexToLch(t.ground)[1] < .012); });
test('transparent or empty pictures are ink', () => { assert.equal(tintFromPixels(new Uint8ClampedArray(400)).ground, INK_TINT.ground); assert.equal(tintFromPixels([]).paint, INK_TINT.paint); assert.deepEqual(clusters(new Uint8ClampedArray(40)), []); });

test('nothing in the interface is green', () => {
  for (let h = 0; h < 360; h += 3) { const c = calmHue(h); assert.ok(c <= 104 || c >= 205, `${h} → ${c}`); }
  for (const g of [[30, 140, 60], [90, 200, 90], [20, 90, 50], [130, 170, 40], [40, 160, 130]] as RGB[]) {
    const t = tintFromPixels(cover([g, .7], [[240, 240, 230], .3])); assert.ok(t.hue! > 100 && t.hue! < 200, 'the shelf still sorts by the real hue');
    for (const c of [t.ground, t.accent, t.paint]) { const [, C, h] = hexToLch(c); assert.ok(C < .012 || h <= 112 || h >= 196, `${c} has hue ${h}`); }
  }
});
test('text stays readable on every ground, accents on every ground', () => {
  let seed = 99; const r = () => Math.floor((seed = seed * 16807 % 2147483647) / 2147483647 * 256);
  for (let i = 0; i < 400; i++) {
    const t = tintFromPixels(cover([[r(), r(), r()], .5], [[r(), r(), r()], .3], [[r(), r(), r()], .2]));
    assert.ok(contrast('#ffffff', t.ground) >= 7, t.ground); assert.ok(contrast('#ece4d4', t.ground) >= 7, t.ground);
    assert.ok(contrast(t.accent, t.ground) >= 4.5, `${t.accent} on ${t.ground}`); assert.ok(contrast('#1a1712', t.accent) >= 4.5, `button text on ${t.accent}`);
    assert.ok(hexToLch(t.ground)[0] < .27, t.ground); assert.ok(contrast(readableOn(t.paint), t.paint) >= 4.5, `spine text on ${t.paint}`);
  }
});
test('the same picture always gives the same tint', () => { const p = cover([[60, 40, 120], .6], [[220, 90, 140], .4]); assert.deepEqual(tintFromPixels(p), tintFromPixels(p)); });
test('a full thumbnail is read quickly', () => { let s = 3; const p = Uint8ClampedArray.from({ length: 44 * 44 * 4 }, (_, i) => (i % 4 === 3 ? 255 : (s = s * 16807 % 2147483647) % 256)); tintFromPixels(p); const t = performance.now(); for (let i = 0; i < 20; i++) tintFromPixels(p); const ms = (performance.now() - t) / 20; assert.ok(ms < 25, `${ms} ms`); });
test('no cover is ink, and nothing is remembered for it', async () => { assert.equal(await tintOf(undefined), INK_TINT); assert.equal(peekTint(undefined), undefined); });
