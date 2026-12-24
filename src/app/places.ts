// The four things one can do here, the rooms where one does them, and what is remembered of the rooms.
import type { SceneId } from '../stage/types.ts';

/** Where one sits down to do something. The same row stands over the song in all six; they differ in what one sees and hears, and in how the painting tells the time. */
export const PLACES: SceneId[] = ['desk', 'rest', 'brew', 'train', 'roof', 'house'];
export interface Word { name: string; rooms: SceneId[] }
/** In the order of the strip and of the number keys. */
export const WORDS: Word[] = [{ name: '专注', rooms: PLACES }, { name: '听歌', rooms: ['listen', 'shop'] }, { name: '日程', rooms: ['plan'] }, { name: '记录', rooms: ['days'] }];
export const NAMES: Record<SceneId, string> = { desk: '书桌', rest: '炉边', brew: '厨房', train: '列车', roof: '屋顶', house: '院子', listen: '唱机', shop: '唱片架', plan: '日程', days: '记录' };
export const SCENES: SceneId[] = WORDS.flatMap((w) => w.rooms);
export const isPlace = (v: string): v is SceneId => (PLACES as string[]).includes(v);

/** `last`: the scene somebody was in last, pages lie over it. `place`: where they sat down last; the app opens there. `came`: the day somebody last came in through the window (./arrive.ts). */
export interface Been { last: SceneId; place: SceneId; came: string }
export const FRESH: Been = { last: 'desk', place: 'desk', came: '' };
/** Older versions remembered the last room of any kind (`room`), and `last` was mostly the house, which was the way from one room to the next: that is no choice. Whoever did not sit in one of the places begins at the desk. */
export function reviveBeen(d: { last?: unknown; room?: unknown; place?: unknown; came?: unknown } | null | undefined): Been {
  const place = [d?.place, d?.room, d?.last === 'house' ? null : d?.last].find((v) => typeof v === 'string' && isPlace(v)) as SceneId | undefined;
  return { last: place ?? FRESH.place, place: place ?? FRESH.place, came: typeof d?.came === 'string' ? d.came : '' };
}
