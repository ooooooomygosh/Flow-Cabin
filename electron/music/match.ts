// Is this the same recording? "Song (2011 Remaster)", "Song - Live at …", "Song (feat. X)" and full-width
// punctuation describe a title loosely; a live, instrumental or other-language version, another singer or
// another length does not count. Weights come from version 3 of the cabin.
export interface Wanted { title: string; artist: string; album?: string; duration?: number }
export interface Found extends Wanted { synced?: boolean }

const NOTES = /\b(remaster(?:ed)?|\d{4}\s*remaster|mono|stereo|single|radio|edit|version|deluxe|bonus|explicit|clean|original mix|album version|featuring)\b|重制|混音版?|单曲版|专辑版/gi;
/** Words that make it a different recording. Both sides must agree on every one. */
const DISTINCT: [string, RegExp][] = [
  ['live', /\b(live|concert)\b|现场|演唱会/i],
  ['instrumental', /\b(instrumental|karaoke|off vocal|inst\.?)\b|伴奏|纯音乐/i],
  ['acoustic', /\b(acoustic|unplugged)\b|不插电/i],
  ['remix', /\b(remix|rmx)\b/i],
  ['cover', /\bcover\b|翻唱|翻自/i],
  ['dj', /\bdj\b|dj版/i],
  ['speed', /\b(sped up|slowed|nightcore)\b|加速版|减速版|降调|升调/i],
  ['piano', /\bpiano (ver|version|solo)\b|钢琴版/i],
  ['demo', /\bdemo\b/i],
  ['cantonese', /粤语|\bcantonese\b/i],
  ['mandarin', /国语|\bmandarin\b/i],
  ['english', /英文版|英语版|\benglish ver/i],
  ['japanese', /日文版|日语版|\bjapanese ver/i],
];

// Enough traditional characters to recognise names on discs from Taiwan and Hong Kong.
const TRAD = '倫傑張學陳鄧麗劉葉鄭羅蘇孫齊韓趙楊黃吳許馮蔣謝鍾鐘譚關蕭賈馬龍鳳飛雲風愛戀戲夢淚願聽說話語詩詞聲響樂團隊輝華興榮國東長門開閉間問聞過還這裡裏邊個們來時後從頭髮發現見覺觀親難離別歡無與為誰對錯總終於經結給絕繼續線紅綠藍銀鐵錢鏡鎖靜順須預領顏顧題額類飄飯館驚驗體魚鳥鳴麥點燈爐燒熱煙營獨獄獻環瑪瑋畫當療癡皺盜盡監眾睜礙禮禍種稱穩窮竊筆節範築簡糧紀約紙級細組絲維綻編緣縫織職聯聖腦臉舊艱莊萬蓋處虛號蟲術衛裝補複規視設訴診試誠談請諒論諾謊謎證識譜變讓讚貝負貧貴買費賀資賓賞賣質賭贈贏軌軟輕載輪輸轉迴遊運達違遙遞遠適選遺鄉醫釋針鈴鋼錄鍵鏈閃閒陰陣陽際隨險隱雙雜雞電霧靈韻頁頂項頻顆飲餘騎騙騷鬥鬧魯鮮鳶鴻鵝鷹齡盧廣韋騰詠艷嫻懸綺貞嶽壞夠嗎媽爺幾氣淺島橋樓樹歲殘溫滿漸瀟灑灣滅潔涼淨傷傳億優兒兩冊劇劍動務勝勞勢協單嚴園圓圖場塵壓夾奪婦嬌寶實寫寬將專尋導層屬帶幫廢廳彈強歸徑復憶憂懷懶戰拋擁擇擋擊擔揮換損搖攝敗敵數斷曉暫曬會條楓極機殺淒湧滾濕濤煩燦爭牆狀猶畢異疊眞碼';
const SIMP = '伦杰张学陈邓丽刘叶郑罗苏孙齐韩赵杨黄吴许冯蒋谢钟钟谭关萧贾马龙凤飞云风爱恋戏梦泪愿听说话语诗词声响乐团队辉华兴荣国东长门开闭间问闻过还这里里边个们来时后从头发发现见觉观亲难离别欢无与为谁对错总终于经结给绝继续线红绿蓝银铁钱镜锁静顺须预领颜顾题额类飘饭馆惊验体鱼鸟鸣麦点灯炉烧热烟营独狱献环玛玮画当疗痴皱盗尽监众睁碍礼祸种称稳穷窃笔节范筑简粮纪约纸级细组丝维绽编缘缝织职联圣脑脸旧艰庄万盖处虚号虫术卫装补复规视设诉诊试诚谈请谅论诺谎谜证识谱变让赞贝负贫贵买费贺资宾赏卖质赌赠赢轨软轻载轮输转回游运达违遥递远适选遗乡医释针铃钢录键链闪闲阴阵阳际随险隐双杂鸡电雾灵韵页顶项频颗饮余骑骗骚斗闹鲁鲜鸢鸿鹅鹰龄卢广韦腾咏艳娴悬绮贞岳坏够吗妈爷几气浅岛桥楼树岁残温满渐潇洒湾灭洁凉净伤传亿优儿两册剧剑动务胜劳势协单严园圆图场尘压夹夺妇娇宝实写宽将专寻导层属带帮废厅弹强归径复忆忧怀懒战抛拥择挡击担挥换损摇摄败敌数断晓暂晒会条枫极机杀凄涌滚湿涛烦灿争墙状犹毕异叠真码';
const HANT = new Map([...TRAD].map((c, i) => [c, [...SIMP][i]]));

const fold = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[’'`]/g, "'").replace(/\p{Script=Han}/gu, (c) => HANT.get(c) ?? c).trim();
const letters = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, '');

export function titleParts(raw: string): { core: string; tags: Set<string> } {
  const text = fold(raw);
  const tags = new Set(DISTINCT.filter(([, re]) => re.test(text)).map(([tag]) => tag));
  let bare = text
    .replace(/[([【「《{][^)\]】」》}]*[)\]】」》}]/g, ' ')
    .replace(/\s[-–—~]\s.*$/, ' ')
    .replace(/\s(?:feat\.?|ft\.?|featuring)\s.*$/, ' ')
    .replace(NOTES, ' ');
  // Both sides must carry the same tags anyway, so 「现场」 and "Live" may leave the name itself.
  for (const [, re] of DISTINCT) bare = bare.replace(re, ' ');
  // A title that is all brackets, like 《晴天》, keeps its words.
  return { core: letters(bare) || letters(text), tags };
}
export const artistSet = (raw: string): Set<string> =>
  new Set(fold(raw).split(/\s*(?:,|、|&|\/|;|\band\b|\bx\b|\bfeat\.?|\bft\.?|\bwith\b)\s*/i).map(letters).filter(Boolean));

export function titleScore(a: string, b: string): number {
  const x = titleParts(a), y = titleParts(b);
  if (!x.core || !y.core) return 0;
  for (const tag of new Set([...x.tags, ...y.tags])) if (x.tags.has(tag) !== y.tags.has(tag)) return 0;
  if (x.core === y.core) return 1;
  const [short, long] = x.core.length <= y.core.length ? [x.core, y.core] : [y.core, x.core];
  return long.includes(short) && short.length / long.length >= .6 ? .8 : 0;
}
export function artistScore(a: string, b: string): number {
  const x = artistSet(a), y = artistSet(b);
  if (!x.size || !y.size) return 0;
  const shared = [...x].filter((n) => y.has(n) || [...y].some((m) => m.length > 2 && n.length > 2 && (m.includes(n) || n.includes(m)))).length;
  return shared ? Math.min(1, .7 + .3 * shared / Math.max(x.size, y.size)) : 0;
}
export function durationScore(want: number | undefined, got: number | undefined): number {
  if (!want || !got || !(want > 0) || !(got > 0)) return 0;
  const d = Math.abs(want - got);
  return d <= 2 ? 1 : d <= 5 ? .7 : d <= 10 ? .3 : 0;
}

/** `sure` means it may be used without asking: same title, a shared singer, and a length within five seconds. */
export function score(want: Wanted, got: Found): { score: number; sure: boolean } {
  const title = titleScore(want.title, got.title), artist = artistScore(want.artist, got.artist), duration = durationScore(want.duration, got.duration);
  const album = want.album && got.album ? (titleScore(want.album, got.album) ? 1 : 0) : .5;
  const total = title * .45 + artist * .3 + duration * .17 + album * .03 + (got.synced ? .05 : 0);
  return { score: Math.round(total * 1000) / 1000, sure: title > 0 && artist > 0 && duration >= .7 && total >= .75 };
}

/** Candidates that may be used without asking, best first. */
export function best<T extends Found>(want: Wanted, list: T[]): T[] {
  return list.map((c) => ({ c, ...score(want, c) })).filter((x) => x.sure).sort((a, b) => b.score - a.score || Math.abs((a.c.duration ?? 0) - (want.duration ?? 0)) - Math.abs((b.c.duration ?? 0) - (want.duration ?? 0))).map((x) => x.c);
}
