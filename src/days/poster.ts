// The day as a picture to keep: 1080 × 1440.
import { minutes } from '../lib/format.ts';
import { byAlbum, dayOf, sums, type Day, type Heard } from './model.ts';
import { drawDay, rgb } from './paint.ts';

const W = 1080, H = 1440, M = 96, WEEK = '日一二三四五六';
const serif = (px: number, weight = 700) => `${weight} ${px}px "Cabin Serif", "Songti SC", serif`;

function picture(src: string | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((done) => { const i = new Image(), t = setTimeout(() => done(null), 6000); i.crossOrigin = 'anonymous'; i.onload = () => { clearTimeout(t); done(i); }; i.onerror = () => { clearTimeout(t); done(null); }; i.src = src; });
}
/** Breaks a title into lines that fit. */
function wrap(g: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const out: string[] = []; let line = '';
  for (const c of text) { if (g.measureText(line + c).width > width && line) { out.push(line); line = ''; if (out.length === max) { out[max - 1] = out[max - 1].slice(0, -1) + '…'; return out; } } line += c; }
  if (line) out.push(line); return out;
}
function sleeve(g: CanvasRenderingContext2D, h: Heard, img: HTMLImageElement | null, x: number, y: number, s: number): void {
  if (img) { const k = Math.min(img.naturalWidth, img.naturalHeight) || s; g.drawImage(img, (img.naturalWidth - k) / 2, (img.naturalHeight - k) / 2, k, k, x, y, s, s); return; }
  const [r, b, c] = rgb(h.tint); g.fillStyle = `rgb(${r * .55 | 0},${b * .55 | 0},${c * .55 | 0})`; g.fillRect(x, y, s, s);
  g.fillStyle = 'rgba(236,228,212,.86)'; g.font = serif(21); g.textAlign = 'center'; g.textBaseline = 'middle'; const lines = wrap(g, h.title, s - 28, 3); lines.forEach((l, i) => g.fillText(l, x + s / 2, y + s / 2 + (i - (lines.length - 1) / 2) * 28));
}

export async function poster(day: Day, now = Date.now()): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, top = byAlbum(day.plays).slice(0, 3), [y, m, d] = day.key.split('-').map(Number), { heard, focus } = sums(day);
  const [imgs] = await Promise.all([Promise.all(top.map((a) => picture(a.cover))), document.fonts.load(serif(40), '月日星期心流小屋'), document.fonts.load(serif(40, 400), '听了专注小时分钟')]);
  g.fillStyle = '#171614'; g.fillRect(0, 0, W, H);
  g.save(); g.translate(W / 2, M + 444); drawDay(g, day, 444, { now: dayOf(now) === day.key ? now : null }); g.restore();

  const at = 1072, s = 148, gap = 18; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#ece4d4'; g.font = serif(58); g.fillText(`${m} 月 ${d} 日`, M - 3, at + 50);
  g.font = serif(25, 400); g.fillStyle = 'rgba(236,228,212,.6)'; g.fillText(`${y}　星期${WEEK[new Date(y, m - 1, d).getDay()]}`, M, at + 96);
  g.font = serif(27); let line = at + 148;
  if (focus >= 60) { g.fillStyle = '#dfc08a'; g.fillText(`专注 ${minutes(focus / 60)}`, M, line); line += 42; }
  if (heard >= 60) { g.fillStyle = 'rgba(236,228,212,.78)'; g.fillText(`听了 ${minutes(heard / 60)}`, M, line); }
  top.forEach((a, i) => sleeve(g, a, imgs[i], W - M - s * (top.length - i) - gap * (top.length - 1 - i), at, s));
  g.fillStyle = 'rgba(236,226,205,.14)'; g.fillRect(M, H - 122, W - M * 2, 1);
  g.textBaseline = 'alphabetic'; g.textAlign = 'right'; g.font = serif(22); g.fillStyle = 'rgba(236,228,212,.5)'; g.fillText('心流小屋', W - M, H - 72);
  return c;
}

/** Hands the picture to the system: the browser saves it, the desktop app asks where to put it. */
export async function savePoster(day: Day): Promise<void> {
  const blob = await new Promise<Blob | null>((r, no) => { poster(day).then((c) => c.toBlob(r, 'image/png'), no); }); if (!blob) throw new Error('blank');
  const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = `心流小屋 ${day.key}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
