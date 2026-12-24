// The roof: stars come out one after another while one works, and every stretch that was finished stays as a star.
import { darkAt, hourNow, scene } from '../../scene/state.ts';
import type { Room } from '../types.ts';
import { nav } from '../../app/nav.ts';
import { fieldOf } from './sky.ts';
import { Sky } from './Sky.tsx';

export const roof: Room = {
  id: 'roof', name: '屋顶', note: '星星一颗一颗出来，做完一段留下一颗', View: Sky,
  // After sunset the stars are small dabs: only a few large, soft flakes fall between them.
  live(stage) { const night = darkAt(hourNow(scene.get().hour)) > 0, f = night && fieldOf(innerWidth, innerHeight, nav.get().panel != null); if (night) stage.wish.snow *= .34; Object.assign(stage.wish, { near: night, free: f ? [f.l, f.t, f.r, 300] : null }); },
};
