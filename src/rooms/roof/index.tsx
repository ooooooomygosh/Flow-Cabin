// The roof: every day with music or work is a star, every month a constellation. The telescope looks back.
import { effect } from '../../ambience/index.ts';
import { lightAt, hourNow, scene } from '../../scene/state.ts';
import { theStage } from '../../scene/look.ts';
import type { Room } from '../types.ts';
import { COMMON } from '../common.ts';
import { nav } from '../../app/nav.ts';
import { begin, roof as state, today, wishes } from './state.ts';
import { on } from '../../lib/bus.ts';
import { TITLE, cameRound, fieldOf, look } from './sky.ts';
import { Sky, telescopeSays, useTelescope } from './Sky.tsx';

/** The figure of this month is found a little at a time while nothing else is to be done, so that the first way up here does not wait for it. */
const off = on('room:lit', () => { off(); const month = today().slice(0, 7), go = () => requestIdleCallback(() => { if (look(month, 10)) go(); }); go(); });
/** A sip: the cup in her hands steams for a while. */
let steamy = 0;
export const roof: Room = {
  id: 'roof', name: '屋顶', note: '看过去的日子', View: Sky,
  now: () => { begin(); return cameRound(wishes.get().list, today()) ? '去年今天，许过一个愿' : ''; },
  live(stage) {
    stage.wish.steam = Date.now() < steamy ? 2.4 : 1;
    // After sunset the stars are small dabs: only a few large, soft flakes fall between them, and none over the name of the month.
    const night = lightAt(hourNow(scene.get().hour)) !== 'day', f = night && fieldOf(innerWidth, innerHeight, nav.get().panel != null); if (night) stage.wish.snow *= .34; Object.assign(stage.wish, { near: night, free: f ? [f.l - 24, f.t - 24, TITLE[0] + 24, TITLE[1] + 24] : null });
  },
  things: {
    scope: { label: telescopeSays, run: useTelescope },
    lantern: { label: () => (!scene.get().lamp ? '开灯' : lightAt(hourNow(scene.get().hour)) === 'day' ? '关灯' : '关了灯看星星'), run: COMMON.lantern.run },
    flask: { label: () => '喝口热的', run: () => { effect('cup'); steamy = Date.now() + 5000; void theStage()?.act('tea'); } },
    berries: { label: () => '抖一抖雪', run: () => state.set((s) => ({ shaken: s.shaken + 1 })) },
    sky: { label: () => null },
  },
};
