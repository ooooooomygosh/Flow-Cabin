// The night train: a long stretch of work as a journey. The land runs past while one works, stations go by, and a punched ticket stays.
import { useEffect } from 'react';
import { effect } from '../../ambience/index.ts';
import { focus, reading } from '../../focus/index.tsx';
import { shown } from '../../scene/look.ts';
import { steam } from '../brew/steam.ts';
import type { Room } from '../types.ts';
import { Board } from './Board.tsx';
import { minutesTo } from './journey.ts';
import { lineOn } from './lines.ts';
import { platforms, travel } from './platform.ts';
import { book, cab, enter, placeNow, ready, riding, settle } from './ride.ts';
import { Slip, canWrite, write } from './Slip.tsx';
import { totalMinutes } from './tickets.ts';
import { Trunk } from './Trunk.tsx';
import { Whisper } from './Whisper.tsx';
import './train.css';

export { riding } from './ride.ts';

function View() {
  const { open, say } = cab.use((c) => ({ open: c.open, say: c.say }));
  const there = shown.use((s) => s.at === 'train' && !!s.art);
  useEffect(() => { const leave = enter(); return () => { leave(); steamy = 0; }; }, []);
  useEffect(() => (there ? steam('train', [{ name: 'tea', at: [473, 590], size: .8, power: () => (Date.now() < steamy ? 1.7 : .8) }]) : undefined), [there]);
  useEffect(() => (there ? platforms() : undefined), [there]);
  return <><Board />{open && <Trunk />}<Slip />{say && <Whisper at={say.what === 'crane' ? [764, 612] : [1010, 562]} text={say.text} onGone={() => cab.set({ say: null })} />}</>;
}

let steamy = 0, folds = 0;
/** She reads a little over half a page a minute while one is on the train together. */
const pages = () => { const n = Math.floor((totalMinutes(book.get().tickets) + (riding() ? reading().elapsed / 60 : 0)) * .6), book_ = Math.floor(n / 312) + 1, p = n % 312 + 1; return book_ > 1 ? `第 ${book_} 本了，看到 ${p} 页` : p > 1 ? `看到第 ${p} 页了` : '刚翻开第一页'; };
export const train: Room = {
  id: 'train', name: '夜车', note: '坐一段长途', View,
  live(stage) {
    ready(); settle(); stage.wish.travel = travel();
  },
  now() { if (!riding()) return ''; const w = placeNow(); return !w ? '' : focus.get().pausedAt != null ? '停在半路' : w.there ? `到 ${w.from.name} 了` : `离 ${w.next.name} 还有 ${minutesTo(w)} 分钟`; },
  things: {
    strip: { label: () => null }, window: { label: () => null },
    trunk: { label: () => { const n = book.get().tickets.length; return cab.get().open ? '合上箱子' : n ? `${n} 张车票` : '箱子，还空着'; }, run: () => { if (book.get().tickets.length) { effect('lift', .7); cab.set((c) => ({ open: !c.open })); } } },
    tea: { label: () => '喝口热茶', run: () => { effect('cup'); steamy = Date.now() + 4500; } },
    notebook: { label: () => (canWrite() ? '写下这一趟做什么' : null), run: write },
    crane: { label: () => '纸鹤', run: () => { const today = lineOn(), next = lineOn(Date.now() + 864e5); cab.set({ say: { what: 'crane', text: folds++ % 2 ? `明天开${next.name}，最远到 ${next.stops.at(-1)}` : `今天开${today.name}，最远到 ${today.stops.at(-1)}` } }); } },
    book: { label: () => '她在看的书', run: () => { effect('page', .7); cab.set({ say: { what: 'book', text: pages() } }); } },
  },
};
