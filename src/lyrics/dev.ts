// Development only. `dev.lyrics.demo('ja', 12.3)` puts made-up lyrics on the page at that second; a third argument lets the clock run.
import type { LyricCandidate, RawLyrics } from '../shared/types.ts';
import { bridge } from '../bridge/index.ts';
import { fakeClock } from './clock.ts';
import { parseLyrics } from './parse.ts';
import { lyrics, type LyricsState } from './state.ts';

/** Even word times for a list of `start|text` rows. Words are split at `/`, or per character. */
function qrc(rows: string[], per = 300): string {
  return rows.map((r) => { const [at, text, pace] = r.split('|'), start = Math.round(+at * 1000), step = pace ? +pace * 1000 : per; const w = text.includes('/') ? text.split('/') : /[a-z]/i.test(text) ? text.match(/\S+\s*/g)! : [...text]; let t = start; const body = w.map((x) => { const len = Math.round(x.endsWith('~') ? 1700 : step * (/[a-z]{6}/i.test(x) ? 1.5 : 1)), s = `${x.replace('~', '')}(${t},${len})`; t += len; return s; }).join(''); return `[${start},${t - start}]${body}`; }).join('\n');
}
const lrc = (rows: string[]) => rows.map((r) => { const [at, text] = r.split('|'); return `[${String(Math.floor(+at / 60)).padStart(2, '0')}:${(+at % 60).toFixed(2).padStart(5, '0')}]${text}`; }).join('\n');

const ZH = ['0|慢慢走回家 - 陈小满', '1|词：陈小满', '2|曲：陈小满', '3|编曲：小屋乐队', '9.2|巷口的灯还亮着', '12.4|我把围巾又绕了一圈', '16|风从河那边吹过来 带着一点点甜', '20.6|是谁家在煮今年最后一锅桂花糖~', '25.8|慢慢走 慢慢走回家', '29.2|不赶末班车 也不接电话', '32.8|影子跟在我后头', '35.6|像一只不肯睡的猫', '39|慢慢走 慢慢走回家~', '43.4|把今天的事 一件一件放下', '58|楼上有人在练琴', '61.2|同一个小节 弹错了好多遍', '65|我站在楼下听着', '68|忽然觉得 错也很好听', '72|慢慢走 慢慢走回家', '75.4|钥匙在口袋里 轻轻地响~'];
const EN = ['1|There is a kettle on the stove and a letter on the table', '5.6|I have been meaning to answer since the middle of September', '10.6|Snow keeps rewriting the names on the mailboxes', '14.6|Stay~', '17|Stay a little longer than the light allows', '20.6|We could sit here counting every window that goes dark across the valley until morning', '27|Nobody is waiting', '29|Nobody is keeping score', '31.4|Extraordinarily quiet, unbelievably slow', '35.4|And I am finally warm'];
const EN_ZH = ['1|炉子上有水壶 桌上有一封信', '5.6|九月中旬起 我就一直想着要回', '10.6|雪不停改写着信箱上的名字', '14.6|留下来', '17|比天光允许的 再久一点点', '20.6|我们可以坐在这里 数山谷对面一扇一扇暗下去的窗 直到天亮', '27|没有人在等', '29|也没有人计较', '31.4|出奇地安静 慢得难以置信', '35.4|我终于暖和过来了'];
const JA = ['1|窓/の/外/は/まだ/雨', '4.4|君/が/くれ/た/マフラー/を/巻/い/て', '8.6|「お/や/す/み」/と/言/え/ない/まま', '12.8|夜/行/列/車/が/遠/く/で/鳴/っ/た~', '18|ずっ/と/こ/こ/に/い/る/よ 灯/り/を/消/さ/ず/に', '23|雪/に/な/る/前/に 帰/っ/て/お/い/で'];
const JA_RO = ['1|mado /no /soto /wa /mada /ame', '4.4|kimi /ga /kureta /mafuraa /wo /maite', '8.6|oyasumi /to /ienai /mama', '12.8|yakou /ressha /ga /tooku /de /natta', '18|zutto /koko /ni /iru yo /akari /wo /kesazu ni', '23|yuki /ni /naru /mae ni /kaette /oide'], JA_ZH = ['1|窗外还在下雨', '4.4|围上你给我的那条围巾', '8.6|一句晚安始终没能说出口', '12.8|夜行列车在远处响了一声', '18|我会一直在这里 不把灯关掉', '23|趁还没变成雪 快回来吧'];
const span = (s: number, words: string[], step = .34) => words.map((w, i) => `<span begin="${(s + i * step).toFixed(3)}" end="${(s + (i + 1) * step).toFixed(3)}">${w.trimEnd()}</span>${w.endsWith(' ') ? ' ' : ''}`).join('');
const DUET = `<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata"><head><metadata><ttm:agent type="person" xml:id="v1"/><ttm:agent type="person" xml:id="v2"/></metadata></head><body><div>
<p begin="1" end="3.4" ttm:agent="v1">${span(1, [...'你那边现在几点'])}<span ttm:role="x-translation" xml:lang="zh-CN">What time is it over there</span></p>
<p begin="3.8" end="6.8" ttm:agent="v2">${span(3.8, [...'比你晚七个小时'])}<span ttm:role="x-bg">${span(5.4, ['(七个', '小时)'], .6)}</span><span ttm:role="x-translation" xml:lang="zh-CN">Seven hours behind you</span></p>
<p begin="7" end="10" ttm:agent="v1">${span(7, [...'那我把月亮先用着'])}</p>
<p begin="9.2" end="12.6" ttm:agent="v2">${span(9.2, [...'用完记得留一半给我'])}<span ttm:role="x-bg">${span(11.4, ['(留一半', '给我)'], .6)}</span></p>
<p begin="13" end="16" ttm:agent="v1">${span(13, [...'好'])}</p><p begin="16.4" end="20" ttm:agent="v2">${span(16.4, [...'好'])}</p>
<p begin="21" end="24" ttm:agent="v1">${span(21, [...'晚安和早安 一起说'])}</p></div></body></tt>`;
const LONG = Array.from({ length: 120 }, (_, i) => `${(1 + i * 2.6).toFixed(1)}|${['雪落在屋檐上', '炉火轻轻地响着', '我把这一页读了又读', '你在隔壁房间哼着歌 哼得不太准', '窗上的雾气被谁画了一颗星', '夜还长 水刚烧开'][i % 6]}`);

const SETS: Record<string, RawLyrics> = {
  zh: { format: 'qrc', text: qrc(ZH), from: 'QQ 音乐' }, line: { format: 'lrc', text: lrc(ZH.map((r) => r.replace(/[~/]/g, ''))), from: '同名文件' },
  en: { format: 'qrc', text: qrc(EN, 330), translation: lrc(EN_ZH), from: '网易云' }, ja: { format: 'qrc', text: qrc(JA, 330), roman: qrc(JA_RO, 330), translation: lrc(JA_ZH), from: 'QQ 音乐' },
  duet: { format: 'ttml', text: DUET, from: 'AMLL' }, long: { format: 'qrc', text: qrc(LONG, 220), translation: lrc(LONG.map((r) => `${r.split('|')[0]}|a small translation under every line`)), from: 'LRCLIB' },
  plain: { format: 'plain', text: `作词：陈小满\n作曲：陈小满\n\n${ZH.slice(4).map((r, i) => r.split('|')[1].replace('~', '') + (i % 4 === 3 ? '\n' : '')).join('\n')}`, from: '内嵌' },
};

export function demo(name: string, at = 0, run = false, patch: Partial<LyricsState> = {}): string {
  fakeClock(at, run);
  if (!SETS[name]) { lyrics.set({ trackId: 'dev', status: name as LyricsState['status'], data: null, failed: false, ...patch }); return name; }
  const p = parseLyrics(SETS[name], { duration: 330 }); if (!p || p === 'instrumental') return String(p);
  lyrics.set({ trackId: 'dev', status: 'ok', data: p, offset: 0, failed: false, ...patch }); return `${name}: ${p.kind}, ${p.lines.length} lines`;
}
/** Pretend search results for the dialog. `mode`: some, none, slow, fail. */
export function demoSearch(mode: 'some' | 'none' | 'slow' | 'fail' = 'some'): void {
  bridge.music.lyricCandidates = async (t) => {
    if (mode === 'slow') await new Promise((r) => setTimeout(r, 60000)); if (mode === 'fail') throw new Error('offline'); if (mode === 'none') return [];
    const d = t.duration ?? 200, c = (key: string, title: string, artist: string, duration: number, from: string): LyricCandidate => ({ ...SETS[key], title, artist, duration, from });
    return [c('zh', t.title, t.artists[0], d, 'QQ 音乐'), c('line', t.title, t.artists[0], d + 1, '网易云'), c('long', `${t.title}（深夜现场，第二次返场的完整版本，带观众合唱）`, `${t.artists[0]} / 小屋乐队 / 林间放映室`, d + 64, 'QQ 音乐'), c('en', t.title, 'Elena Marsh', d + 3, 'LRCLIB'), c('plain', t.title, t.artists[0], d - 4, 'LRCLIB'), { format: 'instrumental', text: '', title: `${t.title} (Instrumental)`, artist: t.artists[0], duration: d, from: 'LRCLIB' }];
  };
}
