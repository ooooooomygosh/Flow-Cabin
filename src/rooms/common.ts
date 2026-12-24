// Things found in more than one scene behave the same everywhere.
import { effect } from '../ambience/index.ts';
import { current } from '../player/index.ts';
import { scene } from '../scene/state.ts';
import { theStage } from '../scene/look.ts';
import { go } from '../app/nav.ts';
import type { Thing } from './types.ts';

export const COMMON: Record<string, Thing> = {
  girl: { label: () => '打个招呼', run: () => theStage()?.greet() },
  cat: { label: () => '可颂', run: () => { theStage()?.strokeCat(); effect('purr'); } },
  lamp: { label: () => (scene.get().lamp ? '关灯' : '开灯'), run: () => { effect('switch'); scene.set((s) => ({ lamp: !s.lamp })); } },
  lantern: { label: () => (scene.get().lamp ? '关灯' : '开灯'), run: () => { effect('switch'); scene.set((s) => ({ lamp: !s.lamp })); } },
  mug: { label: () => '喝口热的', run: () => { effect('cup'); void theStage()?.act('tea'); } },
  deck: { label: () => (current() ? '去听歌' : '唱机，还空着'), run: () => go('listen') },
  cover: { label: () => current()?.album ?? current()?.title ?? '还没放唱片', run: () => { const t = current(); if (t?.albumId) go('album', { id: t.albumId }); else go('shop'); } },
  window: { label: () => '窗外', run: () => go('rest') },
};
