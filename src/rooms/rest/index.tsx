// By the fire: the world outside and everything it sounds like. The things in the room are the controls.
import type { Stage } from '../../stage/stage.ts';
import type { Light } from '../../stage/types.ts';
import { scene } from '../../scene/state.ts';
import { canDoze, heard, inWords, momentNow, night, startDoze, stopDoze } from '../../outside/index.tsx';
import type { Room, Thing } from '../types.ts';
import { TOYS, life } from './Shelf.tsx';
import { glow, lightNow, prepare } from './hearth.ts';
import { cover, flip, isCovered } from './state.ts';
import { View, doing } from './View.tsx';
import { lanternUp } from './lantern.ts';

const ART = import.meta.env.BASE_URL === '/' ? '/art' : './art', silent: Thing = { label: () => null };
/** A thing that does something only now and then: `run` is there when it would. */
const thing = (id: string, label: () => string | null, run: () => (() => void) | undefined): Thing => { doing[id] = run; return { label: () => (run() ? label() : null), get run() { return run(); } }; };

/** Things at rest stand in the shade of the shelf; one that sounds comes out of it. Their outlines come from the painting itself. */
const REST: Record<Light, [string, number]> = { day: ['34, 26, 34', .34], dusk: ['30, 18, 22', .42], night: ['22, 14, 20', .44], dim: ['10, 8, 16', .46] };
/** The lantern has a picture of its own for that (lantern.ts). */
const SHADED = TOYS.filter((t) => t.toy !== 'lantern');
let dressed = ''; const shades = new Map<string, HTMLCanvasElement>();
function shadeToys(st: Stage): void {
  const a = st.art!, light = lightNow(), style = scene.get().style, key = `${style} ${light}`;
  if (dressed !== key) { dressed = key; for (const { toy } of SHADED) { const box = a.toys?.[toy]?.box, im = new Image(); if (!box) continue; im.src = `${ART}/${style}/rest/toy.${toy}-${light}.webp`; im.onload = () => { if (dressed !== key) return; const c = document.createElement('canvas'), g = c.getContext('2d')!, [rgb, all] = REST[light]; c.width = Math.round(box[2] * 1.5); c.height = Math.round(box[3] * 1.5); g.fillStyle = `rgba(${rgb}, ${all})`; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(im, 0, 0, c.width, c.height); shades.set(toy, c); if (st.spots.get(`rest.off.${toy}`)?.want) st.put(`rest.off.${toy}`, c); }; } }
  for (const { toy, id } of SHADED) { const n = `off.${toy}`, box = a.toys?.[toy]?.box, c = shades.get(toy), on = heard(id) > 0, is = st.spots.get(`rest.${n}`); if (!box || !c) continue; const [x, y, w, h] = box; a.spots[n] ??= { quad: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], shade: 0 }; if (on ? is?.want : !is?.want) st.put(`rest.${n}`, on ? null : c); }
}

export const rest: Room = {
  id: 'rest', name: '炉边', note: '炉火、雨声和海浪', View,
  things: {
    ...Object.fromEntries([...TOYS.map((t) => t.toy), 'fire'].map((n) => [n, silent])),
    window: thing('window', () => (scene.get().rain > .05 ? '玻璃起雾了' : '窗外'), () => () => flip('window')),
    books: thing('books', () => '存下的晚上', () => () => flip('books')),
    holder: thing('holder', () => (night.get().until ? '先不睡' : '睡前，让火慢慢熄'), () => (night.get().until ? stopDoze : canDoze() ? startDoze : undefined)),
    tools: thing('tools', () => (isCovered() ? '把火拨旺' : '把火盖上'), () => () => cover(!isCovered())),
    vase: { label: () => '梅花开了' },
  },
  live(st) {
    const a = st.art; if (st.scene !== 'rest' || !a) return; prepare(st); a.things.tools ??= [[486, 418], [580, 418], [584, 670], [484, 670]]; shadeToys(st);
    st.wish.fire = glow(); for (const { toy, id } of TOYS) { const want = toy === 'lantern' && !lanternUp() ? 0 : life(id); if ((st.toys.get(toy)?.want ?? 0) !== want) st.toy(toy, want); }
  },
  now: () => { const m = momentNow(); return inWords({ ...m, levels: Object.fromEntries(Object.keys(m.levels).map((k) => [k, heard(k as never)])) }); },
};
