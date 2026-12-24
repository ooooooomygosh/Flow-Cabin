// Rain draws a breath over the window. One can wipe it away with the hand, and it comes back slowly. Drops run down and leave a trace.
import type { Light, StyleId } from '../../stage/types.ts';
import { theStage } from '../../scene/look.ts';
import { every } from '../../scene/beat.ts';
import inkUrl from './art/glass-ink.webp';
import softUrl from './art/glass-soft.webp';

/** Of the picture; the canvas has one and a half times as many pixels. */
export const GLASS = [0, 0, 400, 560] as const;
const W = 600, H = 840, VW = 200, VH = 280, K = W / GLASS[2], TINT: Record<Light, [string, number]> = { day: ['238, 241, 244', .52], dusk: ['232, 208, 200', .36], night: ['158, 178, 212', .34], dim: ['112, 130, 170', .30] };
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d')!; };
interface Drip { x: number; y: number; v: number; r: number; end: number; wait: number }

export function fog(out: HTMLCanvasElement, o: { rain: () => number }) {
  out.width = W; out.height = H; const face = out.getContext('2d')!, g = canvas(W, H), mist = canvas(W, H), veil = canvas(VW, VH), wet = canvas(W, H); let shape: HTMLImageElement | null = null, drips: Drip[] = [], dirty = true, next = 0, back = 0, hand: [number, number] | null = null, alive = true, look = '';
  veil.fillStyle = '#000'; veil.fillRect(0, 0, VW, VH);
  /** The breath itself: thicker towards the foot of every pane, with small beads in it. Drawn once for a light. */
  const breathe = (light: Light) => {
    const [c, a] = TINT[light]; mist.globalCompositeOperation = 'source-over'; mist.clearRect(0, 0, W, H); mist.fillStyle = `rgba(${c}, ${a * .80})`; mist.fillRect(0, 0, W, H);
    for (const [y, h] of [[0, 96], [114, 226], [357, 178], [555, 270]]) { const q = mist.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, `rgba(${c}, 0)`); q.addColorStop(.45, `rgba(${c}, ${a * .10})`); q.addColorStop(1, `rgba(${c}, ${a * .62})`); mist.fillStyle = q; mist.fillRect(0, y, W, h); }
    for (let i = 0; i < 90; i++) { const x = Math.random() * W, y = Math.random() * H, r = 30 + Math.random() * 70, q = mist.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${c}, ${a * .13})`); q.addColorStop(1, `rgba(${c}, 0)`); mist.fillStyle = q; mist.fillRect(x - r, y - r, r * 2, r * 2); }
    for (let i = 0; i < 780; i++) { const x = Math.random() * W, y = Math.random() * H, r = .6 + Math.random() ** 4 * 3.6; mist.fillStyle = `rgba(20, 26, 44, ${light === 'day' ? .20 : .30})`; mist.beginPath(); mist.arc(x, y + r * .35, r, 0, 7); mist.fill(); mist.fillStyle = `rgba(255, 255, 255, ${light === 'day' ? .6 : .34})`; mist.beginPath(); mist.arc(x - r * .2, y - r * .2, r * .6, 0, 7); mist.fill(); }
    if (shape) { mist.globalCompositeOperation = 'destination-in'; mist.drawImage(shape, 0, 0, W, H); } dirty = true;
  };
  const wipe = (x: number, y: number, r: number, k = 1) => { veil.globalCompositeOperation = 'destination-out'; const q = veil.createRadialGradient(x / 3, y / 3, r / 3 * .45, x / 3, y / 3, r / 3); q.addColorStop(0, `rgba(0, 0, 0, ${k})`); q.addColorStop(1, 'transparent'); veil.fillStyle = q; veil.fillRect((x - r) / 3, (y - r) / 3, r * 2 / 3, r * 2 / 3); dirty = true; };
  const run = (x: number, y: number, r: number, wait = 0) => { drips.push({ x, y, v: 14 + Math.random() * 22, r, end: Math.min(H - 14, y + 70 + Math.random() * 260), wait }); if (drips.length > 14) drips.shift(); };
  let last = performance.now();
  const step = () => {
    if (!alive) return; const now = performance.now(), dt = Math.min(.12, (now - last) / 1000), rain = o.rain(); last = now;
    if (now > next && rain > 0) { if (next) run(20 + Math.random() * 560, 20 + Math.random() * 480, 1.8 + Math.random() * (1 + rain * 1.6)); next = now + 420 + (1 - rain) * (900 + 3600 * Math.random()); }
    if (now > back) { back = now + 400; veil.globalCompositeOperation = 'source-over'; veil.fillStyle = 'rgba(0, 0, 0, .016)'; if (!hand && touched && now - touched > 9000) { veil.fillRect(0, 0, VW, VH); dirty = true; if (now - touched > 110_000) { veil.fillStyle = '#000'; veil.fillRect(0, 0, VW, VH); touched = 0; } } }
    if (drips.length) { for (const d of drips) { if ((d.wait -= dt) > 0) continue; d.v += (Math.random() - .42) * 90 * dt; d.v = Math.max(8, Math.min(120, d.v)); const y = d.y + d.v * dt; for (let q = d.y; q < y; q += 3) wipe(d.x + Math.sin(q * .045) * 1.6, q, d.r * 2.1, .5); d.y = y; } drips = drips.filter((d) => d.y < d.end); touched ||= now; dirty = true; }
    if (dirty) paint();
  };
  let touched = 0;
  const paint = () => {
    dirty = false; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.drawImage(mist.canvas, 0, 0); g.globalCompositeOperation = 'destination-in'; g.imageSmoothingQuality = 'high'; g.drawImage(veil.canvas, 0, 0, W, H);
    if (drips.length && shape) { wet.globalCompositeOperation = 'source-over'; wet.clearRect(0, 0, W, H); for (const d of drips) { if (d.wait > 0) continue; const x = d.x + Math.sin(d.y * .045) * 1.6; wet.fillStyle = 'rgba(16, 24, 46, .34)'; wet.beginPath(); wet.ellipse(x, d.y, d.r, d.r * 1.45, 0, 0, 7); wet.fill(); wet.fillStyle = 'rgba(255, 255, 255, .62)'; wet.beginPath(); wet.ellipse(x - d.r * .25, d.y - d.r * .5, d.r * .34, d.r * .5, 0, 0, 7); wet.fill(); } wet.globalCompositeOperation = 'destination-in'; wet.drawImage(shape, 0, 0, W, H); g.globalCompositeOperation = 'source-over'; g.drawImage(wet.canvas, 0, 0); }
    // In a window taller than the painting the first rows of it are drawn out (src/scene/area.ts): then the breath goes up with the panes.
    const st = theStage(), k = st?.scene === 'rest' ? st.scale : 0, up = k ? Math.max(0, st!.toWindow(0, 0)[1]) : 0, more = Math.ceil(up / (k || 1) * K); if (out.height !== H + more) { out.height = H + more; out.style.marginTop = `${-more / K}px`; out.style.height = `${(H + more) / K}px`; } else face.clearRect(0, 0, W, H + more);
    let y = 0; if (more) for (let row = 0; y < 400; y += 3) { row = st!.toPicture(0, y)[1]; if (Math.abs(row - (y - up) / k) < .05) break; const next = st!.toPicture(0, y + 3)[1]; face.drawImage(g.canvas, 0, row * K, W, Math.max(.5, (next - row) * K), 0, more + (y - up) / k * K, W, 3 / k * K); }
    const from = more ? Math.max(0, (y - up) / k * K) : 0; face.drawImage(g.canvas, 0, from, W, H - from, 0, more + from, W, H - from);
  };
  const off = every(50, step);
  return {
    dress(style: StyleId, light: Light) { const k = `${style} ${light}`; if (k === look) return; look = k; const im = new Image(); im.src = style === 'ink' ? inkUrl : softUrl; im.onload = () => { if (alive && look === k) { shape = im; breathe(light); paint(); } }; },
    /** The hand on the glass, in window pixels. False when it is not on it. */
    touch(x: number, y: number): boolean {
      const st = theStage(); if (!st) return false; const [px, py] = st.toPicture(x, y), a: [number, number] = [px * K, py * K]; if (px > 392 || py > 555) { hand = null; return false; }
      const from = hand ?? a, d = Math.hypot(a[0] - from[0], a[1] - from[1]), n = Math.max(1, Math.ceil(d / 9)); for (let i = 1; i <= n; i++) wipe(from[0] + (a[0] - from[0]) * i / n, from[1] + (a[1] - from[1]) * i / n, 30); hand = a; touched = performance.now(); paint(); return true;
    },
    /** The hand is taken away: water gathers where it stopped, and runs. */
    lift() { if (!hand) return; const [x, y] = hand; hand = null; touched = performance.now(); for (let i = 0; i < 3; i++) run(x + (Math.random() - .5) * 46, y + 22, 2.4 + Math.random() * 1.8, .2 + Math.random() * 1.6); },
    stop() { alive = false; off(); },
  };
}
