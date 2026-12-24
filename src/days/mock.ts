// Development only (?mock): a year of made-up days, kept in memory and never written.
// ?mock&days=none starts on the first day, ?mock&days=first has a little of today.
import { tintOf } from '../lib/tint.ts';
import { addDays, bounds, dayOf, emptyMonth, monthOf, putFocus, putPlay, seeded, type MonthDoc } from './model.ts';
import { pretendDays } from './state.ts';

const NOTES = ['写论文第三章', '背单词', '改简历', '读《看不见的城市》', '整理照片', '高数习题 7.2 到 7.4', '给房东回信', '画分镜', '', '准备周五的汇报：第二版方案和上次会议里没说清楚的三个问题'];
export async function pretendYear(kind: string | null, now = Date.now()): Promise<void> {
  if (kind === 'none') return pretendDays({});
  const { albums } = await import('../dev/mock.ts'), paint = await Promise.all(albums.map(async (a) => (await tintOf(a.cover)).paint)), months: Record<string, MonthDoc> = {}, today = dayOf(now);
  for (let n = kind === 'first' ? 0 : 420; n >= 0; n--) {
    const key = addDays(today, -n), r = seeded(`day ${key}`), [start, end] = bounds(key), last = n ? end - 6e5 : now - 24e4, month = monthOf(key); let doc = months[month] ?? emptyMonth();
    const week = new Date(start).getDay(), free = week === 0 || week === 6; r(); r();
    if (n && r() < (free ? .16 : .1)) { months[month] = doc; continue; }
    const blocks: [number, number][] = kind === 'first' ? [[Math.max(4, (now - start) / 36e5 + 4 - 1.2), .8]] : [];
    if (kind !== 'first') { if (r() < .45) blocks.push([7.5 + r() * 1.2, .3 + r() * .7]); if (r() < .7) blocks.push([9.5 + r(), .8 + r() * 2]); if (r() < .75) blocks.push([14 + r() * 1.5, .7 + r() * 2.4]); if (r() < .8) blocks.push([20 + r() * 1.6, .8 + r() * 2.6]); if (r() < .22) blocks.push([24.4 + r(), .5 + r() * 1.6]); }
    for (const [hour, len] of blocks) {
      let t = start + (hour - 4) * 36e5; const stop = Math.min(last, t + len * 36e5);
      if (!free || r() < .4) for (let f = t + r() * 6e5; f + 9e5 < stop && r() < .9;) { const plan = [1500, 1500, 3000, 2700][Math.floor(r() * 4)], done = r() < .82, sec = Math.min((stop - f) / 1000, done ? plan + (r() < .3 ? r() * 700 : 0) : plan * r()); doc = putFocus(doc, { at: f, sec: Math.round(sec), note: NOTES[Math.floor(r() ** 1.4 * NOTES.length)], planned: plan, finished: sec >= plan }); f += sec * 1000 + 3e5 + r() * 6e5; }
      while (t < stop) { const a = Math.floor(r() ** 1.5 * albums.length), alb = albums[(a + Number(key.slice(5, 7)) * 5) % albums.length], ti = albums.indexOf(alb), from = Math.floor(r() * 3); for (let i = from; i < alb.tracks!.length && t < stop; i++) { const sec = 150 + r() * 170; if (t + sec * 1000 > last) { t = stop; break; } doc = putPlay(doc, Math.round(t), r() < .06 ? sec * .3 : sec, alb.tracks![i], paint[ti]); t += sec * 1000 + 900; if (r() < .07) break; } }
    }
    months[month] = doc;
  }
  pretendDays(months);
}
