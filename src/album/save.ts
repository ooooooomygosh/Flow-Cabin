// A print as a picture file: the same border and the same words, 1800 pixels wide.
import { toast } from '../lib/bus.ts';
import { bridge } from '../bridge/index.ts';
import { dayOf } from '../days/model.ts';
import type { Shot } from './model.ts';
import { picOf } from './state.ts';
import { nameOf, smallOn, wordsOn } from './Print.tsx';

export async function read(src: string): Promise<HTMLImageElement> { const i = new Image(); i.src = src; await i.decode(); return i; }
export async function savePrint(s: Shot): Promise<void> {
  try {
    const W = 1800, M = 60, pic = await read(picOf(s)), w = W - M * 2, h = Math.round(w * pic.naturalHeight / pic.naturalWidth), H = h + M + 210, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, line = wordsOn(s), small = smallOn(s);
    await Promise.all([document.fonts.load('700 54px "Cabin Serif"', line), document.fonts.load('400 32px "Cabin Serif"', small)]); g.fillStyle = '#faf5ea'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(pic, M, M, w, h);
    g.textBaseline = 'alphabetic'; g.fillStyle = '#2b231c'; let px = 54; do g.font = `700 ${px}px "Cabin Serif", "Songti SC", serif`; while (g.measureText(line).width > w && (px -= 2) > 30); g.fillText(line, M, M + h + 92);
    g.fillStyle = 'rgba(43, 35, 28, .62)'; g.font = '400 32px "Cabin Serif", "Songti SC", serif'; g.fillText(small, M, M + h + 150);
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', .93)); if (!b) throw new Error('blank');
    const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = `心流小屋 ${dayOf(s.at)} ${nameOf(s)}.jpg`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60_000); if (bridge.platform === 'web') toast('照片存进下载文件夹了');
  } catch { toast('照片没能存成图片，再试一次'); }
}
