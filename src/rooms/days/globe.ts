// The painted globe, turned once round by a push. The half one sees is laid on a ball, its back is the same half mirrored, and the light stays where it is.
import type { Light, StyleId } from '../../stage/types.ts';
import { ART } from '../../stage/art.ts';
import { painting } from '../../stage/pictures.ts';
import { dark } from './cabinet.ts';

/** The ball on the painting: middle and radius in its pixels, and how far its axis leans. */
const CX = 579, CY = 195, R = 58.5, LEAN = 19 * Math.PI / 180, S = Math.round(R * 2 * 1.5);
export const GLOBE: [number, number, number, number] = [CX - R, CY - R, R * 2, R * 2];

let push: (() => Promise<void>) | null = null, going = false;
/** Gives it a push. Comes back when it has nearly come to rest. */
export async function spin(): Promise<void> { if (going) return new Promise(() => {}); going = true; try { await push?.(); } finally { going = false; } }

/** `where`: the canvas over the ball. Returns what takes it away again. */
export function hang(where: HTMLCanvasElement, look: () => { style: StyleId; light: Light }): () => void {
  let on = true; push = async () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return; const { style, light } = look(); let im: ImageBitmap; try { im = await painting(`${ART}/${style}/days/room-${light === 'dim' ? 'night' : light}.webp`); } catch { return; }
    const k = im.width / 1672, g = where.getContext('2d', { willReadFrequently: true })!; where.width = where.height = S; g.drawImage(im, (CX - R) * k, (CY - R) * k, 2 * R * k, 2 * R * k, 0, 0, S, S); im.close(); const pic = g.getImageData(0, 0, S, S).data;
    if (light === 'dim') for (let i = 0; i < pic.length; i += 4) { const [r, q, b] = dark(pic[i] / 255, pic[i + 1] / 255, pic[i + 2] / 255); pic[i] = r * 255; pic[i + 1] = q * 255; pic[i + 2] = b * 255; }
    const light0 = blurred(g, pic), map = drawn(pic, light0), out = g.createImageData(S, S), at: number[] = [], lat: number[] = [], lon: number[] = [], rim: number[] = [], c = Math.cos(LEAN), s = Math.sin(LEAN);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = (x + .5) / S * 2 - 1, v = (y + .5) / S * 2 - 1, d = Math.hypot(u, v); if (d >= .985) continue; const p = u * c + v * s, q = v * c - u * s; at.push(y * S + x); lat.push(q); lon.push(Math.atan2(p, Math.sqrt(1 - d * d))); rim.push(Math.min(1, Math.max(0, (.985 - d) / .05))); }
    const frame = (turn: number) => {
      for (let i = 0; i < at.length; i++) {
        let l = lon[i] - turn; l -= Math.round(l / (2 * Math.PI)) * 2 * Math.PI; if (l > Math.PI / 2) l = Math.PI - l; else if (l < -Math.PI / 2) l = -Math.PI - l;
        const q = lat[i], p = Math.sin(l) * Math.sqrt(1 - q * q), x = Math.min(S - 2, Math.max(0, (p * c - q * s + 1) / 2 * S - .5)), y = Math.min(S - 2, Math.max(0, (q * c + p * s + 1) / 2 * S - .5)), xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, a = (yi * S + xi) * 3, to = at[i] * 4, e = rim[i];
        for (let n = 0; n < 3; n++) { const v = (map[a + n] * (1 - fx) + map[a + 3 + n] * fx) * (1 - fy) + (map[a + S * 3 + n] * (1 - fx) + map[a + S * 3 + 3 + n] * fx) * fy; out.data[to + n] = Math.min(255, v * light0[to + n]) * e + pic[to + n] * (1 - e); } out.data[to + 3] = 255;
      } g.putImageData(out, 0, 0);
    };
    const long = 1150, from = performance.now(); frame(0); where.style.visibility = 'visible';
    await new Promise<void>((done) => { let told = false; const go = () => { const t = Math.min(1, (performance.now() - from) / long), e = t < .22 ? 1.3 * t * t / .44 : 1 - (1 - (1.3 * .11)) * ((1 - t) / .78) ** 2.05; if (t > .84 && !told) { told = true; done(); } if (!on || t >= 1) { where.style.visibility = 'hidden'; if (!told) done(); return; } frame(e * 2 * Math.PI); requestAnimationFrame(go); }; go(); });
  }; return () => { on = false; push = null; };
}
/** The light on the ball without what is drawn on it. The clear edge does not count: colours come back undivided. */
function blurred(g: CanvasRenderingContext2D, pic: Uint8ClampedArray): Uint8ClampedArray {
  const [a, b] = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = c.height = S; return c.getContext('2d', { willReadFrequently: true })!; }), d = g.createImageData(S, S); d.data.set(pic); for (let i = 0; i < S * S; i++) { const u = (i % S + .5) / S * 2 - 1, v = ((i / S | 0) + .5) / S * 2 - 1; if (u * u + v * v > .94) d.data[i * 4 + 3] = 0; }
  a.putImageData(d, 0, 0); b.filter = 'blur(13px)'; for (let i = 0; i < 4; i++) b.drawImage(a.canvas, 0, 0); return b.getImageData(0, 0, S, S).data;
}
/** What is drawn on it without the light. Towards the edge the paper turns cold and dark: there only the lines count, and past it the last of them is carried on. */
function drawn(pic: Uint8ClampedArray, light: Uint8ClampedArray): Float32Array {
  const out = new Float32Array(S * S * 3); for (let i = 0; i < S * S; i++) {
    const u = (i % S + .5) / S * 2 - 1, v = ((i / S | 0) + .5) / S * 2 - 1, d = Math.hypot(u, v), far = Math.min(1, .93 / d), j = far < 1 ? Math.min(S - 1, ((v * far + 1) / 2 * S) | 0) * S + Math.min(S - 1, ((u * far + 1) / 2 * S) | 0) : i, own = Math.max(0, Math.min(1, (.86 - d) / .2));
    const l = (p: Uint8ClampedArray) => p[j * 4] * .3 + p[j * 4 + 1] * .59 + p[j * 4 + 2] * .11 + 1, line = 1 + (Math.min(1.12, l(pic) / l(light)) - 1) * (1 - .7 * Math.max(0, Math.min(1, (d - .85) / .1))); for (let c = 0; c < 3; c++) out[i * 3 + c] = line + (Math.min(1.7, (pic[j * 4 + c] + 1) / (light[j * 4 + c] + 1)) - line) * own;
  } return out;
}
