// Steam over a cup, a pot, a chimney. The ribbons are painted into small places of the scene, over the vessel and behind her hands,
// fifteen times a second like a drawing, and nothing is painted while a vessel is cold.
import { hourNow, lightAt, scene } from '../../scene/state.ts';
import { theStage } from '../../scene/look.ts';
import { every } from '../../scene/beat.ts';
import type { SceneId } from '../../stage/types.ts';
import { EVERY, HIGH, puffs, slice } from './ribbon.ts';

export interface Vessel { name: string; /** Middle of the rim, in the picture. */ at: [x: number, y: number]; kind?: 'puff'; /** Smaller vessels steam less. */ size?: number; /** Drawn here, over everything, instead of into the scene: for a cup that stands in front of her and the cat. */ on?: () => HTMLCanvasElement | null; /** 0 cold, 1 as it stands there, more after a sip. */ power: () => number }
/** Half a canvas pixel per picture pixel would do; one and a half keep the edges of a puff. */
const W = 104, TALL = 230, K = 1.5;
/** Where it lies on the picture. */
export const place = ([x, y]: Vessel['at'], s = 1): [x: number, y: number, w: number, h: number] => { const w = Math.ceil(W * s), h = Math.ceil(TALL * s); return [x - w / 2, y - h + 6, w, h]; };

/** Paints for as long as the room is on screen. `tips`: called with the height of the highest ribbon, for a word that stands over it. */
export function steam(room: SceneId, vessels: Vessel[], tip?: (y: number) => void): () => void {
  const st0 = theStage(); if (st0) st0.wish.steam = 0; let t = Math.random() * 60, last = performance.now();
  const all = vessels.map((v) => { const s = v.size ?? 1, w = Math.ceil(W * s), h = Math.ceil(TALL * s), flat = v.kind !== 'puff', c = document.createElement('canvas'); c.width = flat ? w : Math.ceil(w * K); c.height = flat ? h : Math.ceil(h * K); const g = c.getContext('2d', { willReadFrequently: flat })!; return { v, s, w, h, g, img: flat ? g.createImageData(w, h) : null, now: 0, next: 0, since: -9, there: false, sum: new Float32Array(w) }; });
  const step = () => {
    const st = theStage(), now = performance.now(), dt = Math.min(.12, (now - last) / 1000); last = now; if (!st || st.scene !== room || !st.art) return; st.wish.steam = 0; t += dt;
    const day = lightAt(hourNow(scene.get().hour)) === 'day', rgb = day ? [255, 252, 246] : [255, 240, 219], thin = day ? .82 : 1;
    for (const o of all) {
      const { v, s, w, h, g } = o, want = v.power(), key = `steam.${v.name}`; o.now += (want - o.now) * Math.min(1, dt * (want > o.now ? 2.6 : 1.2)); const own = v.on?.(); if (o.now < .01) { if (o.there) { o.there = false; if (own) own.width = w; else st.put(`${room}.${key}`, null); } continue; }
      if (!v.on) st.art.spots[key] ??= { quad: [[v.at[0] - w / 2, v.at[1] - h + 6], [v.at[0] + w / 2, v.at[1] - h + 6], [v.at[0] + w / 2, v.at[1] + 6], [v.at[0] - w / 2, v.at[1] + 6]], shade: 0 };
      if (o.img) ribbons(o.img.data, o.sum, w, h, t, s, o.now, rgb, thin); else { if (t > o.next) { o.since = t; o.next = t + EVERY * (.92 + Math.random() * .2); } cloud(g, w, h, t - o.since, o.since, Math.min(1, o.now), rgb); }
      if (o.img) { g.putImageData(o.img, 0, 0); tip?.(v.at[1] - high(o.now, s)); } o.there = true; if (!v.on) st.put(`${room}.${key}`, g.canvas, { quiet: true }); else if (own) { if (own.width !== w || own.height !== h) { own.width = w; own.height = h; } const q = own.getContext('2d')!; q.clearRect(0, 0, w, h); q.drawImage(g.canvas, 0, 0); }
    }
  };
  step(); const off = every(66, step);
  return () => { off(); const st = theStage(); if (!st) return; st.wish.steam = 1; for (const o of all) if (o.there && !o.v.on) st.put(`${room}.steam.${o.v.name}`, null); };
}
/** More steam is higher and denser, never wider at the rim. */
const high = (p: number, s: number) => s * HIGH * Math.min(1.4, .42 + .58 * p);

function ribbons(d: Uint8ClampedArray, sum: Float32Array, w: number, h: number, t: number, s: number, power: number, rgb: number[], thin: number): void {
  const H = high(power, s), dense = Math.min(1.5, .55 + .45 * power) * Math.min(1, power * 3) * thin, foot = h - 6; d.fill(0);
  for (let y = 0; y < h; y++) {
    const up = (foot - y) / H; if (up < -.02 || up >= 1) continue; const k = Math.max(0, up), rim = Math.min(1, (foot + 3 - y) / 5); sum.fill(0);
    for (const n of [0, 1]) {
      const q0 = n ? k / .68 : k; if (q0 >= 1) continue; const r = slice(q0, t, n), half = r.w * s * (n ? .44 : .62), mid = w / 2 + (n ? 10 : -4) * s + r.x * s * (n ? .7 : 1), a = r.a * dense * rim * (n ? .7 : 1.1);
      for (let x = Math.max(0, Math.floor(mid - half)); x <= Math.min(w - 1, Math.ceil(mid + half)); x++) { const u = (x - mid) / half, q = 1 - u * u; if (q <= 0) continue; const f = a * q * Math.sqrt(q) * (.72 + .5 * Math.max(0, u * r.side + .25)); sum[x] += f * (1 - sum[x]); }
    }
    for (let x = 0; x < w; x++) if (sum[x] > .003) { const i = (y * w + x) * 4; d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = sum[x] * 255; }
  }
}
function cloud(g: CanvasRenderingContext2D, w: number, h: number, age: number, seed: number, power: number, rgb: number[]): void {
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, g.canvas.width, g.canvas.height); const all = puffs(age, seed); if (!all.length) return; g.filter = 'blur(1.6px)'; g.setTransform(K, 0, 0, K, w / 2 * K, (h - 6) * K);
  // one body, not five balls: first the shape, then its shaded foot inside the shape
  g.globalCompositeOperation = 'source-over'; g.fillStyle = `rgb(${rgb.join(' ')})`; g.beginPath(); for (const p of all) { g.moveTo(p.x + p.r, p.y); g.arc(p.x, p.y, p.r, 0, 7); } g.fill();
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgb(172 150 142 / .42)'; g.beginPath(); for (const p of all) { g.moveTo(p.x + p.r * 1.02, p.y + p.r * .62); g.ellipse(p.x + p.r * .1, p.y + p.r * .72, p.r * .92, p.r * .5, 0, 0, 7); } g.fill();
  g.globalCompositeOperation = 'destination-in'; g.fillStyle = `rgb(0 0 0 / ${(all[0].a * .56 * power).toFixed(3)})`; g.filter = 'none'; g.fillRect(-w, -h, w * 2, h * 2); g.globalCompositeOperation = 'source-over';
}
