// The two hands that painted the house. Both show the same piece of the same room by day, so that only the hand differs.
import { useEffect, useRef } from 'react';
import { peek, shown, theStage } from '../scene/look.ts';
import { scene } from '../scene/state.ts';
import { painting } from '../stage/pictures.ts';
import type { SceneArt, StyleId } from '../stage/types.ts';

const ART = import.meta.env.BASE_URL === '/' ? '/art' : './art';
/** Her face, the leaf in her hand and the cat, in the attic. */
const PIECE = [872, 105, 800, 500] as const;
export function StylePicture({ id }: { id: StyleId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let on = true; void (async () => {
      const base = `${ART}/${id}/days`, art = await (await fetch(`${base}/scene.json`)).json() as SceneArt, [room, ...rest] = await Promise.all([painting(`${base}/room-day.webp`), ...art.layers.map((l) => painting(`${base}/${l.id}-day.webp`))]), c = ref.current; if (!on || !c) return;
      const [x, y, w, h] = PIECE, g = c.getContext('2d')!; c.width = 398 * 2; c.height = 249 * 2; g.imageSmoothingQuality = 'high'; g.scale(c.width / w, c.height / h); g.translate(-x, -y); g.drawImage(room, 0, 0, art.size[0], art.size[1]); art.layers.forEach((l, i) => g.drawImage(rest[i], ...l.box)); for (const p of [room, ...rest]) p.close(); c.classList.add('ok');
    })().catch(() => {}); return () => { on = false; };
  }, [id]);
  return <canvas ref={ref} aria-hidden="true" />;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let turn = 0;
/** The page steps aside, the room behind it is painted over, and the page comes back. */
export async function paintIn(style: StyleId): Promise<void> {
  if (scene.get().style === style) return; const no = ++turn; if (!theStage() || !shown.get().at) { scene.set({ style }); return; }
  peek.set({ page: true, room: true }); await wait(300); if (no !== turn) return; scene.set({ style }); for (let i = 0; i < 40 && shown.get().style !== style; i++) await wait(50);
  await wait(1100); if (no !== turn) return; peek.set({ page: false }); await wait(300); if (no === turn) peek.set({ room: false });
}
/** Leaving the page ends it. */
export const settle = (): void => { turn++; peek.set({ page: false, room: false }); };
