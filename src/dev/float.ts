// Development only: ?view=player&mock or ?view=words&mock shows these windows with a song that nobody sings, so that they can be looked at without the cabin.
//   skin= sheet= lay= dye= size= locked=1  song=0…4  at=<seconds>  paused=1  lyrics=ok|none|loading|instrumental|plain  room=desk  font=sans
import type { LyricLine, Lyrics } from '../lyrics/index.tsx';
import { FLOATS, reviveFloats, type Floats } from '../float/shape.ts';
import type { Row, ToFloat } from '../float/protocol.ts';
import { tintOf } from '../lib/tint.ts';
import { PETS } from '../mini/shape.ts';
import { albums } from './mock.ts';

const q = new URLSearchParams(location.search);
const SONGS: Row[] = [
  { at: 0, id: 'a', title: 'Silent Wood', artist: 'Purrple Cat', album: 'House in the Woods', cover: '/music/house-in-the-woods/cover.jpg' },
  { at: 1, id: 'b', title: 'A Good Book', artist: 'Purrple Cat', album: 'A Good Book', cover: '/music/a-good-book/cover.jpg' },
  ...albums.slice(0, 12).map((a, i) => ({ at: i + 2, id: a.id, title: a.tracks![0].title, artist: a.artists[0], album: a.title, cover: a.cover })),
  { at: 14, id: 'z', title: '没有封面的一首歌，名字又特别特别长', artist: '某人 / 另一个人 / 还有一个人', album: '没有封面', cover: undefined },
];
const WORDS: [string, string?][] = [['窗外的雪落了一整夜', 'Snow kept falling all night long'], ['我把灯调暗一点', 'I turned the lamp a little lower'], ['唱针落下的那一瞬间', 'The moment the needle came down'], ['世界就安静了', 'The world went quiet'], ['Take the slow road home tonight', '今晚走那条慢一点的路回家'], ['Leave your coat beside the door', '外套就挂在门边'], ['你说慢慢来　没有关系', 'You said there is no hurry'], ['反正夜还很长', 'The night is long anyway'], ['反正歌还没唱完', 'And the song is not over yet'], ['壶里的水刚刚烧开', 'The kettle has just begun to sing'], ['猫在膝盖上睡着', 'The cat is asleep on my knees'], ['我们谁也没有说话', 'Neither of us said a word']];
function sing(plain: boolean): Lyrics {
  let t = 6; const lines: LyricLine[] = []; for (let round = 0; round < 4; round++) for (const [text, translation] of WORDS) {
    const parts = /[a-z]/i.test(text) ? text.match(/\S+\s*/g)! : [...text], long = parts.length * .3 + .5, step = long / parts.length; lines.push({ start: t, end: t + long, text, translation, ...(!plain && { words: parts.map((p, i) => ({ text: p, start: t + i * step, end: t + (i + 1) * step })) }) }); t += long + .55; }
  return { kind: plain ? 'plain' : 'word', lines, from: '假的' };
}

export function pretend(take: (m: ToFloat) => void): () => void {
  const floats: Floats = reviveFloats({ ...FLOATS, ...Object.fromEntries([...q].filter(([k]) => ['skin', 'sheet', 'lay', 'dye'].includes(k))), size: Number(q.get('size') ?? 34), locked: q.has('locked') } as Partial<Floats>), song = Number(q.get('song') ?? 0), how = q.get('lyrics') ?? 'ok';
  let now = song, at = Number(q.get('at') ?? 9.2), stamp = Date.now(), playing = !q.has('paused'), hearted = false, volume = .7, shuffle = false, repeat: 'off' | 'all' | 'one' = 'all'; let lookNow = floats; const light = (q.get('light') ?? 'night') as 'night';
  const say = async () => {
    const t = SONGS[now], tint = await tintOf(t.cover);
    take({ t: 'state', playing, at, stamp, duration: 214, tint: { ground: tint.ground, accent: tint.accent }, track: { id: t.id, title: t.title, album: t.album, artist: t.artist, cover: t.cover, hearted }, focus: q.has('focus') ? { mode: 'focus', running: true, elapsed: 300, left: 1200, stamp: Date.now(), note: '写论文第三章', rang: false } : null, pets: PETS, style: 'ink', plan: { focus: 25, rest: 5, next: null, again: null }, done: null });
    take({ t: 'more', volume, muted: false, shuffle, repeat, loading: false, floats: lookNow, here: { id: (q.get('room') ?? 'desk') as 'desk', style: (q.get('style') ?? 'ink') as 'ink', light, wish: { sky: light, grey: false, snow: Number(q.get('snow') ?? .4), rain: 0, wind: .2, cloud: .2, fog: 0, thunder: 0, gold: 0, white: true, writing: true, busy: true, sleepy: false, travel: 1 } } });
    take({ t: 'next', now, rows: SONGS.slice(now), more: 0 });
  };
  const words = () => take({ t: 'sheet', trackId: SONGS[now].id, status: how === 'plain' ? 'ok' : how as 'ok', failed: false, data: how === 'ok' || how === 'plain' ? sing(how === 'plain') : null, offset: 0, font: q.get('font') === 'sans' ? 'sans' : 'serif', translation: q.get('tr') !== '0', roman: false });
  void say().then(words);
  // What is asked for happens here, as far as one can see it.
  (window as unknown as { asked(m: { t: string; what?: string; at?: number; set?: Partial<Floats> }): void }).asked = (m) => {
    const p = playing ? at + (Date.now() - stamp) / 1000 : at; at = p; stamp = Date.now(); if (m.t === 'floats') { lookNow = { ...lookNow, ...m.set }; } else if (m.what === 'toggle') playing = !playing; else if (m.what === 'seek') at = m.at ?? 0; else if (m.what === 'heart') hearted = !hearted; else if (m.what === 'volume') volume = m.at ?? 0; else if (m.what === 'shuffle') shuffle = !shuffle; else if (m.what === 'repeat') repeat = repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off';
    else if (m.what === 'next' || m.what === 'prev' || m.what === 'jump') { now = m.what === 'jump' ? m.at! : (now + (m.what === 'next' ? 1 : SONGS.length - 1)) % SONGS.length; at = 0; words(); } void say(); };
  return () => {};
}
