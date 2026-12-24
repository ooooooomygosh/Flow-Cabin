import test from 'node:test';
import assert from 'node:assert/strict';
import { artistScore, best, durationScore, score, titleScore } from '../../electron/music/match.ts';

const want = { title: '纸船', artist: '南屏', album: '纸船集', duration: 200 };
const same = (a: string, b: string) => titleScore(a, b) === 1;

test('one title written many ways', () => {
  assert.ok(same('纸船', '纸船 (2019 Remaster)')); assert.ok(same('Paper Boat', 'paper boat - Remastered 2011')); assert.ok(same('Paper Boat (feat. Lin)', 'Paper Boat'));
  assert.ok(same('戀愛', '恋爱')); assert.ok(same("Don’t Go", "don't go")); assert.ok(same('《纸船》', '纸船')); assert.ok(same('ＡＢＣ', 'abc'));
});
test('another recording is not the same song', () => {
  for (const other of ['纸船 (Live)', '纸船 伴奏', '纸船 (DJ版)', '纸船 (Acoustic)', '纸船 (粤语版)', '纸船 (钢琴版)', '纸船 Demo', '纸船 (加速版)', '纸船（翻唱）', '纸船 现场']) assert.equal(titleScore('纸船', other), 0, other);
  assert.ok(titleScore('纸船 (Live)', '纸船 现场') > 0); assert.equal(titleScore('纸船', '木船'), 0); assert.equal(titleScore('雨', '雨夜花'), 0); assert.equal(titleScore('', ''), 0);
});
test('singers match by any shared name', () => {
  assert.equal(artistScore('南屏', '南屏'), 1); assert.ok(artistScore('南屏 / 林间', '林间, 某人') >= .7); assert.equal(artistScore('南屏', '北屏'), 0);
  assert.equal(artistScore('張學友', '张学友'), 1); assert.ok(artistScore('蔡明希（不才）', '蔡明希') > 0); assert.equal(artistScore('', '南屏'), 0);
});
test('length decides whether a match is used without asking', () => {
  assert.equal(durationScore(200, 201.9), 1); assert.equal(durationScore(200, 205), .7); assert.equal(durationScore(200, 209), .3); assert.equal(durationScore(200, 230), 0); assert.equal(durationScore(undefined, 200), 0);
  assert.ok(score(want, { title: '纸船', artist: '南屏', duration: 203 }).sure);
  assert.ok(!score(want, { title: '纸船', artist: '南屏', duration: 209 }).sure, 'nine seconds off');
  assert.ok(!score(want, { title: '纸船', artist: '南屏' }).sure, 'unknown length');
  assert.ok(!score(want, { title: '纸船', artist: '别人', duration: 200 }).sure, 'another singer');
  assert.ok(!score(want, { title: '纸船 (Live)', artist: '南屏', duration: 200 }).sure, 'a live take');
});
test('the closest length goes first among equals', () => {
  const list = [{ title: '纸船', artist: '南屏', duration: 204, id: 'b' }, { title: '纸船', artist: '南屏', duration: 200, id: 'a' }, { title: '别的', artist: '南屏', duration: 200, id: 'c' }];
  assert.deepEqual(best(want, list).map((x) => x.id), ['a', 'b']);
});
