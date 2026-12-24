// Understands one line the way it is said: "明天下午三点 交报告 2段". Pure. Only words at the beginning or the end count, and
// whatever could mean something else stays in the title.
import { addDays, dayOf } from '../days/model.ts';

export interface Said { title: string; /** YYYY-MM-DD */ day?: string; /** HH:MM, up to 03:59 for the end of a night */ time?: string; /** Rounds of focus. */ want?: number }

const N = '(?:\\d{1,2}|[零〇一二两三四五六七八九十]{1,3})', END = '(?=$|[\\s,，、;；。])', GAP = /[\s,，、;；。]+/y;
const at = (source: string) => new RegExp(source, 'y');
/** What makes a word at the beginning part of a longer phrase, so that it is no date and no time: 周五前交, 三点意见. */
const NOT_DAY = at('的|前|之前|以前|之后|以后|后(?!院)|起(?!床|身|飞|来)|常'), NOT_TIME = at(`的|点|儿|多|左右|前|之前|以前|后|之后|以后|之间|以上|以下|起(?!床|身|飞|来)|(?:到|至)\\s*${N}|[-~—–～、]|建议|意见|要求|要点|说明|理由|原因|注意`);
const NEAR = at('大后天|后天|明天|明日|今天|今日|今(?=[早晚])|明(?=[早晚])'), WEEK = at('(下{0,2}|这|本)个?(?:周|星期|礼拜)([一二三四五六日天])'), DATE = at(`(${N})月(${N})[日号]`), DAY = at(`(${N})号(?=$|[\\s,，]|凌晨|清晨|早|上午|中午|午后|下午|傍晚|晚|${N}[点:])`);
const PART = '(凌晨|清晨|早晨|早上|上午|中午|午后|下午|傍晚|晚上|夜里|夜晚|早|晚)?\\s*';
const DIGITAL = at(`${PART}(\\d{1,2}):([0-5]\\d)(?!\\d)`), SPOKEN = at(`${PART}(${N})\\s*[点點](?:(半)|([一三])刻|[整钟]|(\\d\\d|\\d(?=分)|[零〇][一二三四五六七八九]|[二三四五]?十[一二三四五六七八九]?|[一二三四五六七八九](?=分))(?![个人点段次份页章篇件天])分?)?`);
const ROUNDS = at(`(${N})\\s*(段|轮|个?番茄钟?)${END}`), KITCHEN = /[买炒吃切洗菜]/; // 买菜 3个番茄
const LINK = at('(?:和|与|跟|或者?|还是|到|至|、|-|~|—|–|～)\\s*');

/** 12, 十二, 二十三, 零五 → a number. */
export function number(s: string): number | null {
  if (/^\d+$/.test(s)) return Number(s);
  const one = (c: string) => '零一二三四五六七八九'.indexOf(c === '〇' ? '零' : c === '两' ? '二' : c), m = /^([^十]*)(十?)([^十]*)$/.exec(s); if (!m) return null;
  const [, a, ten, b] = m; if (!ten) { const d = [...a].map(one); return d.length === 1 ? d[0] : d.length === 2 && d[0] === 0 ? d[1] : null; }
  if (a.length > 1 || b.length > 1) return null; return (a ? one(a) : 1) * 10 + (b ? one(b) : 0);
}
const two = (n: number) => String(n).padStart(2, '0');
const weekday = (key: string) => (new Date(`${key}T12:00`).getDay() + 6) % 7;
const real = (y: number, m: number, d: number) => { const t = new Date(y, m - 1, d, 12); return t.getMonth() === m - 1 && t.getDate() === d ? `${y}-${two(m)}-${two(d)}` : null; };

interface Clock { h: number; m: number; part: string; plain: boolean }
interface Token { to: number; day?: string; clock?: Clock; want?: number; /** 今晚, 明早: the second half belongs to the hour, or to the title when there is none. */ half?: boolean }
const run = (re: RegExp, s: string, i: number) => { re.lastIndex = i; return re.exec(s); };

function dayToken(s: string, i: number, today: string): Token | null {
  let m = run(NEAR, s, i), day: string | null = null, half = false;
  if (m) { day = addDays(today, { 今: 0, 明: 1, 后: 2, 大: 3 }[m[0][0]]!); half = m[0].length === 1; }
  else if ((m = run(WEEK, s, i))) { const here = weekday(today), want = '一二三四五六日天'.indexOf(m[2]) % 7 + (m[2] === '天' ? 6 : 0), n = m[1].startsWith('下') ? m[1].length * 7 : 0; const d = want - here + n; if (!n && d < 0) { if (m[1]) return null; day = addDays(today, d + 7); } else day = addDays(today, d); }
  else if ((m = run(DATE, s, i))) { const y = Number(today.slice(0, 4)), mo = number(m[1]), d = number(m[2]); if (mo && d) { day = real(y, mo, d); if (!day || day < today) day = real(y + 1, mo, d); } }
  else if ((m = run(DAY, s, i))) { const [y, mo] = today.split('-').map(Number), d = number(m[1]); if (d) for (let n = 0; n < 3 && !day; n++) { const k = real(mo + n > 12 ? y + 1 : y, (mo + n - 1) % 12 + 1, d); if (k && k >= today) day = k; } }
  if (!m || !day) return null; const to = i + m[0].length; if (run(NOT_DAY, s, to)) return null;
  const link = run(LINK, s, to); if (link && (run(NEAR, s, to + link[0].length) || run(WEEK, s, to + link[0].length) || run(DATE, s, to + link[0].length))) return null; // 周一到周五: more than one day
  return { to, day, half };
}
function clockToken(s: string, i: number, led: boolean): Token | null {
  let m = run(DIGITAL, s, i), c: Clock;
  if (m) c = { h: Number(m[2]), m: Number(m[3]), part: m[1] ?? '', plain: m[2].length === 2 };
  else { m = run(SPOKEN, s, i); if (!m) return null; const h = number(m[2]), min = m[3] ? 30 : m[4] ? (m[4] === '三' ? 45 : 15) : m[5] ? number(m[5]) : 0; if (h == null || min == null) return null; c = { h, m: min, part: m[1] ?? '', plain: false };
    if (/^[一1]$/.test(m[2]) && !c.part && !led && !m[3] && !m[4] && !m[5] && !run(at(END), s, i + m[0].length)) return null; } // 一点小事
  const to = i + m[0].length; if (c.h > 24 || c.m > 59 || (c.h === 24 && c.m) || run(NOT_TIME, s, to)) return null; return { to, clock: c };
}
function roundsToken(s: string, i: number): Token | null { const m = run(ROUNDS, s, i); if (!m) return null; const n = number(m[1]); return n && n >= 1 && n <= 8 && !(m[2].includes('番茄') && KITCHEN.test(s)) ? { to: i + m[0].length, want: n } : null; }

/** The hour that is meant. Without 上午 or 下午, one to six is the afternoon, and what has passed today is the evening. */
function hour(c: Clock, today: boolean, now: number): string {
  let { h } = c; const p = c.part, late = /晚|夜/.test(p);
  if (h === 24 || (h === 12 && p === '凌晨')) h = 0; else if (p === '凌晨') { /* as it is */ }
  else if (late) { if (h === 12) h = 0; else if (h >= 4 && h < 12) h += 12; }
  else if (/下|傍/.test(p) || ((p === '中午' || p === '午后') && h < 5)) { if (h < 12) h += 12; }
  else if (!p && !c.plain && h > 0 && h < 12) { if (h < 7 || (today && h * 60 + c.m <= now && (h + 12) * 60 + c.m > now)) h += 12; }
  return `${two(h)}:${two(c.m)}`;
}

/** `shown` is the day on the sheet: the time alone is meant for it. */
export function read(text: string, now = Date.now(), shown?: string): Said {
  const s = text.replace(/[０-９：]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)), today = dayOf(now), got: { day?: string; clock?: Clock; want?: number } = {}; let from = 0, to = s.length, half = false;
  const next = (i: number, last: boolean): Token | null => {
    const d = got.day == null ? dayToken(s, i, today) : null; if (d) return d;
    const c = !got.clock ? clockToken(s, i, last) : null; if (c) return c;
    return got.want == null ? roundsToken(s, i) : null;
  };
  const take = (t: Token) => { if (t.day) { got.day = t.day; half = Boolean(t.half); } if (t.clock) { got.clock = t.clock; half = false; } if (t.want) got.want = t.want; };
  const skip = (i: number) => { const m = run(GAP, s, i); return m ? i + m[0].length : i; };
  // from the front, one after another
  for (from = skip(0); from < to;) { const t = next(from, got.day != null); if (!t) break; take(t); from = skip(t.to); }
  const early = half; half = false;
  // from the back, whole words between spaces
  for (;;) {
    while (to > from && /[\s,，、;；。]/.test(s[to - 1])) to--;
    let i = to; while (i > from && !/[\s,，、;；。]/.test(s[i - 1])) i--; if (i <= from || i === to) break;
    const before = { ...got }; let j = i, ok = true; while (j < to) { const t = next(j, got.day != null || j > i); if (!t || t.to > to) { ok = false; break; } take(t); j = t.to; } if (!ok) { got.day = before.day; got.clock = before.clock; got.want = before.want; half = false; break; } to = i;
  }
  const rest = text.slice(from, to).trim(), title = early ? rest.replace(/^早上?/, '早上').replace(/^晚上?/, '晚上') : rest, out: Said = { title };
  if (got.clock) { const d = new Date(now), c = got.clock; out.time = hour(c, (got.day ?? shown ?? today) === today, d.getHours() * 60 + d.getMinutes()); if (c.part === '凌晨' && got.day && out.time < '04:00') got.day = addDays(got.day, -1); } // the small hours still belong to the evening before
  if (got.day) out.day = got.day; if (got.want) out.want = got.want; return out;
}
/** An item as one would write it. Reading it gives the same item back, unless its title sounds like a date itself: then only the title. */
export function write(i: { title: string; time?: string; want?: number }, now = Date.now()): { text: string; whole: boolean } {
  const text = [i.time, i.title, i.want && `${i.want}段`].filter(Boolean).join(' '), r = read(text, now); return r.title === i.title && r.time === i.time && r.want === i.want && !r.day ? { text, whole: true } : { text: i.title, whole: false };
}

/** 昨天, 今天, 明天, 周五, 下周二, 1 月 8 日 */
export function dayWord(key: string, today: string): string {
  const n = Math.round((Date.parse(`${key}T12:00Z`) - Date.parse(`${today}T12:00Z`)) / 864e5), near = { '-1': '昨天', 0: '今天', 1: '明天' }[n]; if (near) return near;
  const w = '一二三四五六日'[weekday(key)], left = 6 - weekday(today); if (n > 0 && n <= left) return `周${w}`; if (n > 0 && n <= left + 7) return `下周${w}`;
  const [, m, d] = key.split('-').map(Number); return `${m} 月 ${d} 日`;
}
