// Flip cards: two leaves that fall like those of an old station clock. Draws on small canvases and hands them to the stage.
import { theStage, wake } from './look.ts';
const W = 330, H = 214, FALL = 300, BACK = '#242422', INK = '#ece4d2';

function face(text: string, c = document.createElement('canvas')): HTMLCanvasElement {
  c.width = W; c.height = H; const g = c.getContext('2d')!; g.fillStyle = BACK; g.fillRect(0, 0, W, H); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = "700 176px 'Cabin Serif', 'Songti SC', serif";
  const w = Math.max(g.measureText('0').width, 84), y = H / 2 + g.measureText('0').actualBoundingBoxAscent / 2; [...text].forEach((ch, i) => g.fillText(ch, W / 2 + (i - (text.length - 1) / 2) * (w + 14), y)); return c; // every digit has the same room
}
/** Two cards show two faces each at most. The one unseen for longest is painted over: a session goes through a new one every second. */
const faces = new Map<string, HTMLCanvasElement>(), print = (t: string) => { let c = faces.get(t); if (c) faces.delete(t); else { const old = faces.size > 5 ? faces.keys().next().value! : ''; c = face(t, faces.get(old)); faces.delete(old); } faces.set(t, c); return c; };

/** One card in a spot of the painting. `set` flips to the new text; the first text is simply there. */
export function flipCard(spot: string) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!; let was: string | null = null, now: string | null = null, at = 0, id = 0;
  const half = (src: HTMLCanvasElement, top: boolean, k: number, shade: number) => { const y = top ? 0 : H / 2, h = H / 2, d = h * k; g.drawImage(src, 0, y, W, h, 0, top ? h - d : h, W, d); if (shade > 0) { g.fillStyle = `rgba(0, 0, 0, ${shade})`; g.fillRect(0, top ? h - d : h, W, d); } };
  const paint = () => { id = 0; const p = Math.min(1, (performance.now() - at) / FALL), a = print(was ?? now!), b = print(now!); half(b, true, 1, 0); half(a, false, 1, 0); if (p < .5) { const k = Math.cos(p * Math.PI); half(a, true, k, .5 * (1 - k)); } else { const k = Math.sin((p - .5) * Math.PI); half(b, false, k, .4 * (1 - k)); }
    g.fillStyle = 'rgba(0, 0, 0, .75)'; g.fillRect(0, H / 2 - 2, W, 4); theStage()?.put(spot, c); if (p < 1 && theStage()) { wake(200); id = requestAnimationFrame(paint); } };
  return {
    set(text: string, still = false): void { if (text === now) return; was = still || now == null ? text : now; now = text; at = performance.now(); if (was === now) at -= FALL; cancelAnimationFrame(id); paint(); },
    /** The stage has lost its pictures, or another scene used the spot. */
    again(): void { const t = now; now = was = null; if (t != null) this.set(t, true); },
  };
}
