// The railway: another line every day. All of them leave from the cabin's own little platform.
// A timetable is a timetable: a line has the same stations at the same minutes every time it comes round.
import { dayOf } from '../../days/model.ts';

export const HOME = '小屋';
/** The journeys on offer: minutes, and which station lies there on every line. */
export const TRIPS: readonly [minutes: number, station: number][] = [[25, 3], [50, 6], [90, 11]];

export interface Line { id: string; name: string; /** stops[0] is the cabin. */ stops: readonly string[]; /** Minutes from the cabin, whole ones. */ at: readonly number[] }

const TABLE: [id: string, name: string, stops: string][] = [
  ['cape', '海角线', '旧书街 桥头 白桦 松间 雪桥 湖心 渔村 盐田 风车 海角 灯塔'],
  ['ridge', '雪岭线', '邮局 石桥 苹果园 水车 林场 雪见 鹿回头 风口 冰川 云上 天文台'],
  ['river', '南渡线', '钟楼 柳岸 磨坊 芦花 月桥 竹里 茶山 雨巷 荷塘 长堤 南渡'],
  ['north', '北原线', '面包房 木桥 牧场 草垛 石滩 温泉 冷杉 冰湖 鹿林 白夜 极光'],
  ['shore', '湖岸线', '画室 槐树下 湖滨 苇荡 鹤洲 月湾 小岛 钓台 晚钟 浅滩 星湾'],
  ['camellia', '山茶线', '花市 石阶 茶亭 云脚 半山 听雨 竹海 古寺 松风 山茶 观云'],
  ['harbour', '旧港线', '唱片街 天桥 旧港 仓库 栈桥 鸥滩 贝壳湾 海雾 船坞 礁石 鲸湾'],
  ['orchard', '果园线', '剧场 银杏道 果园 梨树下 蜂房 萤火 麦田 谷仓 山坡 星野 日出'],
  ['wall', '古城线', '裁缝街 城门 灯市 驿站 沙柳 月泉 石窟 胡杨 长风 雁落 落日'],
  ['valley', '溪谷线', '小学 枫桥 溪口 苔石 深谷 瀑布 杜鹃 雾里 山脊 天池 云海'],
  ['far', '远雪线', '陶器街 白杨 木屋 雪原 狐狸坡 初雪 冰窗 驯鹿 雪松 长夜 北极星'],
];

/** Small and seeded: the same numbers on every machine. */
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** `n` stretches of six to eleven minutes that add up to `sum`. */
function split(sum: number, n: number, r: () => number): number[] { const out: number[] = []; for (let left = n; left > 0; left--) { const lo = Math.max(6, sum - 11 * (left - 1)), hi = Math.min(11, sum - 6 * (left - 1)), v = lo + Math.floor(r() * (hi - lo + 1)); out.push(v); sum -= v; } return out; }

export const LINES: readonly Line[] = TABLE.map(([id, name, stops], i) => {
  const r = dice(i * 101 + 7), at = [0]; let from = 0, station = 0; for (const [to, last] of TRIPS) { for (const g of split(to - from, last - station, r)) at.push(at.at(-1)! + g); from = to; station = last; }
  return { id, name, stops: [HOME, ...stops.split(' ')], at };
});
export const lineOf = (id: unknown): Line => LINES.find((l) => l.id === id) ?? LINES[0];
/** The line that runs on this day, which begins at four in the morning as everywhere in the cabin. Two days in a row are never the same. */
export function lineOn(t: number | Date = Date.now()): Line { const n = Math.round(Date.parse(dayOf(Number(t))) / 864e5); return LINES[((n % LINES.length) + LINES.length) % LINES.length] ?? LINES[0]; }
