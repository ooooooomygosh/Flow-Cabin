// Where nothing can draw the stage (a remote desktop, a virtual machine, an old driver) the painting itself hangs there. Nothing moves in it,
// but whatever lies on it works as always: the sheet, the shelves, the words on the wall, the doors of the house.
import { useEffect, useRef, useState } from 'react';
import { nav, roomOf, seen, sideNow } from '../app/nav.ts';
import { emit } from '../lib/bus.ts';
import { ART } from '../stage/art.ts';
import type { Plate, SceneArt } from '../stage/types.ts';
import { before } from './aim.ts';
import { mapNow, onMap, setMap, shown } from './look.ts';
import { hourNow, roomLight, scene } from './state.ts';

/** Whether this machine can draw the stage by now. */
export const canDraw = (): boolean => { const gl = document.createElement('canvas').getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; };
/** The painting that comes closest to a light: not every room has one for each. The same choice as Stage.near(). */
export const nearest = (has: readonly Plate[], l: Plate): Plate => (has.includes(l) ? l : l === 'dim' ? nearest(has, 'night') : has.includes('dusk') ? 'dusk' : has[0]);

export function Still() {
  const ref = useRef<HTMLImageElement>(null), lit = useRef(false), id = nav.use((s) => roomOf(s.view)), side = nav.use(sideNow), style = scene.use((s) => s.style), light = scene.use((s) => roomLight(hourNow(s.hour))), white = scene.use((s) => s.white), [art, setArt] = useState<{ of: string; art: SceneArt } | null>(null), of = `${style}/${id}`;
  useEffect(() => onMap((m) => { ref.current?.style.setProperty('transform', `matrix(${m.k}, 0, 0, ${m.k}, ${m.ox}, ${m.oy})`); }), []);
  useEffect(() => { const put = () => setMap(before(innerWidth, innerHeight, seen(nav.get().view) ? side : 0, id, true)); put(); addEventListener('resize', put); return () => removeEventListener('resize', put); }, [id, side]);
  useEffect(() => {
    let on = true, t: ReturnType<typeof setTimeout> | undefined; shown.set({ at: null });
    const get = () => { fetch(`${ART}/${of}/scene.json`).then((r) => r.json() as Promise<SceneArt>).then((a) => { if (!on) return; setArt({ of, art: a }); shown.set({ at: id, style, art: a }); }).catch(() => { if (on) t = setTimeout(get, 3000); }); }; get();
    return () => { on = false; clearTimeout(t); };
  }, [of]); // eslint-disable-line -- `of` is made of the other two
  useEffect(() => () => { shown.set({ at: null, art: null }); }, []);
  const a = art?.of === of ? art.art : null, m = mapNow(); return a && <img ref={ref} className="hangs" alt="" draggable={false} key={of} onLoad={() => { if (!lit.current) { lit.current = true; emit('room:lit', {}); } }} src={`${ART}/${of}/${white || !a.green ? '' : 'green/'}room-${nearest(a.lights, light)}.webp`} style={{ transform: `matrix(${m.k}, 0, 0, ${m.k}, ${m.ox}, ${m.oy})` }} />;
}
