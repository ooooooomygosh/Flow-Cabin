import test from 'node:test';
import assert from 'node:assert/strict';
import type { Track } from '../../src/shared/types.ts';

Object.assign(globalThis, { addEventListener() {}, window: { cabin: { store: {}, music: { sources: [] } } } });
const { explain, failed, whyNot } = await import('../../src/library/words.ts');
const no = (code: string, message = 'x') => Object.assign(new Error(message), { code }), song = (why?: string): Track => ({ id: 'qq:1', source: 'qq', title: '晴天', artists: [], playable: false, ...(why && { ref: { why } }) });

test('a record that stays shut is one sentence: what failed, why, and what to do', () => {
  const say = (e: unknown) => failed('《范特西》没能打开', explain(e, 'qq'));
  assert.equal(say(no('offline', '连不上 QQ 音乐，看看网络')), '《范特西》没能打开，连不上 QQ 音乐，看看网络', 'the shell knows best');
  assert.equal(say(no('login')), '《范特西》没能打开，登录 QQ 音乐后才能听'); assert.equal(say(no('vip')), '《范特西》没能打开，要会员才能听'); assert.equal(say(no('region')), '《范特西》没能打开，你所在的地区听不了'); assert.equal(say(no('offline')), '《范特西》没能打开，网络断了，连上再试');
  assert.equal(say(new Error('boom')), '《范特西》没能打开，过一会儿再试', 'it is not said twice'); assert.equal(explain(new Error('boom')), '没能打开，过一会儿再试', 'and alone it says what happened');
});
test('why a song is dimmed can be read alone and after its name', () => {
  assert.equal(whyNot({ ...song(), playable: undefined }), null); assert.deepEqual(['login', 'vip', 'region', 'gone', undefined].map((w) => whyNot(song(w))), ['登录 QQ 音乐后才能听', '要会员才能听', '在这个地区听不了', '已经下架', '现在听不了']);
});
