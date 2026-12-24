// The stage, and the hand that holds the camera in front of it: it keeps faces and the cat whole beside an open panel, and what a room
// has drawn on its painting itself (the stars over the roof) is on the photo too.
import { Stage } from '../stage/stage.ts';
import type { SceneArt, SceneId } from '../stage/types.ts';
import { aim, edges, framed, scaleIn, type Framed } from './aim.ts';
import { endsOf } from './area.ts';
import { drawnHere, type Map2 } from './look.ts';

const kept = new WeakMap<SceneArt, Framed>(); // the focus of a painting moves, so its own one is remembered here
export class Camera extends Stage {
  private at: SceneArt | null = null;
  override ends = (id: SceneId) => endsOf(this['W'], this['H'], id);
  /** It looks at where the painting will come to rest, so while a panel comes in it moves once and one way. */
  private turn(dt: number): void {
    const art = this.art, r = this.part(undefined, this['goal']); if (!art || r.w <= 1) return; let f = kept.get(art); if (!f) kept.set(art, (f = framed(art, this.scene ?? ''))); if (art !== this.at) { this.at = art; dt = Infinity; }
    const [to, y] = aim(f, r.w, r.h), d = to - art.focus[0]; art.focus[0] = Math.abs(d) < 2e-4 ? to : art.focus[0] + d * (1 - Math.exp(-dt * 16)); if (f.head != null) art.focus[1] = y;
  }
  /** Where the painting comes to rest, for whoever wants to be there first. */
  rests(): Pick<Map2, 'k' | 'ox'> | null { const f = this.art && kept.get(this.art), r = this.part(undefined, this['goal']); if (!f) return null; const k = scaleIn(f.size, r.w, r.h); return { k, ox: -edges(f, r.w, r.h)[0] * k }; }
  override frame(dt: number): void { this.turn(dt); super.frame(dt); }
  override frameIn(r: { x: number; y: number; w: number; h: number }, now = false): void { super.frameIn(r, now); if (now) { this.turn(Infinity); super.frameIn(r, true); } }
  /** The room as it is now, with what is drawn over it, cut to the same shape. */
  override snap(width = 960): HTMLCanvasElement {
    const c = super.snap(width), g = c.getContext('2d')!, r = this.part(), w = Math.min(r.w, r.h * 1.6), s = c.width / w, [ox, oy] = this.toWindow(0, 0), k = s * this.scale;
    g.setTransform(k, 0, 0, k, (ox - r.x - (r.w - w) / 2) * s, (oy - r.y - (r.h - w / 1.6) / 2) * s); drawnHere(g); return c;
  }
}
