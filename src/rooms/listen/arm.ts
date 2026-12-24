// The tone arm moves. It is painted into the room, so the room gets a record without one (art/scripts/unarm.py) and the arm, cut from the same painting, is laid over it
// where the song has got to: the bar and the three sides one sees of the head, each turned for itself. When nothing plays it waits beside the record.
import { current, player, position } from '../../player/index.ts';
import { shown, theStage, wake } from '../../scene/look.ts';
import { every } from '../../scene/beat.ts';
import { painting, pictures } from '../../stage/pictures.ts';
import { ART } from '../../stage/art.ts';
import type { Plate, StyleId } from '../../stage/types.ts';
import { PAINTED, REST, angleAt, laid, pieces, point, step, type Arm, type Corners } from './needle.ts';

const BARE = import.meta.glob<string>('./art/bare-*.webp', { eager: true, import: 'default', query: '?url' });
/** The piece of the room it moves in, in pixels of the picture file: the same as in unarm.py. The canvas is twice as fine. */
const AT = [1271, 861, 246, 120] as const, FILE = 2560 / 1672, FINE = 2, NAME = 'arm', LIFT = 5;
const bare = pictures(4), rooms = new Map<string, ImageBitmap | null>();
/** The piece as it was painted, with the arm. The whole room need not stay in memory for it. */
function painted(style: StyleId, light: Plate): ImageBitmap | null {
  const key = `${style} ${light}`, had = rooms.get(key); if (had !== undefined) return had; rooms.set(key, null);
  void painting(`${ART}/${style}/listen/room-${light}.webp`).then(async (b) => { rooms.set(key, await createImageBitmap(b, ...AT)); b.close(); wake(600); }).catch(() => setTimeout(() => rooms.delete(key), 3000)); return null;
}
const sheet = () => { const c = document.createElement('canvas'); c.width = AT[2] * FINE; c.height = AT[3] * FINE; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; return g; };
const onto = (g: CanvasRenderingContext2D) => g.setTransform(FILE * FINE, 0, 0, FILE * FINE, -AT[0] * FINE, -AT[1] * FINE);

let arm: Arm = { angle: REST, speed: 0, up: 0 };
const wanted = () => { const s = player.get(), long = s.duration || current()?.duration || 0; return s.playing && current() ? angleAt(long ? position() / long : 0) : REST; };

function draw(g: CanvasRenderingContext2D, im: ImageBitmap, style: 'ink' | 'soft'): void {
  const up = arm.up * LIFT, now = pieces(arm.angle, up), was = PAINTED[style], dark = style === 'ink' ? .52 : .3;
  const path = ([a, b, c]: Corners, more = 0) => { const d = [b[0] + c[0] - a[0], b[1] + c[1] - a[1]] as const, m = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2]; g.beginPath(); for (const p of [a, b, d, c]) { const x = p[0] - m[0], y = p[1] - m[1], l = Math.hypot(x, y) || 1; g.lineTo(p[0] + x / l * more, p[1] + y / l * more); } g.closePath(); };
  // its shadow on the record, away from the lamp
  onto(g); g.save(); g.filter = `blur(${(1.5 + arm.up) * FILE * FINE}px)`; g.fillStyle = `rgba(6, 4, 8, ${dark * (1 - .35 * arm.up)})`; { const s = arm.angle, z = -19, by = 5 + up; g.beginPath(); for (const [a, r] of [[116, -6], [175, -6], [175, 8], [116, 8]]) { const [x, y] = point(s, a, r, z); g.lineTo(x + by, y + .6); } g.fill(); } g.restore();
  for (const n of ['bar', 'side', 'front', 'top'] as const) { g.save(); onto(g); path(now[n], n === 'bar' ? .2 : .5); g.clip(); g.transform(...laid(was[n], now[n])); g.drawImage(im, AT[0] / FILE, AT[1] / FILE, AT[2] / FILE, AT[3] / FILE); g.restore(); }
}

/** Moves it for as long as the room is on screen. */
export function needle(): () => void {
  const g = sheet(), side = sheet(); let raf = 0, last = 0, drawn = ''; if (matchMedia('(prefers-reduced-motion: reduce)').matches) arm = { angle: wanted(), speed: 0, up: 0 };
  const paint = () => {
    const st = theStage(), seen = st?.seen.find((s) => s.id === 'listen'), style = shown.get().style; if (!st?.art || st.scene !== 'listen' || !seen || !style) return;
    const [x, y, w, h] = AT.map((v) => v / FILE); st.art.spots[NAME] ??= { quad: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], shade: 0 };
    const mix = seen.from === seen.to ? 1 : seen.mix, key = `${style} ${seen.from} ${seen.to} ${mix.toFixed(2)} ${arm.angle.toFixed(4)} ${arm.up.toFixed(2)}`;
    const lights = (mix >= 1 ? [seen.to] : [seen.from, seen.to]).map((l) => ({ l, im: painted(style, l), no: bare(BARE[`./art/bare-${style}-${l}.webp`]) })); if (lights.some((x) => !x.im || !x.no)) return;
    // Once the room itself has no arm any more, only the arm is laid over it: then the light on the turning record runs through under it.
    const mended = lights.map((x) => st.mend(x.l, x.no!, AT[0], AT[1])).every(Boolean) && (st.spots.get(`listen.${NAME}`)?.alpha ?? 0) >= 1; if (key === drawn && mended) return;
    lights.forEach(({ im, no }, i) => { const q = i ? side : g; q.setTransform(1, 0, 0, 1, 0, 0); q.clearRect(0, 0, q.canvas.width, q.canvas.height); if (!mended) q.drawImage(no!, 0, 0, q.canvas.width, q.canvas.height); draw(q, im!, style === 'ink' ? 'ink' : 'soft'); });
    if (lights.length > 1) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = mix; g.drawImage(side.canvas, 0, 0); g.globalAlpha = 1; }
    if (mended) drawn = key; st.put(`listen.${NAME}`, g.canvas, { quiet: true }); wake(200);
  };
  const move = (now: number) => { const dt = Math.min(.034, (now - last) / 1000), to = wanted(), was = arm; last = now; arm = step(arm, to, dt); paint(); raf = arm === was || (arm.up <= 0 && !arm.speed && Math.abs(to - arm.angle) < 1e-4) ? 0 : requestAnimationFrame(move); };
  const look = () => { const to = wanted(); if (!raf && (arm.up > 0 || Math.abs(to - arm.angle) > .012)) { last = performance.now(); raf = requestAnimationFrame(move); } else if (!raf) { if (Math.abs(to - arm.angle) > .0015) arm = { angle: to, speed: 0, up: 0 }; paint(); } };
  look(); const off = player.subscribe((s, p) => { if (s.playing !== p.playing || s.index !== p.index) look(); }), pulse = every(120, look);
  return () => { off(); pulse(); cancelAnimationFrame(raf); raf = 0; };
}
