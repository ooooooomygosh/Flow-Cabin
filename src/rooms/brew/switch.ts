// The switch on the tiles: brass, with a little lever. Up is light. Drawn here, in daylight; the stage gives it the light of the wall it sits on.
import { scene } from '../../scene/state.ts';
import { shown, theStage, wake } from '../../scene/look.ts';
import { every } from '../../scene/beat.ts';

/** Middle of one tile, right of her sleeve. */
const AT = [1549, 417] as const, W = 21, H = 32, K = 5, FLIP = 90, NAME = 'switch';
let up = true, k = 1, seen = 0;
/** The painting learns that there is a switch: where it is touched, and where it is drawn. */
export function mount(): void {
  const a = theStage()?.art; if (!a || a.things.switch) return; const [x, y] = AT, w = W / 2, h = H / 2;
  a.things.switch = [[x - w - 5, y - h - 5], [x + w + 5, y - h - 5], [x + w + 5, y + h + 5], [x - w - 5, y + h + 5]];
  a.spots[NAME] = { quad: [[x - w, y - h], [x + w, y - h], [x + w, y + h], [x - w, y + h]], shade: .9, blank: [.80, .74, .68] };
}
/** Follows the lamp for as long as the kitchen is on screen. */
export function lever(): () => void {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = W * K; c.height = H * K; up = scene.get().lamp; k = up ? 1 : 0; let raf = 0, drawn = '';
  const put = () => { const style = shown.get().style, key = `${style} ${k.toFixed(2)}`; if (key === drawn) return; drawn = key; draw(g, k, style === 'ink'); theStage()?.put(`brew.${NAME}`, c, { quiet: true }); };
  const turn = (now: number) => { const d = Math.min(40, now - seen); seen = now; k = Math.max(0, Math.min(1, k + (up ? d : -d) / FLIP)); put(); raf = k === (up ? 1 : 0) ? 0 : requestAnimationFrame(turn); };
  mount(); put(); const off = scene.subscribe(() => { const lamp = scene.get().lamp; if (lamp !== up) { up = lamp; seen = performance.now(); wake(600); if (!raf) raf = requestAnimationFrame(turn); } }), look = every(500, put);
  return () => { off(); look(); cancelAnimationFrame(raf); };
}
function draw(g: CanvasRenderingContext2D, k: number, ink: boolean): void {
  const line = ink ? '#2e1a12' : '#4a3124'; g.setTransform(K, 0, 0, K, 0, 0); g.clearRect(0, 0, W, H); g.lineJoin = g.lineCap = 'round';
  const plate = (x: number, y: number, w: number, h: number, r: number) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  g.fillStyle = 'rgb(60 34 24 / .28)'; plate(1.9, 2.6, W - 3, H - 3.4, 2.4); g.fill(); // its shadow on the tile
  g.fillStyle = '#c1914c'; plate(1, 1, W - 3.2, H - 3.6, 2.2); g.fill(); g.strokeStyle = line; g.lineWidth = .95; g.stroke();
  g.strokeStyle = '#f0cf8d'; g.lineWidth = .7; g.beginPath(); g.moveTo(2.3, H - 5); g.lineTo(2.3, 3.3); g.quadraticCurveTo(2.3, 2.3, 3.3, 2.3); g.lineTo(W - 5, 2.3); g.stroke(); g.strokeStyle = '#94652f'; g.beginPath(); g.moveTo(W - 3.6, 4); g.lineTo(W - 3.6, H - 4.9); g.quadraticCurveTo(W - 3.6, H - 4, W - 4.6, H - 4); g.lineTo(4, H - 4); g.stroke();
  const x = (W - 1.2) / 2, y = (H - 1.6) / 2; for (const s of [5.6, H - 7.2]) { g.fillStyle = '#8d6231'; g.beginPath(); g.arc(x, s, 1.15, 0, 7); g.fill(); g.strokeStyle = line; g.lineWidth = .4; g.beginPath(); g.moveTo(x - .7, s + .35); g.lineTo(x + .7, s - .35); g.stroke(); }
  g.fillStyle = '#7a4f28'; g.beginPath(); g.ellipse(x, y, 3.5, 4.2, 0, 0, 7); g.fill(); g.strokeStyle = line; g.lineWidth = .8; g.stroke();
  const d = k * 2 - 1, tip = y - d * 5.4, s = 1 - Math.abs(d) * .12; // the lever swings through the middle, where it points at us
  g.fillStyle = 'rgb(46 24 16 / .3)'; g.beginPath(); g.ellipse(x + 1.1, tip + 1.7, 1.9, 2.1, 0, 0, 7); g.fill(); g.strokeStyle = line; g.lineWidth = 3.6 * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x, tip); g.stroke(); g.strokeStyle = '#d3a55c'; g.lineWidth = 2.1 * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x, tip); g.stroke();
  g.fillStyle = '#dcb26a'; g.beginPath(); g.ellipse(x, tip, 2.1, 2.2, 0, 0, 7); g.fill(); g.strokeStyle = line; g.lineWidth = .7; g.stroke(); g.fillStyle = '#fbe6b4'; g.beginPath(); g.ellipse(x - .6, tip - .7, .75, .6, -.5, 0, 7); g.fill();
}
