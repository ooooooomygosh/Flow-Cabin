import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clockTime, decodeFile, isCredit, parseLyrics, readXml, sniff, type Hints } from '../../src/lyrics/parse.ts';
import type { Lyrics } from '../../src/lyrics/types.ts';
import type { RawLyrics } from '../../src/shared/types.ts';

const parse = (text: string, extra: Partial<RawLyrics> = {}, h: Hints = {}) => parseLyrics({ format: 'lrc', text, from: '测试', ...extra }, h);
const ok = (p: ReturnType<typeof parse>): Lyrics => { assert.ok(p && p !== 'instrumental', `expected lyrics, got ${p}`); return p; };
const texts = (l: Lyrics) => l.lines.map((x) => x.text);
const starts = (l: Lyrics) => l.lines.map((x) => x.start);

// ── LRC

test('lrc: plain lines, ends come from the next line', () => {
  const l = ok(parse('[ti:夜]\n[ar:某人]\n[00:01.50]窗外的雨\n[00:04.00]下了一夜\n[00:07.25]天亮了', {}, { duration: 20 }));
  assert.equal(l.kind, 'line'); assert.equal(l.from, '测试');
  assert.deepEqual(texts(l), ['窗外的雨', '下了一夜', '天亮了']); assert.deepEqual(starts(l), [1.5, 4, 7.25]);
  assert.equal(l.lines[0].end, 4); assert.equal(l.lines[1].end, 7.25); assert.ok(l.lines[2].end > 10 && l.lines[2].end <= 20);
});
test('lrc: fractions of one to three digits, a colon before the fraction, no fraction', () => {
  assert.deepEqual(starts(ok(parse('[0:01.5]a one\n[00:02.50]b two\n[00:03.500]c three\n[00:04:25]d four\n[00:05]e five\n[100:00.00]f six'))), [1.5, 2.5, 3.5, 4.25, 5, 6000]);
});
test('lrc: several stamps repeat the line in order', () => {
  const l = ok(parse('[00:10.00][00:30.00]副歌\n[00:20.00]主歌')); assert.deepEqual(texts(l), ['副歌', '主歌', '副歌']); assert.deepEqual(starts(l), [10, 20, 30]);
});
test('lrc: positive offset shows lyrics sooner, never before zero', () => {
  assert.deepEqual(starts(ok(parse('[offset:+500]\n[00:00.20]一\n[00:02.00]二\n[00:04.00]三'))), [0, 1.5, 3.5]);
  assert.deepEqual(starts(ok(parse('[offset:-500]\n[00:01.00]一\n[00:02.00]二\n[00:04.00]三'))), [1.5, 2.5, 4.5]);
});
test('lrc: windows line ends, byte order mark, blank and stray lines', () => {
  assert.deepEqual(texts(ok(parse('\ufeff[00:01.00]一行\r\n\r\nstray\r\n[00:03.00]两行\r\n[00:05.00]三行\r\n'))), ['一行', '两行', '三行']);
});
test('lrc: an empty stamp ends the line before it', () => {
  const l = ok(parse('[00:01.00]第一句\n[00:04.00]\n[00:20.00]第二句')); assert.equal(l.lines.length, 2); assert.equal(l.lines[0].end, 4);
});
test('lrc: a line before a long silence does not last through it', () => {
  const l = ok(parse('[00:01.00]第一句\n[00:40.00]第二句')); assert.ok(l.lines[0].end >= 5 && l.lines[0].end < 12, `${l.lines[0].end}`);
});
test('lrc: duplicate stamps carry the translation', () => {
  const l = ok(parse('[00:01.00]Rain on the roof\n[00:01.00]雨落在屋顶\n[00:05.00]I turn the lamp down low\n[00:05.00]我把灯调暗'));
  assert.deepEqual(texts(l), ['Rain on the roof', 'I turn the lamp down low']); assert.deepEqual(l.lines.map((x) => x.translation), ['雨落在屋顶', '我把灯调暗']);
});
test('lrc: translation block after the whole song', () => {
  const l = ok(parse('[00:01.00]Rain on the roof\n[00:05.00]Lamp down low\n[00:01.00]雨落在屋顶\n[00:05.00]灯光调暗')); assert.equal(l.lines[1].text, 'Lamp down low'); assert.equal(l.lines[1].translation, '灯光调暗');
});
test('lrc: three lines on one stamp are original, romanisation and translation, in any order', () => {
  for (const order of ['[00:01.00]窓の外は雨\n[00:01.00]mado no soto wa ame\n[00:01.00]窗外在下雨', '[00:01.00]窓の外は雨\n[00:01.00]窗外在下雨\n[00:01.00]mado no soto wa ame']) {
    const [l] = ok(parse(order + '\n[00:05.00]おわり')).lines; assert.equal(l.text, '窓の外は雨'); assert.equal(l.roman, 'mado no soto wa ame'); assert.equal(l.translation, '窗外在下雨');
  }
});
test('lrc: one Latin duplicate under Japanese is romaji or English', () => {
  assert.equal(ok(parse('[00:01.00]窓の外は雨\n[00:01.00]mado no soto wa ame\n[00:05.00]おわり')).lines[0].roman, 'mado no soto wa ame');
  assert.equal(ok(parse('[00:01.00]窓の外は雨\n[00:01.00]It is raining outside the window\n[00:05.00]おわり')).lines[0].translation, 'It is raining outside the window');
});
test('lrc: translation on the following line without a stamp', () => {
  const l = ok(parse('[00:01.00]Good night\n晚安\n[00:03.00]Sleep tight\n睡个好觉')); assert.deepEqual(l.lines.map((x) => x.translation), ['晚安', '睡个好觉']);
});
test('lrc: every stamp zero means there are no times', () => {
  const l = ok(parse('[00:00.00]第一句\n[00:00.00]第二句\n[00:00.00]第三句\n[00:00.00]第四句')); assert.equal(l.kind, 'plain'); assert.equal(l.lines.length, 4);
});
test('lrc: escaped characters from web answers', () => {
  assert.deepEqual(texts(ok(parse('[00:01.00]Don&#39;t you &amp; I&apos;ll\n[00:03.00]say &quot;hi&quot;&nbsp;now'))), ["Don't you & I'll", 'say "hi" now']);
});
test('lrc: enhanced words with a closing stamp', () => {
  const l = ok(parse('[00:10.00]<00:10.00>Hello <00:10.50>slow <00:11.00>world<00:12.00>\n[00:14.00]<00:14.00>Good <00:14.40>night<00:15.00>'));
  assert.equal(l.kind, 'word'); assert.equal(l.lines[0].text, 'Hello slow world'); assert.deepEqual(l.lines[0].words, [{ text: 'Hello ', start: 10, end: 10.5 }, { text: 'slow ', start: 10.5, end: 11 }, { text: 'world', start: 11, end: 12 }]); assert.equal(l.lines[0].end, 12);
});
test('lrc: enhanced words in square brackets, and one that repeats the line stamp', () => {
  const l = ok(parse('[00:01.00]你[00:01.30]好[00:01.60]吗[00:02.00]\n[00:03.00][00:03.00]很[00:03.30]好[00:03.80]')); assert.deepEqual(texts(l), ['你好吗', '很好']); assert.deepEqual(l.lines[0].words!.map((w) => w.start), [1, 1.3, 1.6]); assert.equal(l.lines[1].words!.length, 2);
});
test('lrc: words without a closing stamp get a sane last word', () => {
  const l = ok(parse('[00:10.00]<00:10.00>one <00:10.40>two <00:10.80>three\n[00:30.00]<00:30.00>four <00:30.50>five')); const w = l.lines[0].words!.at(-1)!; assert.ok(w.end > 11 && w.end < 13, `${w.end}`);
});
test('lrc: a chorus stamped twice moves its words', () => {
  const l = ok(parse('[00:10.00][00:50.00]<00:10.00>la <00:10.50>la<00:11.00>\n[00:20.00]<00:20.00>mid <00:20.50>dle<00:21.00>')); assert.deepEqual(l.lines[2].words!.map((w) => w.start), [50, 50.5]); assert.equal(l.lines[2].end, 51);
});
test('lrc: lost spaces between English words come back', () => {
  const l = ok(parse('[00:01.00]<00:01.00>walk<00:01.30>me<00:01.60>home<00:02.00>\n[00:03.00]<00:03.00>leave<00:03.30>the<00:03.60>light,<00:03.90>on<00:04.00>')); assert.deepEqual(texts(l), ['walk me home', 'leave the light, on']);
});
test('words: syllables stay joined when the file has spaces', () => {
  const l = ok(parse('[00:01.00]<00:01.00>beau<00:01.30>ti<00:01.50>ful <00:01.80>day<00:02.00>\n[00:03.00]<00:03.00>sun<00:03.20>ny <00:03.60>side<00:04.00>')); assert.deepEqual(texts(l), ['beautiful day', 'sunny side']);
});

// ── Credits, titles, instrumentals

test('credits leave the head and are kept aside', () => {
  const l = ok(parse('[00:00.00]作词 : 林一\n[00:00.50]作曲 : 林一/周二\n[00:01.00]编曲：某某\n[00:01.50]制作人：某某\n[00:02.00]录音室：小屋录音棚\n[00:20.00]第一句\n[00:24.00]第二句'));
  assert.deepEqual(texts(l), ['第一句', '第二句']); assert.equal(l.credits!.length, 5); assert.equal(l.credits![0], '作词 : 林一');
});
test('credits sharing one stamp are not taken for translations', () => {
  const l = ok(parse('[00:00.00]作词：甲\n[00:00.00]作曲：乙\n[00:00.00]编曲：丙\n[00:12.00]第一句\n[00:15.00]第二句')); assert.deepEqual(texts(l), ['第一句', '第二句']); assert.equal(l.credits!.length, 3);
});
test('a title line under another name still goes when credits follow it', () => {
  const lrc = '[00:00.00]慢慢走回家 - 陈小满\n[00:01.00]作词：林一\n[00:02.00]作曲：林一\n[00:15.00]巷口的灯\n[00:18.00]还亮着';
  assert.deepEqual(texts(ok(parse(lrc, {}, { title: '开灯', artists: ['林间放映室'] }))), ['巷口的灯', '还亮着']);
  assert.deepEqual(texts(ok(parse('[00:01.00]慢慢走回家\n[00:15.00]巷口的灯', {}, { title: '开灯' }))), ['慢慢走回家', '巷口的灯']);
});
test('title line in front of the credits goes too', () => {
  assert.deepEqual(texts(ok(parse('[00:00.00]慢慢走 - 陈小满 (Man)\n[00:01.00]词：陈小满\n[00:02.00]曲：陈小满\n[00:15.00]巷口的灯\n[00:18.00]还亮着'))), ['巷口的灯', '还亮着']);
  assert.deepEqual(texts(ok(parse('[00:00.00]慢慢走 - 陈小满\n[00:15.00]巷口的灯\n[00:18.00]还亮着', {}, { title: '慢慢走', artists: ['陈小满'] }))), ['巷口的灯', '还亮着']);
});
test('credits stay when there is nothing else', () => {
  const l = ok(parse('[00:00.00]作词：甲\n[00:01.00]作曲：乙')); assert.deepEqual(texts(l), ['作词：甲', '作曲：乙']); assert.equal(l.credits, undefined);
});
test('credits and notices leave the tail', () => {
  assert.deepEqual(texts(ok(parse('[00:01.00]第一句\n[00:04.00]第二句\n[00:07.00]第三句\n[00:10.00]混音：甲\n[00:11.00]OP：某某版权\n[00:12.00]未经著作权人许可，不得翻唱或使用'))), ['第一句', '第二句', '第三句']);
});
test('sung last lines with a colon stay, credits after them still go', () => {
  const sung = '[00:01.00]第一句\n[00:04.00]第二句\n[00:07.00]公司：明天见\n[00:10.00]鼓：咚咚咚'; assert.deepEqual(texts(ok(parse(sung))), ['第一句', '第二句', '公司：明天见', '鼓：咚咚咚']); assert.equal(ok(parse(sung)).credits, undefined);
  const songs = '[00:01.00]第一句\n[00:04.00]第二句\n'; for (const tail of ['[00:07.00]鼓：甲\n[00:07.50]吉他：乙', '[00:16.00]吉他：乙', '[00:07.00]吉他：甲\n[00:09.00]鼓：乙\n[00:11.00]钢琴：丙', '[00:07.00]混音：甲', '[00:07.00]制作公司：甲']) assert.deepEqual(texts(ok(parse(songs + tail))), ['第一句', '第二句'], tail);
});
test('sung first lines with a colon stay', () => { for (const s of ['Vocal: come in', 'You are my label: gold', 'For the record: I was there']) assert.deepEqual(texts(ok(parse(`[00:01.00]${s}\n[00:04.00]two\n[00:07.00]three`))), [s, 'two', 'three'], s); });
test('credit words are recognised, sung lines with a colon are not', () => {
  for (const s of ['作词：甲', '作詞 : 甲', '作曲 甲', '词/曲：甲', '词曲：甲', '编曲/制作人：甲', '混音工程师 Mixing Engineer：Bob', 'Lyrics by：Bob', 'Written by Bob & Al', 'Produced by: Bob', 'Composer: Bob', 'OP: Some Music', 'SP：某公司', '和声编写：甲', '吉他：乙', '歌：初音', '原唱：某人', 'Electric Guitar: Al', 'Vocals: Bob', 'Lyrics: ann lee', 'Drums: 甲', '出品公司：某某']) assert.ok(isCredit(s), s);
  for (const s of ['他说：我爱你', '我想说：再见，再见', '曲终人散', '歌声飘过', 'She said: stay', 'Tell me: why', '', '词不达意的夜晚', 'By the river', 'Music in the air']) assert.ok(!isCredit(s), s);
});
test('a song line that mentions music in the middle survives', () => {
  assert.equal(ok(parse('[00:01.00]第一句\n[00:04.00]第二句\n[00:07.00]鼓声：咚咚\n[00:10.00]第四句')).lines.length, 4);
});
test('instrumentals', () => {
  for (const t of ['[00:00.00]纯音乐，请欣赏', '[00:00.00]作曲 : 甲\n[00:01.00]纯音乐，请欣赏', '[99:00.00]纯音乐，请欣赏', '[00:00.00]此歌曲为没有填词的纯音乐，请您欣赏', '纯音乐，请您欣赏', '純音樂', '[Instrumental]']) assert.equal(parse(t), 'instrumental', t);
  assert.equal(parse('', { format: 'instrumental' }), 'instrumental');
  assert.notEqual(parse('[00:01.00]我爱纯音乐\n[00:04.00]也爱你'), 'instrumental');
});
test('nothing to show', () => { for (const t of ['', '  \n ', '[ti:x]\n[ar:y]', '[00:00.00]暂无歌词', '该歌曲暂无歌词']) assert.equal(parse(t), null, JSON.stringify(t)); });
test('section names are not sung', () => { assert.deepEqual(texts(ok(parse('[00:01.00][Verse 1]\n[00:02.00]first line\n[00:05.00]second line'))), ['first line', 'second line']); });

// ── YRC

test('yrc: JSON credits and words', () => {
  const l = ok(parse('{"t":0,"c":[{"tx":"作词: "},{"tx":"甲"}]}\n{"t":1000,"c":[{"tx":"作曲: "},{"tx":"乙","li":"x"}]}\n[16210,3460](16210,670,0)还(16880,410,0)没(17290,2380,0)好\n[20000,2000](20000,500,0)Say (20500,500,0)you (21000,1000,0)will'));
  assert.equal(l.kind, 'word'); assert.deepEqual(texts(l), ['还没好', 'Say you will']); assert.deepEqual(l.credits, ['作词: 甲', '作曲: 乙']); assert.deepEqual(l.lines[0].words![0], { text: '还', start: 16.21, end: 16.88 });
});
test('yrc: brackets inside the text', () => { assert.equal(ok(parse('[1000,2000](1000,500,0)Hey (1500,500,0)(oh)(2000,500,0) you\n[4000,900](4000,900,0)done')).lines[0].text, 'Hey (oh) you'); });
test('yrc: a broken JSON line does no harm', () => { assert.equal(ok(parse('{"t":0,"c":[\n[1000,900](1000,400,0)一(1400,500,0)二')).lines.length, 1); });

// ── QRC

const QRC = '[ti:x]\n[0,900]夜(0,300)车(300,600)\n[1000,1800]Slow (1000,500)train (1500,600)home(2100,700)\n[3000,1200]慢(3000,400)慢(3400,400)开(3800,400)';
test('qrc: bare and wrapped in XML', () => {
  const a = ok(parse(QRC)), b = ok(parse(`<?xml version="1.0" encoding="utf-8"?>\n<QrcInfos>\n<QrcHeadInfo SaveTime="1" Version="100"/>\n<LyricInfo LyricCount="1">\n<Lyric_1 LyricType="1" LyricContent="${QRC.replace('home', 'it&apos;s')}"/>\n</LyricInfo>\n</QrcInfos>`, { format: 'qrc' }));
  assert.deepEqual(texts(a), ['夜车', 'Slow train home', '慢慢开']); assert.deepEqual(texts(b), ['夜车', "Slow train it's", '慢慢开']); assert.deepEqual(a.lines[1].words![1], { text: 'train ', start: 1.5, end: 2.1 });
});
test('qrc: brackets in the text, and a bracketed echo becomes backing', () => {
  const l = ok(parse('[1000,2000]留(1000,500)下(1500,500)来(2000,1000)\n[2800,900](留(2800,300)下来)(3100,600)\n[5000,900]好(5000,400)吗(5400,500)')); assert.deepEqual(texts(l), ['留下来', '好吗']); assert.equal(l.lines[0].backing!.text, '留下来'); assert.equal(l.lines[0].end, 3.7); assert.deepEqual(l.lines[0].backing!.words!.map((w) => w.text), ['留', '下来']);
});
test('qrc: separate translation and word-timed romanisation', () => {
  const l = ok(parse('[1000,2000]窓(1000,500)の(1500,500)外(2000,1000)\n[4000,1000]雨(4000,1000)\n[6000,1000]君(6000,500)と(6500,500)', { translation: '[00:00.00]//\n[00:01.02]窗外\n[00:03.95]雨\n[00:06.00]//', roman: '[1000,2000]mado (1000,500)no (1500,500)soto(2000,1000)\n[4000,1000]ame(4000,1000)\n[6000,1000]kimi (6000,500)to(6500,500)' }));
  assert.deepEqual(l.lines.map((x) => x.translation), ['窗外', undefined, undefined]); assert.deepEqual(l.lines.map((x) => x.roman), ['mado no soto', 'ame', 'kimi to']);
});

// ── Tracks

test('tracks: nearest time wins, far ones are left out', () => {
  const l = ok(parse('[00:01.00]one a\n[00:03.00]two b\n[00:05.00]three c', { translation: '[00:01.30]一\n[00:02.80]二\n[00:09.00]远' })); assert.deepEqual(l.lines.map((x) => x.translation), ['一', '二', undefined]);
});
test('tracks: a shifted track with the same number of lines goes by order', () => {
  const l = ok(parse('[00:01.00]one a\n[00:05.00]two b\n[00:09.00]three c', { translation: '[00:03.00]一\n[00:07.00]二\n[00:11.00]三' })); assert.deepEqual(l.lines.map((x) => x.translation), ['一', '二', '三']);
});
test('tracks: credits in the translation are dropped', () => {
  const l = ok(parse('[00:00.00]作词：甲\n[00:01.00]one a\n[00:05.00]two b', { translation: '[00:00.00]作词：甲\n[00:01.00]一\n[00:05.00]二' })); assert.deepEqual(l.lines.map((x) => x.translation), ['一', '二']);
});
test('tracks: untimed translation of the same length', () => { assert.deepEqual(ok(parse('[00:01.00]one a\n[00:05.00]two b', { translation: '一\n二' })).lines.map((x) => x.translation), ['一', '二']); });

// ── TTML

const tt = (body: string, head = '') => `<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" xmlns:itunes="http://music.apple.com/lyric-ttml-internal" itunes:timing="Word"><head><metadata>${head}</metadata></head><body dur="1:00"><div>${body}</div></body></tt>`;
const AGENTS = '<ttm:agent type="person" xml:id="v1"/><ttm:agent type="person" xml:id="v2"/><ttm:agent type="group" xml:id="v1000"/>';
test('ttml: words, agents, backing, translation, romanisation', () => {
  const l = ok(parse(tt('<p begin="10.000" end="13.500" ttm:agent="v1" itunes:key="L1"><span begin="10.000" end="10.500">Stay</span> <span begin="10.500" end="11.200">with</span> <span begin="11.200" end="12.000">me</span><span ttm:role="x-bg"><span begin="12.100" end="12.600">(stay</span> <span begin="12.600" end="13.500">now)</span></span><span ttm:role="x-translation" xml:lang="zh-CN">留下来</span><span ttm:role="x-roman">sutei</span></p><p begin="0:14.000" end="0:16.000" ttm:agent="v2"><span begin="14.000" end="16.000">Always</span></p><p begin="00:00:17.000" end="00:00:19.000" ttm:agent="v1000"><span begin="17.000" end="19.000">Together</span></p>', AGENTS), { format: 'ttml' }));
  assert.deepEqual(texts(l), ['Stay with me', 'Always', 'Together']); assert.deepEqual(l.lines.map((x) => x.other), [undefined, true, undefined]);
  assert.equal(l.lines[0].translation, '留下来'); assert.equal(l.lines[0].roman, 'sutei'); assert.equal(l.lines[0].backing!.text, 'stay now'); assert.equal(l.lines[0].backing!.words!.length, 2); assert.equal(l.lines[0].end, 13.5); assert.equal(l.lines[1].start, 14); assert.equal(l.lines[2].start, 17);
});
test('ttml: pretty-printed files gain no spaces, real spaces stay', () => {
  const l = ok(parse(tt('\n  <p begin="1" end="3">\n    <span begin="1" end="2">beau</span>\n    <span begin="2" end="2.5">ty </span>\n    <span begin="2.5" end="3">sleeps</span>\n  </p>\n'))); assert.equal(l.lines[0].text, 'beauty sleeps');
});
test('ttml: line timing, translations in the head, songwriters', () => {
  const l = ok(parse(tt('<p begin="1s" end="3s" itunes:key="L1">Rain &amp; roof</p><p begin="4000ms" end="6s" itunes:key="L2">Second</p>', '<iTunesMetadata><songwriters><songwriter>Ann Lee</songwriter><songwriter>Bo</songwriter></songwriters><translations><translation xml:lang="en"><text for="L1">no</text></translation><translation xml:lang="zh-Hans"><text for="L1">雨和屋顶</text><text for="L2">第二句</text></translation></translations></iTunesMetadata>')));
  assert.equal(l.kind, 'line'); assert.equal(l.lines[0].text, 'Rain & roof'); assert.deepEqual(l.lines.map((x) => x.translation), ['雨和屋顶', '第二句']); assert.deepEqual(l.lines.map((x) => x.start), [1, 4]); assert.deepEqual(l.credits, ['词曲：Ann Lee / Bo']);
});
test('ttml: ruby shows the base text only', () => {
  const l = ok(parse(tt('<p begin="1" end="3"><span tts:ruby="container"><span tts:ruby="base" begin="1" end="2">窓</span><span tts:ruby="textContainer"><span tts:ruby="text" begin="1" end="2">まど</span></span></span><span begin="2" end="3">の</span></p>'))); assert.equal(l.lines[0].text, '窓の');
});
test('ttml: clock formats', () => { for (const [s, n] of [['12.5', 12.5], ['1:02.5', 62.5], ['01:01:02.500', 3662.5], ['12.5s', 12.5], ['900ms', .9], ['1.5m', 90], ['1h', 3600]] as const) assert.equal(clockTime(s), n, s); assert.ok(Number.isNaN(clockTime('x'))); assert.ok(Number.isNaN(clockTime(undefined))); });
test('xml: comments, CDATA, stray end tags', () => { const n = readXml('<?xml version="1.0"?><!-- a --><a x="1 &lt; 2"><b/><![CDATA[<raw>]]></c>t</a>'); const a = n.kids[0] as { at: Record<string, string>; kids: unknown[] }; assert.equal(a.at.x, '1 < 2'); assert.deepEqual(a.kids.slice(1), ['<raw>', 't']); });

// ── Two singers

test('singers: 男 女 合 become sides and carry on', () => {
  const l = ok(parse('[00:01.00]男：你来了\n[00:03.00]坐一会儿\n[00:05.00]女：外面在下雨\n[00:07.00]不急着走\n[00:09.00]合：灯还亮着')); assert.deepEqual(texts(l), ['你来了', '坐一会儿', '外面在下雨', '不急着走', '灯还亮着']); assert.deepEqual(l.lines.map((x) => !!x.other), [false, false, true, true, false]);
});
test('singers: artist names, on their own line and in words', () => {
  const l = ok(parse('[00:01.00]沈听澜：\n[00:01.50]第一句\n[00:04.00]顾青：第二句\n[00:07.00]沈听澜/顾青：第三句', {}, { artists: ['沈听澜', '顾青'] })); assert.deepEqual(texts(l), ['第一句', '第二句', '第三句']); assert.deepEqual(l.lines.map((x) => !!x.other), [false, true, false]);
  const w = ok(parse('[1000,900]女(1000,0)：(1000,0)晚(1000,400)安(1400,500)\n[3000,900]男：(3000,0)早(3000,400)安(3400,500)')); assert.deepEqual(texts(w), ['晚安', '早安']); assert.equal(w.lines[1].other, true); assert.equal(w.lines[0].words!.length, 2);
});
test('singers: speech inside a lyric is left alone', () => { assert.equal(ok(parse('[00:01.00]她说：别走\n[00:04.00]我说：好')).lines[0].text, '她说：别走'); });

// ── Repairs

test('repairs: zero-length and unordered words', () => {
  const w = ok(parse('[1000,2000]一(1000,0)二(1000,0)三(1600,400)四(1500,300)五(2400,0)\n[4000,500]完(4000,200)了(4200,300)')).lines[0].words!;
  assert.equal(w.length, 5); for (const [i, x] of w.entries()) { assert.ok(x.end > x.start, `${i} has length`); if (i) assert.ok(x.start >= w[i - 1].start && w[i - 1].end <= x.start + .011, `${i} in order`); }
});
test('repairs: a small overlap is trimmed, two voices are kept', () => {
  const l = ok(parse('[1000,2080]一(1000,1000)二(2000,1080)\n[3000,2000]三(3000,1000)四(4000,1000)\n[4000,2000]五(4000,1000)六(5000,1000)')); assert.equal(l.lines[0].end, 3); assert.equal(l.lines[1].end, 5);
});
test('repairs: ends before starts', () => { const l = ok(parse(tt('<p begin="5" end="3">back</p><p begin="7" end="9">fine</p>'))); assert.ok(l.lines[0].end > l.lines[0].start); });
test('spaces: ideographic spaces become plain ones', () => { assert.equal(ok(parse('[00:01.00]君のこと　ずっと\n[00:04.00]見ていた')).lines[0].text, '君のこと ずっと'); });

// ── Plain text, sniffing, files

test('plain: stanzas survive, headings and credits do not', () => {
  const l = ok(parse('作词：甲\n\n[Verse 1]\n第一句\n第二句\n\n\n[Chorus]\n第三句\n')); assert.equal(l.kind, 'plain'); assert.deepEqual(texts(l), ['第一句', '第二句', '', '第三句']);
});
test('the text decides the format, not its label', () => {
  assert.equal(sniff('<tt xmlns="x">'), 'ttml'); assert.equal(sniff(QRC), 'qrc'); assert.equal(sniff('[1,2](1,2,0)a'), 'yrc'); assert.equal(sniff('[00:01.00]a'), 'lrc'); assert.equal(sniff('hello\nworld'), 'plain');
  assert.equal(ok(parse('hello there\nworld', { format: 'yrc' })).kind, 'plain'); assert.equal(ok(parse('[00:01.00]a b\n[00:02.00]c d', { format: 'plain' })).kind, 'line');
});
test('files: UTF-8, GBK and UTF-16', () => {
  assert.equal(decodeFile(new TextEncoder().encode('夜车')), '夜车'); assert.equal(decodeFile(Uint8Array.from([0xd2, 0xb9, 0xb3, 0xb5])), '夜车'); assert.equal(decodeFile(Uint8Array.from([0xff, 0xfe, 0x1c, 0x59])), '夜');
});
test('a thousand lines take no time', () => {
  const t = Array.from({ length: 1500 }, (_, i) => `[${i * 3000},2800]` + Array.from({ length: 12 }, (_, k) => `字(${i * 3000 + k * 220},220)`).join('')).join('\n'), at = performance.now();
  assert.equal(ok(parse(t, { translation: Array.from({ length: 1500 }, (_, i) => `[${Math.floor(i * 3 / 60)}:${String((i * 3) % 60).padStart(2, '0')}.00]译 ${i}`).join('\n') })).lines.length, 1500); assert.ok(performance.now() - at < 700, `${performance.now() - at} ms`);
});
