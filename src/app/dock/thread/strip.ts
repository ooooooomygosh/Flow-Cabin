// Small paintings side by side in one file (public/art/thread), kept ready in exactly the size this screen needs: shrunk once, with care, and laid pixel on pixel.
import { ART } from '../../../stage/art.ts';
import { painting } from '../../../stage/pictures.ts';

/** Sizes of the travellers on the short and on the open line. */
export const SIZES = [1, 1.2] as const;
interface Made { b: ImageBitmap | null; /** Pixels of the screen for one of the file, so that a cell has whole ones. */ at: number }
export class Strip {
  private img: Promise<ImageBitmap> | null = null; private readonly made = new Map<number, Made>();
  private readonly file: string; private readonly unit: number; private readonly cell: number;
  /** `unit`: pixels of the window for one of the file, on the short line. `cell`: width of one drawing. */
  constructor(file: string, unit: number, cell: number) { this.file = file; this.unit = unit; this.cell = cell; }
  private load(): Promise<ImageBitmap> { return this.img ??= painting(`${ART}/thread/${this.file}`).catch((e: unknown) => { this.img = null; throw e; }); }
  /** Makes it ready for this screen. A picture that is missing only leaves the line without its traveller. */
  ready(d: number, then: () => void): void {
    const want = SIZES.map((k) => this.unit * k * d);
    for (const s of want) { if (this.made.has(s)) continue; const m: Made = { b: null, at: Math.max(1, Math.round(this.cell * s)) / this.cell }; this.made.set(s, m); void this.load().then((i) => createImageBitmap(i, { resizeWidth: Math.round(i.width * m.at), resizeHeight: Math.max(1, Math.round(i.height * m.at)), resizeQuality: 'high' })).then((b) => { m.b = b; then(); }, () => { this.made.delete(s); }); }
    for (const [s, m] of this.made) if (!want.includes(s)) { m.b?.close(); this.made.delete(s); }
  }
  /** The piece (sx, sy, w, h) of the file, with its point (ax, ay) at the origin of g; `k` size, `d` pixels of the screen in one of the window. */
  draw(g: CanvasRenderingContext2D, k: number, d: number, sx: number, sy: number, w: number, h: number, ax: number, ay: number): boolean {
    const u = this.unit * k * d; let m: Made | null = null, s0 = Infinity; for (const [s, x] of this.made) if (x.b && Math.abs(s - u) < Math.abs(s0 - u)) { m = x; s0 = s; } if (!m) return false;
    const at = m.at, r = u / s0 / d, W = Math.round(w * at), H = Math.round(h * at); g.drawImage(m.b!, Math.round(sx * at), Math.round(sy * at), W, H, Math.round(-ax * at) * r, Math.round(-ay * at) * r, W * r, H * r); return true;
  }
}
