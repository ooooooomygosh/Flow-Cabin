// The two hands that painted the house. Both show the same piece of the same room by day, so that only the hand differs.
import { useEffect, useRef } from 'react';
import { scene } from '../scene/state.ts';
import { painting } from '../stage/pictures.ts';
import type { SceneArt, StyleId } from '../stage/types.ts';

const ART = import.meta.env.BASE_URL === '/' ? '/art' : './art';
/** Her face, the leaf in her hand and the cat, in the attic. */
const PIECE = [872, 105, 800, 500] as const;
export function StylePicture({ id }: { id: StyleId }) {
  const ref = useRef<HTMLCanvasElement>(null), white = scene.use((s) => s.white); // the round window is in it
  useEffect(() => {
    let on = true; void (async () => {
      const base = `${ART}/${id}/days`, art = await (await fetch(`${base}/scene.json`)).json() as SceneArt, [room, ...rest] = await Promise.all([painting(`${base}/${!white && art.green ? 'green/' : ''}room-day.webp`), ...art.layers.map((l) => painting(`${base}/${l.id}-day.webp`))]), c = ref.current; if (!on || !c) return;
      const [x, y, w, h] = PIECE, g = c.getContext('2d')!; c.width = 398 * 2; c.height = 249 * 2; g.imageSmoothingQuality = 'high'; g.scale(c.width / w, c.height / h); g.translate(-x, -y); g.drawImage(room, 0, 0, art.size[0], art.size[1]); art.layers.forEach((l, i) => g.drawImage(rest[i], ...l.box)); for (const p of [room, ...rest]) p.close(); c.classList.add('ok');
    })().catch(() => {}); return () => { on = false; };
  }, [id, white]);
  return <canvas ref={ref} aria-hidden="true" />;
}
