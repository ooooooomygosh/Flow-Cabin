// Development only (?mock): a made-up sheet, kept in memory and never written.
// ?plan=none, one, many, done. Without it an ordinary Wednesday, with two things left from yesterday.
import { addDays, dayOf } from '../days/model.ts';
import type { Item } from './model.ts';

export function pretend(kind: string | null, now = Date.now()): Item[] {
  const t = dayOf(now), on = (n: number, title: string, p: Partial<Item> = {}): Item => ({ id: `mock-${n} ${title}`, title, day: addDays(t, n), did: 0, ...p });
  const days = [on(1, '给房东回信'), on(1, '取快递', { time: '18:30' }), on(2, '改简历', { want: 2 }), on(4, '体检', { time: '08:30' }), on(5, '准备下周的汇报', { want: 4 }), on(-2, '背单词', { want: 2, did: 2, doneAt: now })];
  if (kind === 'none') return []; if (kind === 'one') return [on(0, '买咖啡豆')];
  if (kind === 'done') return [...days, on(0, '写论文第三章', { want: 3, did: 3, doneAt: now }), on(0, '组会', { time: '14:30', doneAt: now }), on(0, '买咖啡豆', { doneAt: now })];
  const usual = [on(-1, '整理照片', { want: 1 }), on(-1, '还书'), on(0, '背单词', { want: 1, did: 1, doneAt: now }), on(0, '写论文第三章', { want: 4, did: 2 }), on(0, '组会', { time: '14:30' }), on(0, '买咖啡豆'), on(0, '读《看不见的城市》', { time: '21:00', want: 1 })];
  if (kind !== 'many') return [...days, ...usual];
  return [...days, ...usual, on(0, '准备周五的汇报：第二版方案和上次会议里没说清楚的三个问题，还有王老师提到的那篇论文', { time: '16:00', want: 8, did: 3 }), on(0, '高数习题 7.2 到 7.4', { want: 6, did: 1 }), on(0, '画分镜', { want: 2, did: 4 }), on(0, '给妈妈打电话', { time: '20:00' }), on(0, '洗衣服'), on(0, '把阳台的花搬进来'), on(0, 'Letters Unsent 听写', { want: 1 })];
}
