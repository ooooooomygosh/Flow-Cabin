// The record that is on, as pictures for the stage: the sleeve and the round label, with one characteristic colour.
import type { Track } from '../shared/types.ts';
import { cloth, printed } from '../lib/sleeve.ts';

export interface Pictures { label: HTMLCanvasElement; full: HTMLCanvasElement; tint: number }
const kept = new Map<string, Promise<Pictures | null>>();

/** Cover art prepared for the scene. null when it cannot be read. */
async function cover(src: string): Promise<Pictures | null> {
  const im = new Image(); im.crossOrigin = 'anonymous'; im.src = src; try { await im.decode(); } catch { return null; }
  const draw = (n: number) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: n < 32 })!, w = im.naturalWidth || n, h = im.naturalHeight || n, s = Math.min(w, h); g.imageSmoothingQuality = 'high'; g.drawImage(im, (w - s) / 2, (h - s) / 2, s, s, 0, 0, n, n); return c; };
  let tint = 0xd9b36c; try { const d = draw(12).getContext('2d')!.getImageData(0, 0, 12, 12).data; let best = -1; for (let i = 0; i < d.length; i += 4) { const a = Math.max(d[i], d[i + 1], d[i + 2]), b = Math.min(d[i], d[i + 1], d[i + 2]), k = (a - b) * (a > 60 ? 1 : .4) + a * .1; if (k > best) { best = k; tint = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; } } } catch { /* unreadable picture: keep the brass tone */ }
  return { label: round(draw(512)), full: draw(768), tint };
}
/** A label has a hole in the middle and a thin ring. */
function round(c: HTMLCanvasElement): HTMLCanvasElement { const g = c.getContext('2d')!, n = c.width; g.strokeStyle = 'rgba(20, 16, 12, .5)'; g.lineWidth = n * .012; g.beginPath(); g.arc(n / 2, n / 2, n * .492, 0, 7); g.stroke(); g.fillStyle = '#14110e'; g.beginPath(); g.arc(n / 2, n / 2, n * .035, 0, 7); g.fill(); return c; }

/** The pictures of a record by its cover address, or a printed cloth sleeve when it has none. The last few are kept. */
export async function pictures(p: { cover?: string; title: string; artist?: string }): Promise<Pictures> {
  if (p.cover) { let job = kept.get(p.cover); if (!job) { kept.set(p.cover, (job = cover(p.cover))); if (kept.size > 8) kept.delete(kept.keys().next().value!); } const got = await job; if (got) return got; kept.delete(p.cover); }
  const c = await printed({ title: p.title, artist: p.artist }); return { label: c.label, full: c.full, tint: parseInt(cloth(p.title).slice(1), 16) };
}
export const ofTrack = (t: Track, src = t.cover): Promise<Pictures> => pictures({ cover: src, title: t.album ?? t.title, artist: t.artists[0] });
