// By the fire: the world outside and everything it sounds like. The things in the room are the controls.
import type { Stage } from '../../stage/stage.ts';
import type { Light } from '../../stage/types.ts';
import { scene } from '../../scene/state.ts';
import { heard } from '../../outside/index.tsx';
import type { Room, Thing } from '../types.ts';
import { TOYS, life } from './Shelf.tsx';
import { glow, lightNow, prepare } from './hearth.ts';
import { View } from './View.tsx';
import { lanternUp } from './lantern.ts';

const ART = import.meta.env.BASE_URL === '/' ? '/art' : './art', silent: Thing = { label: () => null };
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
  id: 'rest', name: '炉边', note: '新添的柴，慢慢烧下去', View,
  things: Object.fromEntries([...TOYS.map((t) => t.toy), 'fire'].map((n) => [n, silent])), // their labels lie under them (Shelf.tsx)
  live(st) {
    const a = st.art; if (st.scene !== 'rest' || !a) return; prepare(st); shadeToys(st);
    st.wish.fire = glow(); for (const { toy, id } of TOYS) { const want = toy === 'lantern' && !lanternUp() ? 0 : life(id); if ((st.toys.get(toy)?.want ?? 0) !== want) st.toy(toy, want); }
  },
};
