// Things found in more than one painting behave the same everywhere. A thing that is not named here and not in its room is part of the picture: no words, no hand, no light on it.
// What has words does what they say at once, where one sees or hears it. She and the animals answer without words.
import { effect } from '../ambience/index.ts';
import { openWindow } from '../outside/index.tsx';
import { current, player, toggle } from '../player/index.ts';
import { hourNow, scene, skyAt } from '../scene/state.ts';
import { theStage } from '../scene/look.ts';
import { go } from '../app/nav.ts';
import type { Thing } from './types.ts';

export const byDay = (): boolean => skyAt(hourNow(scene.get().hour)) === 'day';
/** By day one would only hear the switch, so then it is no switch. On a grey day somebody has put the lamps on, and there it is one, but for the two rooms that are painted without them. */
const lamp: Thing = { can: () => !byDay(), label: () => (scene.get().lamp ? '关灯' : '开灯'), run: () => { effect('switch'); scene.set((s) => ({ lamp: !s.lamp })); } };
export const COMMON: Record<string, Thing> = {
  cat: { label: () => null, run: () => { theStage()?.strokeCat(); effect('purr'); } },
  lamp, lantern: lamp,
  deck: { can: () => !!current(), label: () => (player.get().playing ? '停' : '放歌'), run: toggle },
  cover: { can: () => !!current(), label: () => current()?.album ?? current()?.title ?? null, run: () => { const t = current(); if (t?.albumId) go('album', { id: t.albumId }); else go('listen'); } },
  window: { label: () => '窗外', run: openWindow },
};
