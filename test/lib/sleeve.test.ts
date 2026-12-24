import test from 'node:test';
import assert from 'node:assert/strict';
import { cloth, wrap } from '../../src/lib/sleeve.ts';
import { hash } from '../../src/library/model.ts';

const wide = (s: string) => [...s].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e7f ? 2 : 1), 0);

test('a record is bound in the same cloth here and on the shelf', () => {
  const by = new Map<number, string>(); for (const t of ['The Simple Life', '野餐计划', '晚风穿过旧书店', '', 'Letters Unsent', '静物', '1989', 'Ænima', '🌙']) { const i = parseInt(hash(t).slice(0, 4), 36) % 8, c = cloth(t); assert.equal(by.get(i) ?? c, c, t); by.set(i, c); }
  assert.ok(by.size > 3); assert.equal(new Set(by.values()).size, by.size); assert.equal(cloth('The Simple Life'), '#4a3a52'); // as pictured on its album page
});
test('titles break where a printer would break them', () => {
  assert.deepEqual(wrap('The Simple Life', 10, 4, wide), ['The Simple', 'Life']); assert.deepEqual(wrap('一百零八扇窗', 8, 4, wide), ['一百零八', '扇窗']); assert.deepEqual(wrap('夏天的，最后一班船', 6, 4, wide), ['夏天', '的，最', '后一班', '船']);
  assert.deepEqual(wrap('  Paper  Moon ', 40, 4, wide), ['Paper  Moon']); assert.deepEqual(wrap('', 10, 4, wide), []); assert.deepEqual(wrap('雨夜电车 Night Tram', 12, 4, wide), ['雨夜电车', 'Night Tram']);
});
test('what does not fit is cut with an ellipsis, never wider than the sleeve', () => {
  const long = '我在凌晨三点的便利店门口等一场迟迟不来的雪和一个迟迟不来的人'; const l = wrap(long, 10, 3, wide); assert.equal(l.length, 3); assert.ok(l[2].endsWith('…'));
  for (const s of [...l, ...wrap('Supercalifragilisticexpialidocious', 10, 4, wide)]) assert.ok(wide(s) <= 11, s); assert.equal(wrap('Supercalifragilisticexpialidocious', 10, 4, wide).join(''), 'Supercalifragilisticexpialidocious');
});
