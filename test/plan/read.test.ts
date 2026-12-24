import test from 'node:test';
import assert from 'node:assert/strict';
import { dayWord, number, read, write } from '../../src/plan/read.ts';

/** Wednesday, 23 December 2026, ten in the morning. */
const NOW = new Date(2026, 11, 23, 10, 0).getTime(), at = (h: number, m = 0, d = 23) => new Date(2026, 11, d, h, m).getTime();
const said = (text: string, now = NOW, shown?: string) => { const r = read(text, now, shown); return [r.title, r.day?.slice(5), r.time, r.want]; };
const all = (rows: [string, ...(string | number | undefined)[]][], now = NOW) => { for (const [text, ...want] of rows) assert.deepEqual(said(text, now), [want[0], want[1], want[2], want[3]], text); };

test('the three lines everybody writes', () => all([
  ['明天下午三点 交报告 2段', '交报告', '12-24', '15:00', 2],
  ['周五 14:30 组会', '组会', '12-25', '14:30', undefined],
  ['买咖啡豆', '买咖啡豆'],
]));
test('without a single space', () => all([
  ['明天下午三点交报告', '交报告', '12-24', '15:00'], ['周五两点半开会', '开会', '12-25', '14:30'], ['后天晚上八点看电影', '看电影', '12-25', '20:00'], ['下周二上午十点见老师', '见老师', '12-29', '10:00'], ['今天给妈妈打电话', '给妈妈打电话', '12-23'],
]));
test('days', () => all([
  ['今天 跑步', '跑步', '12-23'], ['今日 跑步', '跑步', '12-23'], ['明日 跑步', '跑步', '12-24'], ['后天 跑步', '跑步', '12-25'], ['大后天 跑步', '跑步', '12-26'],
  ['周三 跑步', '跑步', '12-23'], ['周二 跑步', '跑步', '12-29'], ['周日 跑步', '跑步', '12-27'], ['周天 跑步', '跑步', '12-27'], ['星期六 跑步', '跑步', '12-26'], ['礼拜天 跑步', '跑步', '12-27'], ['这周五 跑步', '跑步', '12-25'], ['本周日 跑步', '跑步', '12-27'],
  ['下周三 跑步', '跑步', '12-30'], ['下周一 跑步', '跑步', '12-28'], ['下个星期五 跑步', '跑步', '01-01'], ['下下周一 跑步', '跑步', '01-04'],
  ['12月25日 吃饭', '吃饭', '12-25'], ['12月25号吃饭', '吃饭', '12-25'], ['一月八号 体检', '体检', '01-08'], ['25号 交房租', '交房租', '12-25'], ['5号 交房租', '交房租', '01-05'], ['二十八号下午两点 复诊', '复诊', '12-28', '14:00'],
]));
test('a date in the past means next year', () => { assert.equal(read('3月1日 体检', NOW).day, '2027-03-01'); assert.equal(read('2月30日 体检', NOW).day, undefined); });
test('hours', () => all([
  ['上午九点 站会', '站会', undefined, '09:00'], ['早上7点半 跑步', '跑步', undefined, '07:30'], ['中午十二点 吃饭', '吃饭', undefined, '12:00'], ['中午一点 午睡', '午睡', undefined, '13:00'], ['下午2点45 复诊', '复诊', undefined, '14:45'], ['下午两点四十五分 复诊', '复诊', undefined, '14:45'],
  ['傍晚六点一刻 接孩子', '接孩子', undefined, '18:15'], ['下午三点三刻 茶', '茶', undefined, '15:45'], ['下午三点零五 茶', '茶', undefined, '15:05'], ['下午三点十分 茶', '茶', undefined, '15:10'], ['晚上十点整 关灯', '关灯', undefined, '22:00'], ['晚8点 跑步', '跑步', undefined, '20:00'], ['20:15 跑步', '跑步', undefined, '20:15'], ['下午３：３０ 茶', '茶', undefined, '15:30'], ['15点 茶', '茶', undefined, '15:00'], ['3点钟 茶', '茶', undefined, '15:00'],
]));
test('an hour alone is the next one that makes sense', () => {
  assert.equal(read('三点 开会', NOW).time, '15:00'); assert.equal(read('3:30 开会', NOW).time, '15:30'); assert.equal(read('03:30 赶飞机', NOW).time, '03:30');
  assert.equal(read('十一点 开会', NOW).time, '11:00'); assert.equal(read('八点 跑步', NOW).time, '20:00', 'eight has passed at ten'); assert.equal(read('八点 跑步', at(7)).time, '08:00'); assert.equal(read('八点 跑步', at(21)).time, '08:00', 'both have passed: as it was said');
  assert.equal(read('明天八点 跑步', NOW).time, '08:00', 'tomorrow nothing has passed'); assert.equal(read('八点 跑步', NOW, '2026-12-25').time, '08:00', 'nor on another day of the sheet');
});
test('tonight and tomorrow morning', () => all([
  ['今晚八点 看电影', '看电影', '12-23', '20:00'], ['今晚看电影', '晚上看电影', '12-23'], ['明早七点 赶车', '赶车', '12-24', '07:00'], ['明早跑步', '早上跑步', '12-24'], ['明晚 看电影 2段', '晚上 看电影', '12-24', undefined, 2], ['明天晚上看电影', '晚上看电影', '12-24'],
]));
test('a night ends at four', () => {
  assert.deepEqual(said('晚上十二点 睡觉'), ['睡觉', undefined, '00:00', undefined]); assert.deepEqual(said('夜里两点 看球'), ['看球', undefined, '02:00', undefined]);
  assert.deepEqual(said('明天凌晨一点 看球'), ['看球', '12-23', '01:00', undefined], 'it is still tonight'); assert.deepEqual(said('明天凌晨五点 出发'), ['出发', '12-24', '05:00', undefined]);
  assert.equal(read('明天 交稿', at(1, 30, 24)).day, '2026-12-24', 'half past one at night belongs to the 23rd');
});
test('rounds', () => all([
  ['背单词 3段', '背单词', undefined, undefined, 3], ['背单词 两段', '背单词', undefined, undefined, 2], ['写论文 4个番茄', '写论文', undefined, undefined, 4], ['写论文 四个番茄钟', '写论文', undefined, undefined, 4], ['写论文 2轮', '写论文', undefined, undefined, 2], ['2段 背单词', '背单词', undefined, undefined, 2],
  ['背单词 10段', '背单词 10段'], ['背单词 0段', '背单词 0段'],
]));
test('at the end as well, in any order', () => all([
  ['交报告 明天下午三点 2段', '交报告', '12-24', '15:00', 2], ['交报告 2段 明天', '交报告', '12-24', undefined, 2], ['组会 周五 14:30', '组会', '12-25', '14:30'], ['交报告，明天，三点', '交报告', '12-24', '15:00'], ['看电影 今晚8点', '看电影', '12-23', '20:00'], ['  买 牛奶  ', '买 牛奶'],
]));
test('what could mean something else stays in the title', () => all([
  ['周五前交报告', '周五前交报告'], ['明天的会', '明天的会'], ['交报告 周五前', '交报告 周五前'], ['准备周五的汇报', '准备周五的汇报'], ['周一到周五 晨跑', '周一到周五 晨跑'], ['周一和周三 健身', '周一和周三 健身'], ['周日常整理', '周日常整理'], ['周报', '周报'],
  ['三点前交表', '三点前交表'], ['三点意见发给他', '三点意见发给他'], ['一点小事', '一点小事'], ['下午三点的会', '下午三点的会'], ['14:30-16:00 组会', '14:30-16:00 组会'], ['3点到5点 开会', '3点到5点 开会'],
  ['第二段 重写', '第二段 重写'], ['重写 第2段', '重写 第2段'], ['读前两段', '读前两段'], ['背单词2段', '背单词2段'], ['买3个番茄', '买3个番茄'], ['买菜 3个番茄', '买菜 3个番茄'], ['25点 什么', '25点 什么'], ['3号楼送文件', '3号楼送文件'], ['下周 整理', '下周 整理'], ['下午 开会', '下午 开会'], ['晚上跑步', '晚上跑步'],
]));
test('people and numbers after the hour', () => all([['三点一起吃饭', '一起吃饭', undefined, '15:00'], ['下午三点十个人开会', '十个人开会', undefined, '15:00'], ['明天和小李吃饭', '和小李吃饭', '12-24'], ['明天到公司拿快递', '到公司拿快递', '12-24'], ['明天开始跑步', '开始跑步', '12-24'], ['早上七点起床', '起床', undefined, '07:00'], ['下午三点到公司', '到公司', undefined, '15:00']]));
test('only a time so far: nothing to write down yet', () => { assert.deepEqual(said('明天下午三点'), ['', '12-24', '15:00', undefined]); assert.deepEqual(said('周五 '), ['', '12-25', undefined, undefined]); assert.deepEqual(said(''), ['', undefined, undefined, undefined]); assert.deepEqual(said('2段'), ['', undefined, undefined, 2]); });
test('only the first day and the first hour count', () => all([['明天 后天的票', '后天的票', '12-24'], ['明天三点 四点再确认', '四点再确认', '12-24', '15:00']]));
test('typing never throws', () => { const s = '明天下午三点二十 交，报告 2段 周五 14:30 x'; for (let i = 0; i <= s.length; i++) for (let j = i; j <= s.length; j++) { const r = read(s.slice(i, j), NOW); assert.ok(!r.time || /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)); } });
test('numbers', () => { assert.deepEqual(['12', '十', '十二', '二十', '二十三', '两', '零五', '〇', '一二', '十十'].map(number), [12, 10, 12, 20, 23, 2, 5, 0, null, null]); });

test('written out and read again it is the same', () => {
  assert.deepEqual(write({ title: '交报告', time: '15:00', want: 2 }, NOW), { text: '15:00 交报告 2段', whole: true }); assert.deepEqual(write({ title: '组会', time: '09:05' }, NOW), { text: '09:05 组会', whole: true });
  assert.deepEqual(write({ title: '后天的票' }, NOW), { text: '后天的票', whole: true }); assert.deepEqual(write({ title: '后天出发', want: 1 }, NOW), { text: '后天出发', whole: false }, 'the title sounds like a date');
});
test('days by name', () => { const w = (d: string) => dayWord(`2026-${d}`, '2026-12-23'); assert.deepEqual(['12-21', '12-22', '12-23', '12-24', '12-25', '12-26', '12-27', '12-28', '12-20'].map(w), ['12 月 21 日', '昨天', '今天', '明天', '周五', '周六', '周日', '下周一', '12 月 20 日']); assert.equal(dayWord('2027-01-03', '2026-12-23'), '下周日'); assert.equal(dayWord('2027-01-04', '2026-12-23'), '1 月 4 日'); });
