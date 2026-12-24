import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moonPath } from '../../src/lyrics/moon.ts';
import { ems, part, shorten, sizeOf, tailOf, whole } from '../../src/lyrics/title.ts';
import { TITLE, momentAt, timeline } from '../../src/lyrics/timeline.ts';
import { footOf } from '../../src/lyrics/foot.ts';
import type { LyricLine, Lyrics } from '../../src/lyrics/types.ts';

const L = (start: number, end: number): LyricLine => ({ start, end, text: '字' }), data = (lines: LyricLine[]): Lyrics => ({ kind: 'word', lines, from: '' });
test('title: it has the page until the first line, together with the moon of the intro', () => {
  const r = timeline(data([L(12, 14), L(14, 16)]), true); assert.deepEqual(r.map((x) => x.line), [TITLE, -1, 0, 1]); assert.equal(r[0].off, r[2].on);
  assert.deepEqual(momentAt(r, 3).lit, [0, 1]); assert.equal(momentAt(r, 3).focus, 0); assert.equal(momentAt(r, 3).until, r[0].off); assert.equal(momentAt(r, 12.5).focus, 2); assert.equal(momentAt(r, -4).focus, 0);
});
test('title: a voice from the first moment does not wait for it', () => { const r = timeline(data([L(0, 2), L(3, 4)]), true); assert.equal(momentAt(r, 0).focus, 1); });
test('title: without one nothing changes', () => assert.deepEqual(timeline(data([L(1, 2)])).map((x) => x.line), [0]));
test('moon: a crescent first, then half, then full', () => {
  assert.match(moonPath(0, 10), /A10\.00 10 0 0 0 0 -10Z$/); assert.match(moonPath(.5, 10), /A0\.00 10/); assert.match(moonPath(1, 10), /A10\.00 10 0 0 1 0 -10Z$/); assert.equal(moonPath(-1, 10), moonPath(0, 10)); assert.equal(moonPath(3, 10), moonPath(1, 10));
});
test('name: remarks in brackets or behind a dash are set apart', () => {
  assert.deepEqual(part('晚安（深夜现场）'), ['晚安', '深夜现场']); assert.deepEqual(part('Stay (Live at Home)'), ['Stay', 'Live at Home']); assert.deepEqual(part('Hey Jude - Remastered 2015'), ['Hey Jude', 'Remastered 2015']);
  assert.deepEqual(part('(晚安)'), ['(晚安)', '']); assert.deepEqual(part('Love - Hate'), ['Love - Hate', '']); assert.deepEqual(part('  '), ['未命名', '']);
});
test('name: short ones are large, long ones small, never outside the limits', () => {
  assert.equal(sizeOf('开灯'), 1.56); assert.ok(sizeOf('慢慢走回家的那个晚上') < 1.56); assert.ok(sizeOf('字'.repeat(23)) >= 1); assert.equal(sizeOf('字'.repeat(90)), .72); assert.ok(ems('Slow Weather') < 8 && ems('慢慢走') === 3); assert.ok(sizeOf('') <= 1.56);
});
test('name: its end stays with the heart', () => { const cut = (s: string) => s.slice(tailOf(s)); assert.equal(cut('慢慢走回家'), '回家'); assert.equal(cut('Slow Weather'), 'Weather'); assert.equal(cut('开灯'), '开灯'); assert.equal(cut('灯'), '灯'); assert.equal(cut('Rainbow'), 'ow'); assert.equal(cut(''), ''); });
test('name: a long one is cut between words', () => { assert.equal(shorten('Somewhere Over the Rainbow / What a Wonderful World', 20), 'Somewhere Over the Rainbow…'); assert.equal(shorten('开灯', 20), '开灯'); assert.equal(shorten('字'.repeat(30), 10), `${'字'.repeat(9)}…`); assert.equal(shorten('x'.repeat(90), 10).length, 16); });
test('foot: in every room and window the line stays inside and has room for words', () => {
  for (const [w, h] of [[1080, 700], [1440, 900], [1920, 1080], [2560, 1080], [900, 1100]]) for (const room of ['desk', 'brew', 'rest', 'train', 'roof', 'attic', null]) for (const f of [0, .5, 1]) {
    const k = Math.max(w / 1672, h / 941) * 1.012, p = footOf(room, { k, ox: (w - 1672 * k) * f, oy: (h - 941 * k) * f }, { w, h }); assert.ok(p.x >= 24 && p.x + p.w <= w - 23.9 && p.w >= 280 && p.y <= h - 24 && p.size >= 18 && p.size <= 40, JSON.stringify([w, h, room, p]));
  }
});

test('a title breaks between its words', () => {
  const rows = (s: string) => whole(s).split(/(?<!\u2060)(?!\u2060)/u).map((x) => x.replaceAll('\u2060', ''));
  assert.deepEqual(rows('写给晚风的信'), ['写给', '晚风的信']); assert.deepEqual(rows('夏天的最后一班船'), ['夏天的', '最后', '一班船']); assert.equal(whole('Over the Hills'), 'Over the Hills');
});
